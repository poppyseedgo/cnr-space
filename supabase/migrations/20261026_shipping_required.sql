-- ============================================================================
-- 20261026_shipping_required.sql
-- 운송내역서 — 발신처·수신처의 회사·주소를 필수 입력으로
--
-- ✅ 변경 이력
--  - [2026-12-02 운영 적용] Supabase(jjzcqpbwkkujttwxksvy) 적용 완료 — MCP apply_migration '20261026_shipping_required'(이력 20261202053521, BEGIN~COMMIT 사이 본문). 검증 블록 통과.
--      적용 전: 이 파일을 2회 실행(멱등)하고 실제 함수로 17항목을 돌린 뒤 전체 롤백 — 잔여 없음(건수 74 · 오늘 순번 · shipping_fill 본문 md5 e0c697aa 그대로).
--      적용 후: shipping_fill 본문 md5 97a088f2, 배포된 함수로 6항목 재확인 후 전체 롤백 (_sim_shipping_20261202/_sim__required_result_20261202.txt).
--      적용 시점에 수신처 회사 공란 5건은 등록자가 이미 채워 0건, 발신처 회사 공란 4건은 그대로 남아 있다(기존 행은 건드리지 않음).
--  - [2026-12-02] 신규 (고지 확정 2026-12-02 "필수값 변경은 설계대로 변경 진행")
--      · 배경: 수신처 회사 칸을 비운 채 등록된 건이 운영에서 5건 나왔다(2026-12-02, 관리자 목록·엑셀의 '수신처' 열이 공란).
--              값이 저장 중 사라진 것이 아니라, 11/19 설계 때 그룹웨어 신청 화면의 필수 표시를 그대로 옮기면서
--              회사·주소 4칸이 화면 필수 목록 · 라벨 표시 · DB 검증 세 곳 모두에서 빠져 있었다.
--      · [A] shipping_fill — 필수 텍스트 목록에 4칸 추가:
--              sender_company(발신처 회사) · sender_addr1(발신처 주소) · receiver_company(수신처 회사) · receiver_addr1(수신처 주소)
--            비어 있거나 공백뿐이면 REQUIRED:<칸>. 등록(shipping_create)·수정(shipping_update) 둘 다 이 함수를 거친다.
--            본문은 운영 배포본(pg_get_functiondef)을 읽어 해당 1줄만 치환한다(손으로 다시 옮겨 적지 않는다).
--            검사 순서 = 화면 입력 순서(발신처 회사 → 담당자 → 전화번호 → 주소 → 수신처 같은 순서).
--      · 그대로 두는 것: 상세주소 · 우편번호 · 내용물 · 단위 · 운송장번호 · 비고(선택 입력), 번호 발급 · 당일 수정 · 발송 완료 잠금,
--            관리자 발송 처리 · 운송장번호 입력(두 함수는 shipping_fill 을 거치지 않는다 — 공란 건도 발송 처리 가능).
--      · 기존 행은 건드리지 않는다. 회사가 비어 있는 기존 건은 등록자가 수정할 때 값을 채워야 저장된다.
--
-- 실행: Supabase SQL Editor 전체 Run 또는 MCP apply_migration (트랜잭션 1개 · 멱등)
-- 시뮬: _sim_shipping_20261202/_sim__required_result_20261202.txt (운영 DB 에서 트랜잭션 실행 후 전체 롤백)
-- 순서: 20261025_shipping_sent.sql → 이 파일
-- 배포 짝: 프론트 fix/shipping-required-fields (필수 목록 · 라벨 * · 칸 아래 오류 문구 · 수신처 회사 안내문)
--          이 파일을 먼저 적용해도 이전 화면은 그대로 동작한다 — 빈 채로 등록하면 서버가 막고
--          화면은 "수신처 회사은(는) 필수 항목입니다." 안내를 띄운다(칸 이름은 data/shipping.ts SHIPPING_FIELD_LABELS 에 이미 있다).
-- 롤백: _rollback_20261026_shipping_required.sql
-- ============================================================================
BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- [A] shipping_fill — 필수 텍스트 목록 1줄 치환
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_def  text;
  v_hits integer;
  c_frm  constant text := $f$FOREACH k IN ARRAY ARRAY['project_no','sender_name','sender_phone','receiver_name','receiver_phone'] LOOP$f$;
  c_rep  constant text := $t$FOREACH k IN ARRAY ARRAY['project_no','sender_company','sender_name','sender_phone','sender_addr1','receiver_company','receiver_name','receiver_phone','receiver_addr1'] LOOP   -- ← [2026-12-02 20261026] 발신처·수신처 회사·주소 4칸 필수 (값 읽기는 아래 '선택 텍스트' 자리 그대로)$t$;
