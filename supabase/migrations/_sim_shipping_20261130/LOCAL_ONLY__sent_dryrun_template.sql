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
  -- 마이그레이션 2회 (멱등 확인) — 문장 /*__N__*/개
  FOR v_n IN 1..2 LOOP
/*__MIGRATION__*/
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
