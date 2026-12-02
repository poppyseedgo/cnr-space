-- ⚠ LOCAL_ONLY — 운영 반영 파일 아님. 드라이런: 문장 1개(DO)이고 끝에서 반드시 예외를 던져 전부 롤백된다.
--   20261026_shipping_required.sql (발신처·수신처 회사·주소 필수) 를 2회 실행한 뒤, 실제 함수(shipping_create · shipping_update · 관리자 함수)로 시나리오를 돌린다.
--   등록자 = 운송내역서를 등록한 적 있는 '관리자가 아닌' 직원 1명. 시뮬이 만든 건·바꾼 값·올린 순번은 마지막 예외로 모두 사라진다.
DO $sim$
DECLARE
  v_admin  uuid;
  v_owner  uuid;
  v_new    uuid;
  v_p      jsonb;
  v_out    text := '';
  v_err    text;
  v_row    public.shipping_records;
  v_n      integer;
  v_cnt0   bigint;
  v_seq0   integer;
  v_today  date := (now() AT TIME ZONE 'Asia/Seoul')::date;
  v_pass   integer := 0;  v_fail integer := 0;
  v_ok     boolean;
  k        text;
BEGIN
  -- 마이그레이션 2회 (멱등 확인) — 문장 /*__N__*/개
  FOR v_n IN 1..2 LOOP
