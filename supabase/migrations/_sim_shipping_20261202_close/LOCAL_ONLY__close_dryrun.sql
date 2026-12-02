-- ⚠ LOCAL_ONLY — 운영 반영 파일 아님. 드라이런: 문장 1개(DO)이고 끝에서 반드시 예외를 던져 전부 롤백된다.
--   20261027_shipping_registration_close.sql (신규 등록 종료) 을 2회 실행한 뒤, 실제 함수로 시나리오를 돌린다.
--   등록자 = 운송내역서를 등록한 적 있는 '관리자가 아닌' 직원 1명, 관리자 = super 1명. 시뮬이 만든 건·바꾼 값·올린 순번은 마지막 예외로 모두 사라진다.
DO $sim$
DECLARE
  v_admin  uuid;
  v_owner  uuid;
  v_new    uuid;
  v_p      jsonb;
  v_st     jsonb;
  v_out    text := '';
  v_err    text;
  v_row    public.shipping_records;
  v_n      integer;
  v_cnt0   bigint;
  v_seq0   integer;
  v_today  date := (now() AT TIME ZONE 'Asia/Seoul')::date;
  v_pass   integer := 0;  v_fail integer := 0;
  v_ok     boolean;
BEGIN
  -- 마이그레이션 2회 (멱등 확인) — 문장 6개
  FOR v_n IN 1..2 LOOP
    EXECUTE $mig0$-- ─────────────────────────────────────────────────────────────────────────────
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
$function$$mig0$;
    EXECUTE $mig1$COMMENT ON FUNCTION public.shipping_registration_state() IS '[2026-12-02] 운송내역서 신규 등록 가능 여부(SSOT) — closed: 종료 여부(함수 안 값이 스위치), can_register: 지금 로그인한 사람이 등록할 수 있는지(종료 중에는 운송내역서 관리자만)'$mig1$;
    EXECUTE $mig2$-- ─────────────────────────────────────────────────────────────────────────────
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
END $$$mig2$;
    EXECUTE $mig3$-- ─────────────────────────────────────────────────────────────────────────────
