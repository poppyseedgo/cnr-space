-- ============================================================================
-- 20261025_shipping_sent.sql
-- 운송내역서 — 발송 완료 표시 · 관리자 운송장번호 입력
--
-- ✅ 변경 이력
--  - [2026-11-30 운영 적용] Supabase(jjzcqpbwkkujttwxksvy) 적용 완료 — MCP apply_migration '20261025_shipping_sent'(이력 20261130071456). 검증 블록 통과,
--      적용 후 함수 본문 md5 가 이 파일과 일치(set_sent 586a96b7 · set_tracking 966b9d0a). 운영 함수 대상 시나리오 15항목 통과 후 전체 롤백
--      (_sim_shipping_20261130/_sim__sent_result_20261130.txt). 기존 27건은 전부 미발송.
--  - [2026-11-30] 신규 (고지 확정 2026-11-30 — 임시 페이지 운영 연장에 따른 기능 추가)
--      · [A] shipping_records.sent_at / sent_by / sent_by_name 추가.
--            발송 여부 판정 = sent_at IS NOT NULL (판정 SSOT — 화면은 data/shipping.ts isShippingSent 한 곳).
--            sent_at 은 관리자가 '발송 완료 처리'를 누른 시각(서버 now())이 자동으로 찍힌다. 화면에서 시각을 보내지 않는다.
--            sent_by_name 은 처리 시점 profiles.name 스냅샷(profiles 행은 퇴사 시 DELETE → sent_by 는 SET NULL).
--            기존 행은 전부 미발송(sent_at NULL)으로 시작한다.
--      · [B] shipping_update / shipping_delete — 발송 완료 건은 수정·삭제 불가(SENT_LOCKED). 당일 규칙보다 먼저 판정.
--            본문은 운영 배포본(pg_get_functiondef)을 읽어 해당 1줄 앞에 끼워 넣는다(손으로 다시 옮겨 적지 않는다).
--      · [C] shipping_admin_set_sent(uuid[], boolean)   발송 완료 처리 / 미발송으로 되돌리기 (여러 건 한 번에)
--              - shipping 역할만(super 자동 통과 — has_admin_role). 삭제된 건은 건드리지 않는다.
--              - 이미 발송 완료인 건을 다시 완료 처리해도 처음 찍힌 시각을 바꾸지 않는다.
--              - 되돌리면 sent_at · sent_by · sent_by_name 을 비운다. 운송장번호는 그대로 둔다.
--            shipping_admin_set_tracking(uuid, text)    운송장번호 입력 — shipping 역할 · 발송 완료 건만(NOT_SENT_YET)
--              - 미발송 건은 등록자가 당일 수정으로 운송장번호 칸을 덮어쓸 수 있어, 발송 완료(=잠금) 뒤에만 받는다.
--            두 함수 모두 updated_at 은 건드리지 않는다 — updated_at 은 '등록자가 내용을 고친 시각'(상세 창의 '수정' 표기).
--      · [D] 권한 — 새 함수 2개: PUBLIC · anon 회수, authenticated · service_role 실행. 테이블 권한·RLS 는 그대로.
--
-- 실행: Supabase SQL Editor 전체 Run 또는 MCP apply_migration (트랜잭션 1개 · 멱등)
-- 시뮬: _sim_shipping_20261130/_sim__sent_result_20261130.txt (운영 DB 에서 트랜잭션 실행 후 전체 롤백)
-- 순서: 20261024_shipping_zip.sql → 이 파일
-- 배포 짝: 프론트 feat/shipping-sent-status (발송 상태 라벨 · 퀵 필터 · 일괄 처리 · 운송장번호 입력 · 엑셀 2열)
--          이 파일을 먼저 적용해도 이전 화면은 그대로 동작한다(추가된 칸은 빈 값, 기존 RPC 인자·응답 형태 불변).
-- 롤백: _rollback_20261025_shipping_sent.sql
-- ============================================================================
BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- [A] 발송 완료 칸
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.shipping_records ADD COLUMN IF NOT EXISTS sent_at      timestamptz;                                              -- ← [2026-11-30] 발송 완료 처리 시각 (NULL = 미발송)
ALTER TABLE public.shipping_records ADD COLUMN IF NOT EXISTS sent_by      uuid REFERENCES public.profiles(id) ON DELETE SET NULL;   -- ← [2026-11-30] 처리한 관리자
ALTER TABLE public.shipping_records ADD COLUMN IF NOT EXISTS sent_by_name text NOT NULL DEFAULT '';                                 -- ← [2026-11-30] 처리 시점 이름 스냅샷
COMMENT ON COLUMN public.shipping_records.sent_at      IS '[2026-11-30] 발송 완료 처리 시각(서버 now()). NULL = 미발송. 발송 여부 판정 SSOT';
COMMENT ON COLUMN public.shipping_records.sent_by      IS '[2026-11-30] 발송 완료 처리한 관리자(profiles.id). 퇴사 시 NULL';
COMMENT ON COLUMN public.shipping_records.sent_by_name IS '[2026-11-30] 발송 완료 처리 시점의 관리자 이름 스냅샷. 미발송이면 빈 값';