BEGIN
  SELECT pg_get_functiondef('public.shipping_fill(jsonb)'::regprocedure) INTO v_def;
  IF position(c_rep IN v_def) > 0 THEN
    RAISE NOTICE '[A] shipping_fill 이미 반영됨 — 건너뜀';
  ELSE
    v_hits := (length(v_def) - length(replace(v_def, c_frm, ''))) / length(c_frm);
    IF v_hits <> 1 THEN
      RAISE EXCEPTION '[A] shipping_fill 치환 대상 줄이 %곳 — 1곳이어야 합니다(운영 본문이 예상과 다름)', v_hits;
    END IF;
    EXECUTE replace(v_def, c_frm, c_rep);
  END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 검증
-- ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_fill text;
  v_err  text;
  k      text;
  c_ok   constant jsonb := jsonb_build_object(
    'project_no', 'CNR', 'billable', false, 'item_type', 'parcel', 'direction', 'send', 'quantity', '1', 'region', 'seoul',
    'sender_company', '씨엔알리서치(본사)', 'sender_name', '검증', 'sender_phone', '02-0000-0000', 'sender_addr1', '서울특별시 강남구 역삼로 412',
    'receiver_company', '검증기관', 'receiver_name', '검증', 'receiver_phone', '02-0000-0000', 'receiver_addr1', '서울특별시 종로구 대학로 101');
BEGIN
  SELECT prosrc INTO v_fill FROM pg_proc WHERE oid = 'public.shipping_fill(jsonb)'::regprocedure;
  IF v_fill NOT LIKE '%''project_no'',''sender_company'',''sender_name'',''sender_phone'',''sender_addr1'',''receiver_company'',''receiver_name'',''receiver_phone'',''receiver_addr1''%'
    THEN RAISE EXCEPTION '[검증 A] shipping_fill 필수 목록 미반영'; END IF;
  -- 20261023 · 20261024 의 규칙이 그대로 남아 있는지
  IF v_fill NOT LIKE '%REQUIRED:billable%' OR v_fill NOT LIKE '%INVALID:quantity%'
     OR v_fill NOT LIKE '%INVALID:sender_zip%' OR v_fill NOT LIKE '%INVALID:receiver_zip%'
    THEN RAISE EXCEPTION '[검증 A] 기존 규칙 유실'; END IF;

  -- 동작: 모두 채우면 통과, 4칸 각각 비우면(빈 값 · 공백뿐 · 칸 자체 없음) REQUIRED:<칸>
  PERFORM public.shipping_fill(c_ok);
  FOREACH k IN ARRAY ARRAY['sender_company','sender_addr1','receiver_company','receiver_addr1'] LOOP
    BEGIN PERFORM public.shipping_fill(c_ok || jsonb_build_object(k, ''));    v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
    IF v_err <> 'REQUIRED:' || k THEN RAISE EXCEPTION '[검증 A] % 빈 값 → % (REQUIRED 이어야 함)', k, v_err; END IF;
    BEGIN PERFORM public.shipping_fill(c_ok || jsonb_build_object(k, '   ')); v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
    IF v_err <> 'REQUIRED:' || k THEN RAISE EXCEPTION '[검증 A] % 공백 → % (REQUIRED 이어야 함)', k, v_err; END IF;
    BEGIN PERFORM public.shipping_fill(c_ok - k);                            v_err := '(오류 없음)'; EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
    IF v_err <> 'REQUIRED:' || k THEN RAISE EXCEPTION '[검증 A] % 칸 없음 → % (REQUIRED 이어야 함)', k, v_err; END IF;
  END LOOP;

  -- CREATE OR REPLACE 는 권한을 유지한다 — 그대로인지 확인
  IF has_function_privilege('authenticated', 'public.shipping_fill(jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.shipping_fill(jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.shipping_create(jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.shipping_update(uuid,jsonb)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.shipping_records', 'INSERT')
    THEN RAISE EXCEPTION '[검증 G] 권한이 20261025 와 달라짐'; END IF;

  RAISE NOTICE '[20261026] 검증 통과 — 필수 텍스트 9칸(회사·주소 4칸 추가) · 기존 규칙·권한 유지';
END $$;

COMMIT;
