-- ⚠ LOCAL_ONLY — 운영 반영 파일 아님. 드라이런: 문장 1개(DO)이고 끝에서 반드시 예외를 던져 전부 롤백된다.
DO $sim$
DECLARE
  v_admin  uuid;  v_admin_name text;
  v_owner  uuid;  v_a uuid;  v_b uuid;
  v_out    text := '';
  v_err    text;
  v_rows   public.shipping_records[];
  v_row    public.shipping_records;
  v_t1     timestamptz;  v_upd timestamptz;
  v_n      integer;
  v_pass   integer := 0;  v_fail integer := 0;
  v_ok     boolean;
BEGIN
  -- 마이그레이션 2회 (멱등 확인) — 문장 14개
  FOR v_n IN 1..2 LOOP
    EXECUTE $mig0$-- ─────────────────────────────────────────────────────────────────────────────
-- [A] 발송 완료 칸
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.shipping_records ADD COLUMN IF NOT EXISTS sent_at      timestamptz$mig0$;
    EXECUTE $mig1$-- ← [2026-11-30] 발송 완료 처리 시각 (NULL = 미발송)
ALTER TABLE public.shipping_records ADD COLUMN IF NOT EXISTS sent_by      uuid REFERENCES public.profiles(id) ON DELETE SET NULL$mig1$;
    EXECUTE $mig2$-- ← [2026-11-30] 처리한 관리자
ALTER TABLE public.shipping_records ADD COLUMN IF NOT EXISTS sent_by_name text NOT NULL DEFAULT ''$mig2$;
    EXECUTE $mig3$-- ← [2026-11-30] 처리 시점 이름 스냅샷
COMMENT ON COLUMN public.shipping_records.sent_at      IS '[2026-11-30] 발송 완료 처리 시각(서버 now()). NULL = 미발송. 발송 여부 판정 SSOT'$mig3$;
    EXECUTE $mig4$COMMENT ON COLUMN public.shipping_records.sent_by      IS '[2026-11-30] 발송 완료 처리한 관리자(profiles.id). 퇴사 시 NULL'$mig4$;
    EXECUTE $mig5$COMMENT ON COLUMN public.shipping_records.sent_by_name IS '[2026-11-30] 발송 완료 처리 시점의 관리자 이름 스냅샷. 미발송이면 빈 값'$mig5$;
    EXECUTE $mig6$-- ─────────────────────────────────────────────────────────────────────────────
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
END $$$mig6$;
    EXECUTE $mig7$-- ─────────────────────────────────────────────────────────────────────────────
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
$function$$mig7$;
    EXECUTE $mig8$-- 운송장번호 입력 — 발송 완료 건만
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
$function$$mig8$;
    EXECUTE $mig9$-- ─────────────────────────────────────────────────────────────────────────────