-- [C] 권한
-- ─────────────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.shipping_registration_state() FROM PUBLIC, anon$mig3$;
    EXECUTE $mig4$GRANT EXECUTE ON FUNCTION public.shipping_registration_state() TO authenticated, service_role$mig4$;
    EXECUTE $mig5$-- ─────────────────────────────────────────────────────────────────────────────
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
END $$$mig5$;
  END LOOP;
  v_out := v_out || E'\nM0 마이그레이션 2회 실행(멱등) : PASS';  v_pass := v_pass + 1;

  SELECT a.user_id INTO v_admin FROM public.admin_roles a JOIN public.profiles p ON p.id = a.user_id WHERE a.role = 'super' ORDER BY a.granted_at LIMIT 1;
  SELECT r.user_id INTO v_owner FROM public.shipping_records r JOIN public.profiles p ON p.id = r.user_id
   WHERE NOT EXISTS (SELECT 1 FROM public.admin_roles a WHERE a.user_id = r.user_id AND a.role IN ('shipping','super'))
   ORDER BY r.created_at DESC LIMIT 1;
  IF v_admin IS NULL OR v_owner IS NULL THEN
    RAISE EXCEPTION 'SIM_SETUP 대상 없음 admin=% owner=%', v_admin IS NOT NULL, v_owner IS NOT NULL;
  END IF;
  SELECT count(*) INTO v_cnt0 FROM public.shipping_records;
  SELECT COALESCE((SELECT last_seq FROM public.shipping_no_counters WHERE item_type = 'parcel' AND issued_on = v_today), 0) INTO v_seq0;

  v_p := jsonb_build_object(
    'project_no', 'SIM-CLOSE', 'billable', false, 'item_type', 'parcel', 'requested_on', v_today::text,
    'direction', 'send', 'unit', 'document', 'quantity', '1', 'contents', '', 'tracking_no', '', 'region', 'seoul', 'note', '')
    || jsonb_build_object(
    'sender_company', '씨엔알리서치(본사)', 'sender_name', '시뮬', 'sender_phone', '02-0000-0000', 'sender_addr1', '서울특별시 강남구 역삼로 412', 'sender_addr2', '', 'sender_zip', '06199',
    'receiver_company', '시뮬수신처', 'receiver_name', '시뮬', 'receiver_phone', '02-0000-0000', 'receiver_addr1', '서울특별시 종로구 대학로 101', 'receiver_addr2', '', 'receiver_zip', '03080');

  -- T1·T2 로그인 없음: 상태는 등록 불가, 등록 시도는 기존 순서대로 NOT_AUTHENTICATED
  PERFORM set_config('request.jwt.claims', '{}', true);  PERFORM set_config('request.jwt.claim.sub', '', true);
  v_st := public.shipping_registration_state();
  v_ok := v_st = '{"closed": true, "can_register": false}'::jsonb;  v_out := v_out || E'\nT1 로그인 없음: 상태 = 종료·등록 불가 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_st::text END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_create(v_p); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_AUTHENTICATED';  v_out := v_out || E'\nT2 로그인 없이 등록 → NOT_AUTHENTICATED(기존 순서) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T3~T6 일반 직원: 상태 = 등록 불가, 등록은 값이 맞든 틀리든 REGISTRATION_CLOSED, 흔적 없음
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  v_st := public.shipping_registration_state();
  v_ok := v_st = '{"closed": true, "can_register": false}'::jsonb;  v_out := v_out || E'\nT3 일반 직원: 상태 = 종료·등록 불가 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_st::text END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_create(v_p); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REGISTRATION_CLOSED 신규 등록이 종료되었습니다. 새로고침 후 안내를 확인해 주세요.';  v_out := v_out || E'\nT4 일반 직원이 모두 채워 등록 → REGISTRATION_CLOSED : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_create('{}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err LIKE 'REGISTRATION_CLOSED%';  v_out := v_out || E'\nT5 일반 직원이 빈 값으로 등록 → REGISTRATION_CLOSED(입력값 검증보다 먼저) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  v_ok := (SELECT count(*) FROM public.shipping_records) = v_cnt0
          AND COALESCE((SELECT last_seq FROM public.shipping_no_counters WHERE item_type = 'parcel' AND issued_on = v_today), 0) = v_seq0;
  v_out := v_out || E'\nT6 막힌 등록 뒤 건수·순번 변화 없음 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T7~T9 관리자: 상태 = 종료지만 등록 가능, 등록 성공, 필수 검증은 그대로
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  v_st := public.shipping_registration_state();
  v_ok := v_st = '{"closed": true, "can_register": true}'::jsonb;  v_out := v_out || E'\nT7 관리자: 상태 = 종료·등록 가능 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_st::text END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN v_row := public.shipping_create(v_p); v_err := '(오류 없음)'; v_new := v_row.id; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = '(오류 없음)' AND v_row.seq = v_seq0 + 1 AND v_row.user_id = v_admin AND v_row.receiver_company = '시뮬수신처';
  v_out := v_out || E'\nT8 관리자가 등록 → 성공·다음 순번 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_create(v_p || '{"receiver_company":""}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:receiver_company';  v_out := v_out || E'\nT9 관리자가 수신처 회사를 비우고 등록 → REQUIRED:receiver_company(필수 검증 그대로) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T10~T12 일반 직원의 기존 건(시뮬에서만 T8 건의 등록자를 일반 직원으로 바꿔 만든다): 수정 · 삭제는 그대로 된다
  UPDATE public.shipping_records SET user_id = v_owner WHERE id = v_new;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  BEGIN v_row := public.shipping_update(v_new, v_p || '{"note":"종료 후 수정"}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = '(오류 없음)' AND v_row.note = '종료 후 수정';  v_out := v_out || E'\nT10 일반 직원이 본인 당일 건 수정 → 저장(종료와 무관) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_update(v_new, v_p || '{"receiver_addr1":""}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:receiver_addr1';  v_out := v_out || E'\nT11 수정에서 수신처 주소 비움 → REQUIRED:receiver_addr1(필수 검증 그대로) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_delete(v_new); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = '(오류 없음)' AND (SELECT deleted_at IS NOT NULL FROM public.shipping_records WHERE id = v_new);
  v_out := v_out || E'\nT12 일반 직원이 본인 당일 건 삭제 → 성공(종료와 무관) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T13 일반 직원은 관리자 함수를 여전히 못 쓴다
  BEGIN PERFORM public.shipping_admin_set_sent(ARRAY[v_new], true); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_SHIPPING_ADMIN';  v_out := v_out || E'\nT13 일반 직원이 발송 처리 → NOT_SHIPPING_ADMIN(그대로) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  RAISE EXCEPTION 'SIM_RESULT(전체 롤백) PASS=% FAIL=% %', v_pass, v_fail, v_out;
END
$sim$;

