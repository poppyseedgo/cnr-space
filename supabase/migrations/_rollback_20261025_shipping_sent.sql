-- ============================================================================
-- _rollback_20261025_shipping_sent.sql — 20261025_shipping_sent.sql 되돌리기
-- ⚠ 저장된 발송 완료 시각·처리자가 삭제된다(운송장번호 값은 남는다).
--   프론트(발송 상태 배포본)를 먼저 이전 버전으로 되돌린 뒤 실행할 것 —
--   그대로 두면 관리자 목록의 '미발송/발송' 필터 조회와 발송 처리 버튼이 오류를 낸다.
-- 실행: Supabase SQL Editor 전체 Run (트랜잭션 1개 · 멱등)
-- ============================================================================
BEGIN;
DO $$
DECLARE
  r     record;
  v_def text;
  c_frm constant text := $f$  IF v_cur.sent_at IS NOT NULL THEN
    RAISE EXCEPTION 'SENT_LOCKED' USING ERRCODE = 'P0001';   -- ← [2026-11-30 20261025] 발송 완료 건은 수정·삭제 불가
  END IF;
$f$;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES (1, 'public.shipping_update(uuid,jsonb)'), (2, 'public.shipping_delete(uuid)')) AS x(ord, fn) ORDER BY ord
  LOOP
    SELECT pg_get_functiondef(r.fn::regprocedure) INTO v_def;
    IF position(c_frm IN v_def) > 0 THEN EXECUTE replace(v_def, c_frm, ''); END IF;
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS public.shipping_admin_set_sent(uuid[], boolean);
DROP FUNCTION IF EXISTS public.shipping_admin_set_tracking(uuid, text);
ALTER TABLE public.shipping_records DROP COLUMN IF EXISTS sent_at;
ALTER TABLE public.shipping_records DROP COLUMN IF EXISTS sent_by;
ALTER TABLE public.shipping_records DROP COLUMN IF EXISTS sent_by_name;
COMMIT;