-- [D] 권한
-- ─────────────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.shipping_admin_set_sent(uuid[], boolean)   FROM PUBLIC, anon$mig9$;
    EXECUTE $mig10$REVOKE ALL ON FUNCTION public.shipping_admin_set_tracking(uuid, text)    FROM PUBLIC, anon$mig10$;
    EXECUTE $mig11$GRANT EXECUTE ON FUNCTION public.shipping_admin_set_sent(uuid[], boolean) TO authenticated, service_role$mig11$;
    EXECUTE $mig12$GRANT EXECUTE ON FUNCTION public.shipping_admin_set_tracking(uuid, text)  TO authenticated, service_role$mig12$;
    EXECUTE $mig13$-- ─────────────────────────────────────────────────────────────────────────────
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
END $$$mig13$;
  END LOOP;
  v_out := v_out || E'\nM0 마이그레이션 2회 실행(멱등) : PASS';  v_pass := v_pass + 1;

  -- 대상 고르기: 관리자(super) 1명 · 관리자가 아닌 등록자의 오늘 등록 건 2개
  SELECT a.user_id, p.name INTO v_admin, v_admin_name FROM public.admin_roles a JOIN public.profiles p ON p.id = a.user_id WHERE a.role = 'super' ORDER BY a.granted_at LIMIT 1;
  SELECT r.user_id INTO v_owner FROM public.shipping_records r
   WHERE r.deleted_at IS NULL AND r.issued_on = (now() AT TIME ZONE 'Asia/Seoul')::date
     AND NOT EXISTS (SELECT 1 FROM public.admin_roles a WHERE a.user_id = r.user_id AND a.role IN ('shipping','super'))
   GROUP BY r.user_id ORDER BY count(*) DESC LIMIT 1;
  SELECT id INTO v_a FROM public.shipping_records WHERE user_id = v_owner AND deleted_at IS NULL AND issued_on = (now() AT TIME ZONE 'Asia/Seoul')::date ORDER BY created_at LIMIT 1;
  SELECT id INTO v_b FROM public.shipping_records WHERE deleted_at IS NULL AND id <> v_a ORDER BY created_at LIMIT 1;
  IF v_admin IS NULL OR v_owner IS NULL OR v_a IS NULL OR v_b IS NULL THEN
    RAISE EXCEPTION 'SIM_SETUP 대상 없음 admin=% owner=% a=% b=%', v_admin IS NOT NULL, v_owner IS NOT NULL, v_a IS NOT NULL, v_b IS NOT NULL;
  END IF;
  SELECT updated_at INTO v_upd FROM public.shipping_records WHERE id = v_a;

  -- T1 로그인 없음
  PERFORM set_config('request.jwt.claims', '{}', true);  PERFORM set_config('request.jwt.claim.sub', '', true);
  BEGIN PERFORM public.shipping_admin_set_sent(ARRAY[v_a], true); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_AUTHENTICATED';  v_out := v_out || E'\nT1 로그인 없이 발송 처리 → NOT_AUTHENTICATED : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T2·T3 일반 직원(등록자)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  BEGIN PERFORM public.shipping_admin_set_sent(ARRAY[v_a], true); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_SHIPPING_ADMIN';  v_out := v_out || E'\nT2 일반 직원이 발송 처리 → NOT_SHIPPING_ADMIN : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_admin_set_tracking(v_a, '123'); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_SHIPPING_ADMIN';  v_out := v_out || E'\nT3 일반 직원이 운송장번호 입력 → NOT_SHIPPING_ADMIN : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T4~ 관리자
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  BEGIN PERFORM public.shipping_admin_set_tracking(v_a, '123'); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_SENT_YET';  v_out := v_out || E'\nT4 미발송 건에 운송장번호 입력 → NOT_SENT_YET : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_admin_set_sent(ARRAY[]::uuid[], true); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'INVALID:payload';  v_out := v_out || E'\nT5 선택 0건으로 발송 처리 → INVALID:payload : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  SELECT array_agg(x) INTO v_rows FROM public.shipping_admin_set_sent(ARRAY[v_a, v_b], true) x;
  SELECT count(*) INTO v_n FROM unnest(v_rows) x WHERE x.sent_at IS NOT NULL AND x.sent_by = v_admin AND x.sent_by_name = v_admin_name;
  SELECT sent_at INTO v_t1 FROM public.shipping_records WHERE id = v_a;
  v_ok := cardinality(v_rows) = 2 AND v_n = 2 AND (SELECT updated_at FROM public.shipping_records WHERE id = v_a) = v_upd;
  v_out := v_out || E'\nT6 2건 발송 완료 처리 → 2건 반환·시각·처리자 기록·updated_at 불변 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL n=' || v_n END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  PERFORM pg_sleep(0.01);
  PERFORM public.shipping_admin_set_sent(ARRAY[v_a], true);
  v_ok := (SELECT sent_at FROM public.shipping_records WHERE id = v_a) = v_t1;
  v_out := v_out || E'\nT7 이미 완료인 건 재처리 → 처음 시각 유지 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  v_row := public.shipping_admin_set_tracking(v_a, '  1234-5678  ');
  v_ok := v_row.tracking_no = '1234-5678' AND v_row.sent_at = v_t1 AND v_row.updated_at = v_upd;
  v_out := v_out || E'\nT8 발송 완료 건 운송장번호 입력 → 앞뒤 공백 제거 저장·updated_at 불변 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_row.tracking_no END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T9·T10 등록자: 발송 완료 건 수정·삭제 차단 (오늘 등록 건 = 당일 규칙은 통과하는 상태)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  BEGIN PERFORM public.shipping_update(v_a, '{}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'SENT_LOCKED';  v_out := v_out || E'\nT9 등록자가 발송 완료 건 수정 → SENT_LOCKED : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_delete(v_a); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'SENT_LOCKED' AND (SELECT deleted_at IS NULL FROM public.shipping_records WHERE id = v_a);
  v_out := v_out || E'\nT10 등록자가 발송 완료 건 삭제 → SENT_LOCKED·행 유지 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T11 관리자: 되돌리기
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  SELECT array_agg(x) INTO v_rows FROM public.shipping_admin_set_sent(ARRAY[v_a], false) x;
  v_ok := cardinality(v_rows) = 1 AND v_rows[1].sent_at IS NULL AND v_rows[1].sent_by IS NULL AND v_rows[1].sent_by_name = '' AND v_rows[1].tracking_no = '1234-5678'
          AND (SELECT sent_at IS NOT NULL FROM public.shipping_records WHERE id = v_b);
  v_out := v_out || E'\nT11 미발송으로 되돌리기 → 시각·처리자 비움·운송장번호 유지·다른 건 무영향 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T12·T13 등록자: 되돌린 뒤에는 기존 규칙대로 (빈 값 수정 = 필수 검증 오류, 삭제 = 성공)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  BEGIN PERFORM public.shipping_update(v_a, '{}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:project_no';  v_out := v_out || E'\nT12 되돌린 건 수정 → 잠금 해제(기존 필수 검증 REQUIRED:project_no 로 진행) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_delete(v_a); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = '(오류 없음)' AND (SELECT deleted_at IS NOT NULL FROM public.shipping_records WHERE id = v_a);
  v_out := v_out || E'\nT13 되돌린 건 당일 삭제 → 성공(기존 동작) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T14·T15 관리자: 삭제된 건
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  SELECT count(*) INTO v_n FROM public.shipping_admin_set_sent(ARRAY[v_a], true);
  v_ok := v_n = 0 AND (SELECT sent_at IS NULL FROM public.shipping_records WHERE id = v_a);
  v_out := v_out || E'\nT14 삭제된 건 발송 처리 → 0건·변화 없음 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_admin_set_tracking(v_a, '1'); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_FOUND';  v_out := v_out || E'\nT15 삭제된 건 운송장번호 입력 → NOT_FOUND : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  RAISE EXCEPTION 'SIM_RESULT(전체 롤백) PASS=% FAIL=% %', v_pass, v_fail, v_out;
END
$sim$;