-- ─────────────────────────────────────────────────────────────────────────────
-- [B] 수정·삭제 — 발송 완료 건 잠금 (해당 줄 앞에 끼워 넣기)
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  r      record;
  v_def  text;
  v_hits integer;
  c_frm  constant text := $f$  IF v_cur.issued_on <> v_today THEN$f$;
  c_rep  constant text := $t$  IF v_cur.sent_at IS NOT NULL THEN
    RAISE EXCEPTION 'SENT_LOCKED' USING ERRCODE = 'P0001';   -- ← [2026-11-30 20261025] 발송 완료 건은 수정·삭제 불가
  END IF;
  IF v_cur.issued_on <> v_today THEN$t$;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      (1, 'public.shipping_update(uuid,jsonb)'),
      (2, 'public.shipping_delete(uuid)')
    ) AS x(ord, fn)
    ORDER BY ord
  LOOP
    SELECT pg_get_functiondef(r.fn::regprocedure) INTO v_def;
    IF position(c_rep IN v_def) > 0 THEN
      RAISE NOTICE '[B-%] % 이미 반영됨 — 건너뜀', r.ord, r.fn;
      CONTINUE;
    END IF;
    v_hits := (length(v_def) - length(replace(v_def, c_frm, ''))) / length(c_frm);
    IF v_hits <> 1 THEN
      RAISE EXCEPTION '[B-%] % 끼워 넣을 줄이 %곳 — 1곳이어야 합니다(운영 본문이 예상과 다름)', r.ord, r.fn, v_hits;
    END IF;
    EXECUTE replace(v_def, c_frm, c_rep);
  END LOOP;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- [C] 관리자 함수 2개
-- ─────────────────────────────────────────────────────────────────────────────
-- 발송 완료 처리 / 미발송으로 되돌리기 — 여러 건 한 번에. 처리 뒤의 행을 돌려준다(화면은 이 값을 그대로 반영)
CREATE OR REPLACE FUNCTION public.shipping_admin_set_sent(p_ids uuid[], p_sent boolean)
RETURNS SETOF public.shipping_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid  uuid := auth.uid();
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.has_admin_role('shipping') THEN
    RAISE EXCEPTION 'NOT_SHIPPING_ADMIN' USING ERRCODE = 'P0001';
  END IF;
  IF p_sent IS NULL OR p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RAISE EXCEPTION 'INVALID:payload' USING ERRCODE = 'P0001';
  END IF;

  IF p_sent THEN
    SELECT name INTO v_name FROM public.profiles WHERE id = v_uid;
    -- 이미 발송 완료인 건은 제외 — 처음 찍힌 시각·처리자를 덮어쓰지 않는다
    UPDATE public.shipping_records
       SET sent_at = now(), sent_by = v_uid, sent_by_name = COALESCE(v_name, '')
     WHERE id = ANY(p_ids) AND deleted_at IS NULL AND sent_at IS NULL;
  ELSE
    UPDATE public.shipping_records
       SET sent_at = NULL, sent_by = NULL, sent_by_name = ''
     WHERE id = ANY(p_ids) AND deleted_at IS NULL AND sent_at IS NOT NULL;
  END IF;

  RETURN QUERY
    SELECT * FROM public.shipping_records WHERE id = ANY(p_ids) AND deleted_at IS NULL;