/*__MIGRATION__*/
  END LOOP;
  v_out := v_out || E'\nM0 마이그레이션 2회 실행(멱등) : PASS';  v_pass := v_pass + 1;

  -- 대상 고르기: 관리자(super) 1명 · 관리자가 아닌 등록자 1명
  SELECT a.user_id INTO v_admin FROM public.admin_roles a JOIN public.profiles p ON p.id = a.user_id WHERE a.role = 'super' ORDER BY a.granted_at LIMIT 1;
  SELECT r.user_id INTO v_owner FROM public.shipping_records r JOIN public.profiles p ON p.id = r.user_id
   WHERE NOT EXISTS (SELECT 1 FROM public.admin_roles a WHERE a.user_id = r.user_id AND a.role IN ('shipping','super'))
   ORDER BY r.created_at DESC LIMIT 1;
  IF v_admin IS NULL OR v_owner IS NULL THEN
    RAISE EXCEPTION 'SIM_SETUP 대상 없음 admin=% owner=%', v_admin IS NOT NULL, v_owner IS NOT NULL;
  END IF;
  SELECT count(*) INTO v_cnt0 FROM public.shipping_records;
  SELECT COALESCE((SELECT last_seq FROM public.shipping_no_counters WHERE item_type = 'parcel' AND issued_on = v_today), 0) INTO v_seq0;

  -- 화면(toPayload)이 보내는 것과 같은 모양 — 23칸 전부
  v_p := jsonb_build_object(
    'project_no', 'SIM-REQ', 'billable', false, 'item_type', 'parcel', 'requested_on', v_today::text,
    'direction', 'send', 'unit', 'document', 'quantity', '1', 'contents', '', 'tracking_no', '', 'region', 'seoul', 'note', '')
    || jsonb_build_object(
    'sender_company', '씨엔알리서치(본사)', 'sender_name', '시뮬', 'sender_phone', '02-0000-0000', 'sender_addr1', '서울특별시 강남구 역삼로 412', 'sender_addr2', '', 'sender_zip', '06199',
    'receiver_company', '시뮬수신처', 'receiver_name', '시뮬', 'receiver_phone', '02-0000-0000', 'receiver_addr1', '서울특별시 종로구 대학로 101 (서울대학교병원)', 'receiver_addr2', '', 'receiver_zip', '03080');

  -- T1 로그인 없음 — 판정 순서 그대로(로그인 → 직원정보 → 입력값)
  PERFORM set_config('request.jwt.claims', '{}', true);  PERFORM set_config('request.jwt.claim.sub', '', true);
  BEGIN PERFORM public.shipping_create(v_p || '{"receiver_company":""}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'NOT_AUTHENTICATED';  v_out := v_out || E'\nT1 로그인 없이 등록 → NOT_AUTHENTICATED : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T2~T5 등록자: 새 필수 4칸을 하나씩 비우고 등록
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  v_n := 1;
  FOREACH k IN ARRAY ARRAY['sender_company','sender_addr1','receiver_company','receiver_addr1'] LOOP
    v_n := v_n + 1;
    BEGIN PERFORM public.shipping_create(v_p || jsonb_build_object(k, '')); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
    v_ok := v_err = 'REQUIRED:' || k;  v_out := v_out || E'\nT' || v_n || ' ' || k || ' 를 비우고 등록 → REQUIRED:' || k || ' : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
    IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  END LOOP;

  -- T6 공백뿐 · T7 칸 자체가 없는 payload(이전 화면 모양)
  BEGIN PERFORM public.shipping_create(v_p || '{"receiver_company":"   "}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:receiver_company';  v_out := v_out || E'\nT6 수신처 회사에 공백만 → REQUIRED:receiver_company : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_create(v_p - 'receiver_company'); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:receiver_company';  v_out := v_out || E'\nT7 수신처 회사 칸이 없는 payload → REQUIRED:receiver_company : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T8 빈 payload — 첫 오류는 기존과 같이 프로젝트명 · T9 발신처·수신처 회사 둘 다 비움 — 화면 입력 순서대로 발신처가 먼저
  BEGIN PERFORM public.shipping_create('{}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:project_no';  v_out := v_out || E'\nT8 빈 payload → REQUIRED:project_no(기존 첫 오류 그대로) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN PERFORM public.shipping_create(v_p || '{"sender_company":"","receiver_company":""}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:sender_company';  v_out := v_out || E'\nT9 발신처·수신처 회사 둘 다 비움 → REQUIRED:sender_company(화면 순서) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T10 막힌 등록은 흔적을 남기지 않는다 (건수 · 순번 그대로)
  v_ok := (SELECT count(*) FROM public.shipping_records) = v_cnt0
          AND COALESCE((SELECT last_seq FROM public.shipping_no_counters WHERE item_type = 'parcel' AND issued_on = v_today), 0) = v_seq0;
  v_out := v_out || E'\nT10 막힌 등록 8회 뒤 건수·순번 변화 없음 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T11 모두 채운 등록 — 성공, 번호 발급, 앞뒤 공백 제거 저장
  BEGIN
    v_row := public.shipping_create(v_p || '{"receiver_company":"  시뮬수신처  "}'::jsonb);  v_err := '(오류 없음)';  v_new := v_row.id;
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = '(오류 없음)' AND v_row.seq = v_seq0 + 1 AND v_row.shipping_no = '택배-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad((v_seq0 + 1)::text, 3, '0')
          AND v_row.receiver_company = '시뮬수신처' AND v_row.sender_company = '씨엔알리서치(본사)' AND v_row.receiver_zip = '03080' AND v_row.user_id = v_owner;
  v_out := v_out || E'\nT11 모두 채운 등록 → 성공·다음 순번·공백 제거 저장 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err || ' ' || COALESCE(v_row.shipping_no, '') END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T12 수정: 수신처 주소를 비우면 막히고 저장값 그대로 · T13 채워서 수정하면 저장
  BEGIN PERFORM public.shipping_update(v_new, v_p || '{"receiver_addr1":""}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:receiver_addr1' AND (SELECT receiver_addr1 FROM public.shipping_records WHERE id = v_new) = '서울특별시 종로구 대학로 101 (서울대학교병원)';
  v_out := v_out || E'\nT12 수정에서 수신처 주소 비움 → REQUIRED:receiver_addr1·저장값 그대로 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;
  BEGIN v_row := public.shipping_update(v_new, v_p || '{"receiver_company":"서울대학교병원"}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = '(오류 없음)' AND v_row.receiver_company = '서울대학교병원' AND v_row.shipping_no = '택배-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad((v_seq0 + 1)::text, 3, '0');
  v_out := v_out || E'\nT13 채워서 수정 → 저장·번호 그대로 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T14 회사가 비어 있는 기존 건(시뮬에서만 직접 비움): 등록자가 그대로 저장하면 막힌다 = 수정할 때 채우게 된다
  UPDATE public.shipping_records SET receiver_company = '' WHERE id = v_new;
  BEGIN PERFORM public.shipping_update(v_new, v_p || '{"receiver_company":"","note":"비고만 수정"}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'REQUIRED:receiver_company';  v_out := v_out || E'\nT14 회사가 빈 기존 건을 비운 채 수정 → REQUIRED:receiver_company : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T15 관리자: 회사가 비어 있는 건도 발송 완료 처리 · 운송장번호 입력은 그대로 된다(두 함수는 입력값 검증을 거치지 않는다)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  BEGIN
    SELECT count(*) INTO v_n FROM public.shipping_admin_set_sent(ARRAY[v_new], true);
    v_row := public.shipping_admin_set_tracking(v_new, ' 1234 ');  v_err := '(오류 없음)';
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = '(오류 없음)' AND v_n = 1 AND v_row.sent_at IS NOT NULL AND v_row.tracking_no = '1234' AND v_row.receiver_company = '';
  v_out := v_out || E'\nT15 회사가 빈 건 관리자 발송 처리·운송장번호 입력 → 그대로 동작 : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  -- T16 등록자: 발송 완료 건 수정 — 잠금 판정이 입력값 검증보다 먼저(기존 순서 그대로)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  BEGIN PERFORM public.shipping_update(v_new, v_p || '{"receiver_company":""}'::jsonb); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  v_ok := v_err = 'SENT_LOCKED';  v_out := v_out || E'\nT16 발송 완료 건을 등록자가 수정 → SENT_LOCKED(잠금이 먼저) : ' || CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL ' || v_err END;
  IF v_ok THEN v_pass := v_pass + 1; ELSE v_fail := v_fail + 1; END IF;

  RAISE EXCEPTION 'SIM_RESULT(전체 롤백) PASS=% FAIL=% %', v_pass, v_fail, v_out;
END
$sim$;
