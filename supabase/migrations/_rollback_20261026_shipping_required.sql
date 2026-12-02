-- ============================================================================
-- _rollback_20261026_shipping_required.sql — 20261026_shipping_required.sql 되돌리기
--   shipping_fill 의 필수 텍스트 목록을 5칸(프로젝트명 · 발신처/수신처 담당자·전화번호)으로 되돌린다.
--   되돌리면 발신처·수신처의 회사·주소를 비운 채로 다시 등록할 수 있게 된다. 저장된 값은 바뀌지 않는다.
--   프론트(필수 표시 배포본)는 그대로 둬도 동작한다 — 화면이 먼저 막을 뿐이다.
-- 실행: Supabase SQL Editor 전체 Run (트랜잭션 1개 · 멱등)
-- ============================================================================
BEGIN;
DO $$
DECLARE
  v_def text;
  c_frm constant text := $f$FOREACH k IN ARRAY ARRAY['project_no','sender_company','sender_name','sender_phone','sender_addr1','receiver_company','receiver_name','receiver_phone','receiver_addr1'] LOOP   -- ← [2026-12-02 20261026] 발신처·수신처 회사·주소 4칸 필수 (값 읽기는 아래 '선택 텍스트' 자리 그대로)$f$;
  c_rep constant text := $t$FOREACH k IN ARRAY ARRAY['project_no','sender_name','sender_phone','receiver_name','receiver_phone'] LOOP$t$;
BEGIN
  SELECT pg_get_functiondef('public.shipping_fill(jsonb)'::regprocedure) INTO v_def;
  IF position(c_frm IN v_def) > 0 THEN EXECUTE replace(v_def, c_frm, c_rep); END IF;
END $$;
COMMIT;
