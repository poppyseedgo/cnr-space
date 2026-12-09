-- ============================================================================
-- 체크인 후 '시작 전' 취소 허용 + GA 챗봇 체크인 정책 문구 갱신              (2026-12-09)
--
-- 배경 (고지 확정 2026-12-09 — 체크인 가능 시간을 시작 10분 전으로 확대하면서):
--   "체크인 후여도 회의 시작 시간 이전이라면 예약을 변경할 수 있고, 취소도 가능."
--
-- 지금까지의 동작 (운영 실측 2026-12-09):
--   block_cancel_on_checked_in() 이 checked_in=true 인 예약의 상태 변경을 시각과 무관하게 전부 막는다.
--   그런데 예약 상세 화면은 '시작 전 체크인 완료' 상태에서도 [예약 취소] 버튼을 보여 주고 있어,
--   누르면 이 트리거에 막혀 "BLOCKED: checked_in/early_ended booking cannot be cancelled …" 영어 오류가 떴다.
--   (예약 변경은 status 가 그대로라 지금도 통과 — 최근 120일 10건, 전부 종료시간·참석자 변경)
--
-- 변경:
--   [A] block_cancel_on_checked_in() — 아래 조건을 모두 만족하면 막지 않고 통과시킨다
--         · 체크인 완료(checked_in=true)이고 조기반납(early_ended) 아님
--         · 아직 시작 전 (서버 시각 now() < start_at)  ← 화면 시계가 아니라 DB 시계로 판정
--         · 사람이 한 취소 (status → 'cancelled' 이고 cancelled_by ∈ user · admin · departed)
--       통과시킬 때 checked_in 을 false 로 되돌린다.
--         이유: "취소된 예약 + checked_in=true" 는 정상 흐름에서는 나올 수 없던 조합이라(최근 60일 0건.
--               전체 기간으로는 과거 오염 데이터 22건 — 4/22~23 오픈 사고 20건 · 5/19 1건 · 9/21 1건) 화면·통계 20여 곳이
--               그 조합을 전제로 하지 않는다. 되돌려 두면 평범한 '예약자 취소' 행과 같은 모양이 된다.
--               ← [2026-12-09 정정] 처음엔 '운영 0건'으로 적었으나 60일 창 기준이었다. 전체 기간 실측값으로 고침
--               체크인했던 사실은 audit_log(BOOKING_CHECKIN → BOOKING_CANCELLED)에 그대로 남는다.
--       그대로 막는 것 (무변경):
--         · 시작 이후의 체크인 건 취소 (진행 중 회의 보호 — 이 트리거의 원래 목적)
--         · 조기반납 건
--         · 시스템 표식(cancelled_by='system')·노쇼 전환(status 는 confirmed 인 채 auto_cancelled 만 변경)
--         · 취소가 아닌 상태 변경 (예: confirmed → pending)
--       postgres 세션(SQL Editor 수동 복구) 우회는 그대로.
--   [B] kb_chunks 'ga-2-2-3' (GA 가이드 챗봇 · 체크인 정책) 문구를 새 정책으로 갱신
--         5분 전·총 15분·09:55 → 10분 전·총 20분·09:50 + 정각 알림 + 체크인 후 시작 전 변경·취소
--
-- 무변경: 노쇼 판정(noshow_grace_minutes()=10 · mark_noshow · block_premature_noshow · block_noshow_on_checked_in),
--         예약 쓰기 가드(guard_booking_client_write — 취소는 예약자·참석자·관리자만, 이 트리거 뒤에 그대로 실행)
--
-- 멱등: CREATE OR REPLACE + 조건부 UPDATE — 여러 번 실행해도 결과가 같다.
-- 실행 순서: 이 파일 하나. 프론트·Edge 배포와 순서 무관 (화면은 이미 이 상태에서 [예약 취소] 버튼을 보여 주고 있다).
-- 되돌리기: _rollback_20261209_checkin_cancel_before_start.sql
-- 실행: Supabase SQL Editor 전체 Run (또는 MCP apply_migration)
--
--  - [2026-12-09 운영 적용] 12:24 KST Supabase(jjzcqpbwkkujttwxksvy) 적용 완료 — MCP apply_migration 'checkin_cancel_before_start'
--      (이력 20261209032448, BEGIN~COMMIT 사이 본문 그대로). 고지 지시: "운영시간 규칙 무관하게 지금 배포(점심시간)".
--      순서: PR #23 병합(main 3fbc8a3) → 이 파일 적용 → 화면 운영 배포 확인(12:25) → send-notification v124(12:40) → checkin-reminder v56(12:40)
--      적용 전: 로컬 PG16 시뮬 19케이스 × 5단계 불일치 0, 롤백 파일 본문 = 운영 함수 md5 06f90c09(462자) 일치 확인.
--      적용 후: block_cancel_on_checked_in 본문 md5 98d8cf75(817자) = 이 파일 본문과 일치, 트리거 활성(O),
--               kb_chunks ga-2-2-3 문구 md5 a58117b2(340자) = 이 파일 문구와 일치.
--      전체 배포 기록: docs/DEPLOY_CHECKIN_10MIN_20261209.md
-- ============================================================================
BEGIN;

