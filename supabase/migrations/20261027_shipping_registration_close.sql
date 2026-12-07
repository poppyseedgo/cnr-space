-- ============================================================================
-- 20261027_shipping_registration_close.sql
-- 운송내역서 — 신규 등록 종료 (그룹웨어 정상화). 일반 직원의 새 등록만 막는다.
--
-- ✅ 변경 이력
--  - [2026-12-02 운영 적용] 17:09 KST Supabase(jjzcqpbwkkujttwxksvy) 적용 완료 — MCP apply_migration '20261027_shipping_registration_close'(이력 20261202080940, BEGIN~COMMIT 사이 본문 + NOTIFY pgrst 'reload schema'). 검증 블록 통과.
--      순서: 화면(PR #19, d817fc0) 운영 배포 확인 → 이 파일 적용. 적용 전에는 화면이 상태 조회 실패로 이전과 같이 동작했다.
--      적용 전: 15:30 드라이런 14항목 통과 후 전체 롤백. 적용 직전 재확인 — shipping_create 본문 md5 f7ba64a4 · 상태 함수 없음 · 14:48 이후 신규 등록 없음.
--      적용 후: shipping_create 본문 md5 f2e136c2, 배포된 함수로 5항목 재확인 후 전체 롤백, 잔여 없음(76건 · 삭제 0 · 미발송 28 · 오늘 순번 그대로).
--               API 노출 확인 — 비로그인 호출이 401 permission denied(함수 있음 · 로그인 필요), 없는 함수 이름은 404.
--  - [2026-12-02] 신규 (고지 확정 2026-12-02 "일단 신규 등록만 막고 · 그룹웨어 정상화 문구를 띄우고 · 일반 사용자도 접근은 가능하되 등록만 막힌 상태")
--      · [A] shipping_registration_state() — 신규 등록 가능 여부 판정(SSOT). 화면과 shipping_create 가 같은 함수를 본다.
--              closed       신규 등록 종료 여부. 이 함수 안의 값(true) 한 곳이 스위치다. 다시 열려면 true → false 로 바꾼다(또는 롤백 파일).
--              can_register 지금 로그인한 사람이 새로 등록할 수 있는지 = 종료 전이거나, 운송내역서 관리자(has_admin_role('shipping') — super 자동 통과).
--      · [B] shipping_create — 등록할 수 없는 사람이면 REGISTRATION_CLOSED. 입력값 검증보다 먼저 판정한다(종료된 화면에서 입력값을 고치라고 안내하지 않게).
--            오류 문구 뒤의 한글은 새로고침하지 않은 이전 화면용이다(이전 화면은 모르는 오류 코드를 문구 그대로 보여준다). 새 화면은 코드 앞부분만 보고 자체 문구를 쓴다.
--            본문은 운영 배포본(pg_get_functiondef)을 읽어 해당 1줄 앞에 끼워 넣는다(손으로 다시 옮겨 적지 않는다).
--      · [C] 권한 — 새 함수: PUBLIC · anon 회수, authenticated · service_role 실행.
--      · 그대로 두는 것: 저장된 데이터, 조회 규칙(RLS — 본인 건 · 관리자 전체), 본인 건 수정 · 삭제(당일 · 발송 완료 전), 필수 검증,
--            관리자 발송 처리 · 운송장번호 입력. 관리자 범위도 그대로(shipping 역할 + super).
--
-- 실행: Supabase SQL Editor 전체 Run 또는 MCP apply_migration (트랜잭션 1개 · 멱등)
-- 시뮬: _sim_shipping_20261202_close/_sim__close_result_20261202.txt (운영 DB 에서 트랜잭션 실행 후 전체 롤백)
-- 순서: 20261026_shipping_required.sql → 이 파일
-- 배포 짝: 프론트 feat/shipping-registration-close (그룹웨어 정상화 안내 배너 · 등록 버튼 숨김)
--          이 파일을 먼저 적용하면 이전 화면에서는 등록 버튼이 보이지만 등록 시 서버가 막고 위의 한글 문구가 뜬다 — 화면 배포와 같이 적용할 것.
--          화면을 먼저 배포하면(이 파일 적용 전) 상태 조회가 실패해 이전과 같이 동작한다(배너 없음 · 등록 가능).
-- 롤백: _rollback_20261027_shipping_registration_close.sql
-- ============================================================================
BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- [A] 신규 등록 가능 여부 (SSOT)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.shipping_registration_state()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT jsonb_build_object(
           'closed',       c.closed,
           'can_register', (NOT c.closed) OR public.has_admin_role('shipping'))
    FROM (SELECT true AS closed) c   -- ← [2026-12-02 20261027] 신규 등록 종료 스위치. 다시 열려면 true → false
$function$;
COMMENT ON FUNCTION public.shipping_registration_state() IS '[2026-12-02] 운송내역서 신규 등록 가능 여부(SSOT) — closed: 종료 여부(함수 안 값이 스위치), can_register: 지금 로그인한 사람이 등록할 수 있는지(종료 중에는 운송내역서 관리자만)';

-- ─────────────────────────────────────────────────────────────────────────────
-- [B] 등록 — 종료 판정 (입력값 검증 앞에 끼워 넣기)
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_def  text;
  v_hits integer;
  c_frm  constant text := $f$  v := public.shipping_fill(p);$f$;
  c_rep  constant text := $t$  IF NOT COALESCE((public.shipping_registration_state()->>'can_register')::boolean, false) THEN
    RAISE EXCEPTION 'REGISTRATION_CLOSED 신규 등록이 종료되었습니다. 새로고침 후 안내를 확인해 주세요.' USING ERRCODE = 'P0001';   -- ← [2026-12-02 20261027] 신규 등록 종료(관리자 제외)
  END IF;

  v := public.shipping_fill(p);$t$;
BEGIN
  SELECT pg_get_functiondef('public.shipping_create(jsonb)'::regprocedure) INTO v_def;
  IF position(c_rep IN v_def) > 0 THEN
    RAISE NOTICE '[B] shipping_create 이미 반영됨 — 건너뜀';
  ELSE
    v_hits := (length(v_def) - length(replace(v_def, c_frm, ''))) / length(c_frm);
    IF v_hits <> 1 THEN
      RAISE EXCEPTION '[B] shipping_create 끼워 넣을 줄이 %곳 — 1곳이어야 합니다(운영 본문이 예상과 다름)', v_hits;
    END IF;
    EXECUTE replace(v_def, c_frm, c_rep);
  END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- [C] 권한
-- ─────────────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.shipping_registration_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shipping_registration_state() TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 검증
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_create text;
  v_state  jsonb;
BEGIN
  SELECT prosrc INTO v_create FROM pg_proc WHERE oid = 'public.shipping_create(jsonb)'::regprocedure;
  IF v_create NOT LIKE '%REGISTRATION_CLOSED%' OR v_create NOT LIKE '%shipping_registration_state()%'
    THEN RAISE EXCEPTION '[검증 B] shipping_create 종료 판정 미반영'; END IF;
  IF position('REGISTRATION_CLOSED' IN v_create) > position('public.shipping_fill(p)' IN v_create)
    THEN RAISE EXCEPTION '[검증 B] 종료 판정이 입력값 검증보다 뒤에 있음'; END IF;
  -- 20261023~20261026 의 규칙이 그대로 남아 있는지
  IF v_create NOT LIKE '%NOT_AUTHENTICATED%' OR v_create NOT LIKE '%PROFILE_NOT_FOUND%' OR v_create NOT LIKE '%shipping_no_counters%'
     OR v_create NOT LIKE '%v.sender_zip, v.receiver_zip%'
     OR (SELECT prosrc FROM pg_proc WHERE oid = 'public.shipping_fill(jsonb)'::regprocedure) NOT LIKE '%''receiver_company'',''receiver_name''%'
    THEN RAISE EXCEPTION '[검증 B] 기존 규칙 유실'; END IF;

  -- 로그인 정보가 없는 실행(마이그레이션)에서는 관리자가 아니므로 등록 불가로 나와야 한다
  v_state := public.shipping_registration_state();
  IF (v_state->>'closed')::boolean IS DISTINCT FROM true OR (v_state->>'can_register')::boolean IS DISTINCT FROM false
    THEN RAISE EXCEPTION '[검증 A] 상태 값이 예상과 다름: %', v_state; END IF;

  IF NOT has_function_privilege('authenticated', 'public.shipping_registration_state()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.shipping_registration_state()', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.shipping_create(jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.shipping_create(jsonb)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.shipping_records', 'INSERT')
    THEN RAISE EXCEPTION '[검증 C] 권한 불일치'; END IF;

  RAISE NOTICE '[20261027] 검증 통과 — 신규 등록 종료(관리자 제외) · 상태 함수 · 기존 규칙·권한 유지';
END $$;

COMMIT;
