// @ts-nocheck
/**
 * checkin-reminder Edge Function
 *
 * 매 1분 간격 cron 실행. 예약 시간 기준 3가지 시점에 알림 발송 요청.   ← [2026-12-09] 2가지 → 3가지 (정각 추가)
 *
 *   ① 예약 시작 10분 전 → type: checkin_before_5   (예약자 + 참석자) — 체크인 활성 시작 알림   ← [2026-12-09] 5분 → 10분 전 (타입 키는 유지)
 *   ② 예약 시작 정각    → 체크인 여부로 갈라 둘 중 하나                                       ← [2026-12-09] 신규
 *        · 미체크인     → type: checkin_at_start  (예약자 + 참석자) — 체크인 재요청
 *        · 체크인 완료  → type: meeting_started   (예약자 + 참석자) — 회의 시작 알림
 *   ③ 예약 시작 후 5분  → type: checkin_warning_5 (예약자 + 참석자) — 자동취소 5분 전 경고 (무변경)
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 변경 이력
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * [2025-04-13] 초기 버전
 *   · booking_attendees 조인 추가 (구 포맷 → 신 포맷)
 *   · 참석자 이메일 발송 로직 추가
 *
 * [2026-04-18 P2] 전면 리팩토링 — 336줄 → ~140줄 (58% 축소)
 *   · 자체 HTML 템플릿 3개 + 자체 sendEmail 완전 제거
 *   · 각 예약마다 send-notification Edge Function을 HTTP 호출하는 패턴으로 전환
 *   · 이 파일은 이제 "DB 조회 + 알림 트리거" 역할만
 *
 * [2026-12-09] 체크인 활성 10분 전 확대 + 정각 알림 2종 (고지 확정)
 *   변경 내용:
 *     · ① 체크인 요청 발송 시점: 시작 5분 전 → 10분 전 (프론트 CHECKIN_EARLY_MIN 5 → 10 과 짝)
 *         타입 키 checkin_before_5 는 유지 — notification_logs · notifications 이력이 이 키로 쌓여 있다
 *     · ② 정각 트리거 신규: 정각(±30초) 예약을 한 번 조회해 checked_in 값으로 타입을 가른다
 *         미체크인 → checkin_at_start(체크인 재요청) / 체크인 완료 → meeting_started(회의 시작 알림)
 *         조회를 한 번만 하는 이유: 미체크인·체크인 완료를 따로 조회하면 그 사이에 체크인한 건이
 *         두 조회에 모두 잡혀 메일이 2통 나간다
 *     · ③ 시작 후 5분 경고: 무변경
 *   설계 의도:
 *     · 메일 발송 시점 = 체크인 버튼이 열리는 시점. 메일이 먼저 가면 "메일은 왔는데 버튼이 안 눌린다"
 *       (2026-05-12 hotfix v2 사례) → 시점 상수를 프론트 time.ts 와 같은 이름으로 둔다
 *     · 실측(60일): 체크인의 40%가 버튼이 열린 첫 1분(메일 도착 직후), 78%가 시작 전 → 메일을 같이 옮겨야 효과가 난다
 *   배포 순서: 프론트(버튼 10분 전) → send-notification(신규 타입 정책) → 이 함수. 역순 금지
 *   노쇼 cutoff(start+10분) 변동 없음 — auto-cancel-bookings cron이 처리
 *
 * [2026-05-12] 체크인 활성 5분 전 핫픽스 — 트리거 3개 → 2개로 축소
 *   변경 내용:
 *     · ① checkin_before_10 (시작 10분 전 이동 안내) → 삭제
 *     · ② checkin_start (시작 시점 체크인 요청)      → 삭제
 *     · ③ checkin_warning_5 (시작 후 5분 경고)       → 유지
 *     · 신규: checkin_before_5 (시작 5분 전 체크인 요청 + 체크인 활성 시작 알림)
 *   설계 의도:
 *     · 체크인 활성 윈도우가 [start-5분, start+10분]으로 변경됨에 따라
 *       체크인 요청 메일도 활성 시작 시점(5분 전)에 발송
 *     · 10분 전 이동 안내는 5분 전 메일에 통합 (메일 중복 발송 부담 감소)
 *     · 시작 시점 메일은 불필요 (이미 5분 전부터 체크인 가능)
 *   ±30초 윈도우 정책 유지: cron 1분 주기, 시작 시각이 ±30초 구간에 들어오면 발송
 *   노쇼 cutoff(start+10분) 변동 없음 — auto-cancel-bookings cron이 처리
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 배포 규칙
 * ═══════════════════════════════════════════════════════════════════════════
 *   · 이 파일 자체는 cron에서 호출되므로 --no-verify-jwt 가능
 *   · send-notification HTTP 호출 시 Bearer: ANON_KEY 사용 (SERVICE_KEY X — 401 발생함)
 *
 * Cron: '* * * * *' (매 분)
 * 배포: supabase functions deploy checkin-reminder --no-verify-jwt
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ═══════════════════════════════════════════════════════════════════════════
// 환경변수
// ═══════════════════════════════════════════════════════════════════════════

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
// ← [CRITICAL] send-notification 호출 시 SERVICE_KEY 아닌 ANON_KEY 사용해야 401 안 남
const ANON_KEY     = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

// ═══════════════════════════════════════════════════════════════════════════
// Supabase client (rooms 조회용)
// ═══════════════════════════════════════════════════════════════════════════

const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

// ═══════════════════════════════════════════════════════════════════════════
// 체크인 알림 시점 상수 (← [2026-12-09] 숫자 직접 기입 → 상수화)
// ═══════════════════════════════════════════════════════════════════════════
//   CHECKIN_EARLY_MIN 은 프론트 src/utils/time.ts 의 같은 이름 상수와 반드시 같은 값.
//   (체크인 버튼이 열리는 시점 = 체크인 요청 메일 발송 시점)
const CHECKIN_EARLY_MIN = 10        // ← [2026-12-09] 5 → 10. 시작 전 체크인 활성 분 = ① 발송 시점
const WARNING_AFTER_MIN = 5         // ③ 시작 후 경고 시점 (노쇼 cutoff 10분의 5분 전) — 무변경
const WINDOW_HALF_MS    = 30_000    // ±30초 (cron 1분 주기와 짝) — 무변경

// ═══════════════════════════════════════════════════════════════════════════
// 회의실 이름 캐시 (cron 실행당 한 번만 rooms 조회)
// ═══════════════════════════════════════════════════════════════════════════

let roomNameCache: Map<string, string> | null = null

async function getRoomNameMap(): Promise<Map<string, string>> {
  if (roomNameCache) return roomNameCache
  try {
    const { data } = await supabase
      .from('rooms')
      .select('room_id, room_name, room_name_ko')
    const map = new Map<string, string>()
    for (const r of (data ?? [])) {
      map.set(r.room_id, r.room_name ?? r.room_name_ko ?? String(r.room_id))
    }
    roomNameCache = map
    return map
  } catch (e) {
    console.warn('[checkin-reminder] rooms 조회 실패:', e)
    return new Map()
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// send-notification HTTP 호출 헬퍼
// ═══════════════════════════════════════════════════════════════════════════

async function triggerNotification(type: string, booking: any): Promise<void> {
  if (!SUPABASE_URL) return

  const roomMap  = await getRoomNameMap()
  const roomName = roomMap.get(booking.room_id) ?? String(booking.room_id)
  const enrichedBooking = { ...booking, room_name: roomName }

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/send-notification`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ANON_KEY}`,   // ← [CRITICAL] ANON_KEY 사용
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({ type, booking: enrichedBooking }),
    })
    if (!res.ok) {
      console.warn(`[checkin-reminder] send-notification 실패 (${type}, booking=${booking.id}):`, res.status, await res.text())
    }
  } catch (e: any) {
    console.warn(`[checkin-reminder] send-notification 호출 예외 (${type}, booking=${booking.id}):`, e?.message ?? String(e))
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// 메인 핸들러
// ═══════════════════════════════════════════════════════════════════════════

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin':  '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const now = new Date()
    let triggered = 0

    // 공통 필터: 취소되지 않고, 조기종료 안 됐고, 아직 체크인 안 된 예약
    const commonQuery = () => supabase
      .from('bookings')
      .select('*, booking_attendees(email, name)')
      .eq('auto_cancelled', false)
      .eq('early_ended',    false)
      .eq('checked_in',     false)
      .neq('status',        'cancelled')
      .neq('status',        'pending')

    // ─── ① 예약 시작 10분 전 — 체크인 요청 알림 ───────────────────────
    //     대상: start_at이 (지금 + CHECKIN_EARLY_MIN분) ± 30초 구간
    //     ← [2026-12-09] 5분 전 → 10분 전 (체크인 활성 시점 변경과 짝). 타입 키 checkin_before_5 는 유지.
    //     ← [2026-05-12] 체크인 활성 시작 시점에 메일/인앱 발송.
    const beforeAt = new Date(now.getTime() + CHECKIN_EARLY_MIN * 60 * 1000)   // ← [2026-12-09] before5(5분) → beforeAt(상수 10분)
    const { data: upcoming } = await commonQuery()
      .gte('start_at', new Date(beforeAt.getTime() - WINDOW_HALF_MS).toISOString())   // ← [2026-12-09] 상수화 (값 ±30초 불변)
      .lte('start_at', new Date(beforeAt.getTime() + WINDOW_HALF_MS).toISOString())   // ← [2026-12-09] 상수화 (값 ±30초 불변)

    for (const b of upcoming ?? []) {
      await triggerNotification('checkin_before_5', b)
      triggered++
    }

    // ─── ② 예약 시작 정각 — 체크인 여부로 갈라 발송 ────────────────────  ← [2026-12-09] 신규 (고지 확정)
    //     대상: start_at이 지금 ± 30초 구간의 살아있는 확정 예약 (취소·노쇼·조기종료·승인대기 제외)
    //       · checked_in=false → checkin_at_start (한 번 더 체크인 요청)
    //       · checked_in=true  → meeting_started  (회의 시작 알림)
    //     조회는 한 번 — 체크인 여부로 두 번 조회하면 그 사이 체크인한 건이 양쪽에 잡혀 2통 발송된다.
    //     status 는 'confirmed' 로 한정 (①·③ 공통 필터의 "취소·대기 제외"와 같은 대상 — 살아있는 confirmed 만 남는다)
    const { data: starting } = await supabase
      .from('bookings')
      .select('*, booking_attendees(email, name)')
      .eq('status',         'confirmed')
      .eq('auto_cancelled', false)
      .eq('early_ended',    false)
      .gte('start_at', new Date(now.getTime() - WINDOW_HALF_MS).toISOString())
      .lte('start_at', new Date(now.getTime() + WINDOW_HALF_MS).toISOString())

    let startUnchecked = 0
    let startChecked   = 0
    for (const b of starting ?? []) {
      if (b.checked_in) {
        await triggerNotification('meeting_started', b)
        startChecked++
      } else {
        await triggerNotification('checkin_at_start', b)
        startUnchecked++
      }
      triggered++
    }

    // ─── ③ 예약 시작 후 5분 — 자동취소 5분 전 경고 ────────────────────
    //     대상: start_at이 (지금 - 5분) ± 30초 구간 + 회의가 아직 안 끝난 것
    //     유지 사유: 정책 이미지 "노쇼(자동취소) 경고" 시점과 1:1 매칭
    const afterAt = new Date(now.getTime() - WARNING_AFTER_MIN * 60 * 1000)   // ← [2026-12-09] 상수화 (값 5분 불변)
    const { data: started } = await commonQuery()
      .gte('start_at', new Date(afterAt.getTime() - WINDOW_HALF_MS).toISOString())   // ← [2026-12-09] 상수화 (값 불변)
      .lte('start_at', new Date(afterAt.getTime() + WINDOW_HALF_MS).toISOString())   // ← [2026-12-09] 상수화 (값 불변)
      .gt('end_at', now.toISOString())

    for (const b of started ?? []) {
      await triggerNotification('checkin_warning_5', b)
      triggered++
    }

    console.log(`[checkin-reminder] 완료 — ${triggered}건 트리거됨 (before${CHECKIN_EARLY_MIN}: ${upcoming?.length ?? 0}, start 미체크인: ${startUnchecked}, start 체크인완료: ${startChecked}, warning5: ${started?.length ?? 0})`)   // ← [2026-12-09] 정각 2종 집계 추가

    return new Response(
      JSON.stringify({
        success:     true,
        triggered,
        breakdown:   {
          before_10:       upcoming?.length ?? 0,   // ← [2026-12-09] before_5 → before_10
          start_unchecked: startUnchecked,          // ← [2026-12-09] 신규
          start_checked:   startChecked,            // ← [2026-12-09] 신규
          warning_5:       started?.length ?? 0,
        },
        time: now.toISOString(),
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (err: any) {
    console.error('[checkin-reminder] 오류:', err)
    return new Response(
      JSON.stringify({ error: String(err?.message ?? err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
