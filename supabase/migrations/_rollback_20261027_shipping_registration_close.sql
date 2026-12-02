-- ============================================================================
-- _rollback_20261027_shipping_registration_close.sql — 20261027_shipping_registration_close.sql 되돌리기
--   일반 직원도 다시 새로 등록할 수 있게 된다. 저장된 데이터는 바뀌지 않는다.
--   프론트(종료 안내 배포본)는 그대로 둬도 된다 — 상태 함수가 없으면 화면은 이전과 같이 동작한다(배너 없음 · 등록 버튼 표시).
--   잠깐만 다시 열 때는 이 파일 대신 shipping_registration_state() 안의 true 를 false 로 바꾸는 편이 간단하다.
-- 실행: Supabase SQL Editor 전체 Run (트랜잭션 1개 · 멱등)
-- ============================================================================
BEGIN;
DO $$
DECLARE
  v_def text;
  c_frm constant text := $f$  IF NOT COALESCE((public.shipping_registration_state()->>'can_register')::boolean, false) THEN
    RAISE EXCEPTION 'REGISTRATION_CLOSED 신규 등록이 종료되었습니다. 새로고침 후 안내를 확인해 주세요.' USING ERRCODE = 'P0001';   -- ← [2026-12-02 20261027] 신규 등록 종료(관리자 제외)
  END IF;

$f$;
BEGIN
  SELECT pg_get_functiondef('public.shipping_create(jsonb)'::regprocedure) INTO v_def;
  IF position(c_frm IN v_def) > 0 THEN EXECUTE replace(v_def, c_frm, ''); END IF;
END $$;
DROP FUNCTION IF EXISTS public.shipping_registration_state();
COMMIT;