-- ── [A] 체크인 건 취소 차단 — 시작 전 '사람이 한 취소'만 예외 ─────────────────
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
    -- [2026-12-09] 시작 전 체크인 건의 사람이 한 취소는 허용하고 체크인을 해제한다 (CHECKIN_CANCEL_BEFORE_START)
    IF OLD.checked_in = TRUE
       AND OLD.early_ended IS NOT TRUE
       AND now() < OLD.start_at
       AND NEW.status = 'cancelled'
       AND NEW.cancelled_by IN ('user', 'admin', 'departed')
    THEN
      NEW.checked_in := FALSE;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION
      'BLOCKED: checked_in/early_ended booking cannot be cancelled (booking_id=%, checked_in=%, early_ended=%)',
      NEW.id, NEW.checked_in, NEW.early_ended
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

-- ── [B] GA 가이드 챗봇 지식 — 체크인 정책 문구 (테이블이 있는 환경에서만) ──────
DO $$
BEGIN
  IF to_regclass('public.kb_chunks') IS NOT NULL THEN
    UPDATE public.kb_chunks
       SET content = '체크인은 회의 시작 10분 전부터 시작 후 10분까지 총 20분간 가능하며, 예약자와 참석자 모두 체크인할 수 있습니다. 시작 10분 전에 체크인 요청 알림이 발송되고, 시작 정각에 알림이 한 번 더 발송됩니다(체크인 전이면 체크인 재요청, 체크인을 마쳤으면 회의 시작 알림). 시작 후 5분에 노쇼(자동취소) 경고가 표시되고, 시작 후 10분까지 체크인하지 않으면 예약이 자동 취소되어 회의실이 반납되며 노쇼자로 등록되어 이용에 제한이 있을 수 있습니다. 체크인한 뒤에도 회의 시작 전이라면 예약을 변경하거나 취소할 수 있습니다. 예: 10:00 회의는 09:50부터 체크인 가능, 10:10에 자동 취소.',
           updated_at = now()
     WHERE id = 'ga-2-2-3'
       AND content NOT LIKE '%시작 10분 전부터 시작 후 10분까지 총 20분간%';
  END IF;
END $$;

COMMIT;

-- ── 확인 (결과 1행) ─────────────────────────────────────────────────────────
SELECT
  (SELECT prosrc LIKE '%CHECKIN_CANCEL_BEFORE_START%' FROM pg_proc WHERE oid = 'public.block_cancel_on_checked_in()'::regprocedure) AS "취소_예외_적용",
  (SELECT tgenabled = 'O' FROM pg_trigger WHERE tgname = 'trg_block_cancel_on_checked_in' AND NOT tgisinternal)                   AS "트리거_활성",
  -- kb_chunks 가 없는 환경(로컬 시뮬)에서도 이 확인 문이 파싱되도록 동적 조회 — 없으면 NULL
  CASE WHEN to_regclass('public.kb_chunks') IS NULL THEN NULL
       ELSE ((xpath('/row/ok/text()', query_to_xml(
              $q$SELECT (count(*) = 1) AS ok FROM public.kb_chunks WHERE id = 'ga-2-2-3' AND content LIKE '%총 20분간%'$q$,
              false, true, '')))[1])::text::boolean END                                                                            AS "챗봇_문구_갱신";
