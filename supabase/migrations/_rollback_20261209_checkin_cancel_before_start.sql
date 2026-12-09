-- ============================================================================
-- [롤백] 20261209_checkin_cancel_before_start.sql 되돌리기                    (2026-12-09)
--
--   ⚠ 실행하면 체크인한 예약은 시작 전이라도 다시 취소할 수 없게 된다
--     (예약 상세의 [예약 취소] 가 영어 "BLOCKED: …" 오류로 실패하던 2026-12-09 이전 상태).
--     '취소 예외' 가 정상 예약을 잘못 취소시키는 장애가 확인됐을 때만 사용할 것.
--   [A] 함수 본문은 2026-12-09 운영 실측본 그대로.  [B] 챗봇 문구는 이전 문구로 복귀.
--   두 블록은 서로 독립 — 문제가 된 블록만 골라 실행해도 된다.
-- 실행: Supabase SQL Editor 전체 Run
-- ============================================================================
BEGIN;

-- [A] 체크인 건 취소 차단 — 시각 무관 전부 차단(이전 동작)
CREATE OR REPLACE FUNCTION public.block_cancel_on_checked_in()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF session_user = 'postgres' THEN
    RETURN NEW;
  END IF;

  IF (OLD.checked_in = TRUE OR OLD.early_ended = TRUE)
     AND (OLD.status != NEW.status
          OR OLD.auto_cancelled != NEW.auto_cancelled)
  THEN
    RAISE EXCEPTION
      'BLOCKED: checked_in/early_ended booking cannot be cancelled (booking_id=%, checked_in=%, early_ended=%)',
      NEW.id, NEW.checked_in, NEW.early_ended
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

-- [B] GA 가이드 챗봇 지식 — 이전 문구
DO $$
BEGIN
  IF to_regclass('public.kb_chunks') IS NOT NULL THEN
    UPDATE public.kb_chunks
       SET content = '체크인은 회의 시작 5분 전부터 시작 후 10분까지 총 15분간 가능하며, 예약자와 참석자 모두 체크인할 수 있습니다. 시작 후 5분에 노쇼(자동취소) 경고가 표시되고, 시작 후 10분까지 체크인하지 않으면 예약이 자동 취소되어 회의실이 반납되며 노쇼자로 등록되어 이용에 제한이 있을 수 있습니다. 예: 10:00 회의는 09:55부터 체크인 가능, 10:10에 자동 취소.',
           updated_at = now()
     WHERE id = 'ga-2-2-3';
  END IF;
END $$;

COMMIT;

SELECT (SELECT prosrc NOT LIKE '%CHECKIN_CANCEL_BEFORE_START%' FROM pg_proc WHERE oid = 'public.block_cancel_on_checked_in()'::regprocedure) AS "롤백_완료";