END;
$function$;

-- 운송장번호 입력 — 발송 완료 건만
CREATE OR REPLACE FUNCTION public.shipping_admin_set_tracking(p_id uuid, p_tracking_no text)
RETURNS public.shipping_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_cur public.shipping_records;
  v_row public.shipping_records;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.has_admin_role('shipping') THEN
    RAISE EXCEPTION 'NOT_SHIPPING_ADMIN' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_cur FROM public.shipping_records WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_cur.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF v_cur.sent_at IS NULL THEN
    RAISE EXCEPTION 'NOT_SENT_YET' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.shipping_records
     SET tracking_no = btrim(COALESCE(p_tracking_no, ''))   -- shipping_fill 의 운송장번호 정리와 같은 식
   WHERE id = p_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$function$;

-- ─────────────────────────────────────────────────────────────────────────────
-- [D] 권한
-- ─────────────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.shipping_admin_set_sent(uuid[], boolean)   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.shipping_admin_set_tracking(uuid, text)    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shipping_admin_set_sent(uuid[], boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.shipping_admin_set_tracking(uuid, text)  TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 검증 — 하나라도 실패하면 전체 롤백
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_update text; v_delete text;
BEGIN
  IF (SELECT count(*) FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'shipping_records' AND column_name IN ('sent_at', 'sent_by', 'sent_by_name')) <> 3
    THEN RAISE EXCEPTION '[검증 A] 발송 완료 칸 3개가 없음'; END IF;
  IF EXISTS (SELECT 1 FROM public.shipping_records WHERE sent_at IS NULL AND sent_by_name <> '')
    THEN RAISE EXCEPTION '[검증 A] 미발송인데 처리자 이름이 남아 있음'; END IF;

  SELECT prosrc INTO v_update FROM pg_proc WHERE oid = 'public.shipping_update(uuid,jsonb)'::regprocedure;
  SELECT prosrc INTO v_delete FROM pg_proc WHERE oid = 'public.shipping_delete(uuid)'::regprocedure;
  IF v_update NOT LIKE '%SENT_LOCKED%' OR v_delete NOT LIKE '%SENT_LOCKED%'
    THEN RAISE EXCEPTION '[검증 B] 수정·삭제 잠금 미반영'; END IF;
  -- 20261023 · 20261024 의 규칙이 그대로 남아 있는지
  IF v_update NOT LIKE '%NOT_OWNER%' OR v_update NOT LIKE '%EDIT_WINDOW_CLOSED%' OR v_update NOT LIKE '%ITEM_TYPE_LOCKED%'
     OR v_update NOT LIKE '%sender_zip = v.sender_zip, receiver_zip = v.receiver_zip%'
     OR v_delete NOT LIKE '%NOT_OWNER%' OR v_delete NOT LIKE '%EDIT_WINDOW_CLOSED%' OR v_delete NOT LIKE '%deleted_by = v_uid%'
    THEN RAISE EXCEPTION '[검증 B] 기존 규칙 유실'; END IF;

  IF NOT has_function_privilege('authenticated', 'public.shipping_admin_set_sent(uuid[],boolean)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.shipping_admin_set_tracking(uuid,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.shipping_admin_set_sent(uuid[],boolean)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.shipping_admin_set_tracking(uuid,text)', 'EXECUTE')
    THEN RAISE EXCEPTION '[검증 D] 새 함수 실행 권한 불일치'; END IF;
  -- CREATE OR REPLACE 는 권한을 유지한다 — 기존 권한이 그대로인지
  IF NOT has_function_privilege('authenticated', 'public.shipping_update(uuid,jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.shipping_delete(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.shipping_update(uuid,jsonb)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.shipping_records', 'UPDATE')
     OR NOT has_table_privilege('authenticated', 'public.shipping_records', 'SELECT')
    THEN RAISE EXCEPTION '[검증 D] 기존 권한이 달라짐'; END IF;

  RAISE NOTICE '[20261025] 검증 통과 — 발송 완료 칸 3개 · 수정·삭제 잠금 · 관리자 함수 2개 · 권한';
END $$;

COMMIT;
