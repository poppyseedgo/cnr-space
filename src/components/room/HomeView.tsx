// ─────────────────────────────────────────────────────────────────────────────
// [변경 이력]
// 2026-12-09 (체크인 활성 10분 전으로 확대): 미니카드 isSoon 조건을 time.ts isStartingSoon SSOT 로 교체
//   - 기존 `minsUntil > CHECKIN_EARLY_MIN && minsUntil <= 10` 은 끝값 10 이 숫자라 EARLY=10 이 되면 빈 구간
//   - 변경 후 "곧 시작"(soon) = 15~10분 전, 체크인 활성(checkin) = 10분 전 ~ 시작 후 10분 (isCheckinable 이 자동 반영)
//   - 라벨·색·버튼 동작은 무변경 (판정 구간만 이동)
// 2026-04-30 (Figma 417 재디자인): "예약하기" 버튼 + "오늘 예약 없음" 카드 정밀 반영
//   - "+ 예약하기" (Figma 417:7465):
//     · 가운데 정렬 → 좌측 상단 (items-start), padding 16, gap 2
//     · "+" 텍스트 24px → plus.svg 인라인 (24×24 white)
//     · "예약하기" 12/13px Medium → 16px Pretendard SemiBold
//     · drop-shadow 4px 4px 10px rgba(0,0,0,0.1) 추가
//   - "오늘 예약 없음" (Figma 417:7471):
//     · "오늘 예약 없음" 한 줄 → "오늘\n내 예약이\n없어요" 3줄
//     · 회색 텍스트 → white Pretendard Bold 16px line-height 1.25
//     · bg #F3F4F8 → #E3E6ED
//     · 가운데 정렬 → 좌측 상단 + justify-between (40px 하단 빈 영역)
//
// 2026-04-30 (사용자 요청 #3): 데스크탑 룸 카드 버튼 영역 padding 1rem → 0.75rem
//   - D.btnBottomPadding: 분기(데스크탑 1rem / touchLayout 0.75rem) → "0.75rem" 단일값
//   - 데스크탑 컨텐츠 영역은 그대로 1rem 유지 (변경 X)
//   - 결과: 모든 환경에서 버튼 영역 0.75rem 통일, 컨텐츠/버튼 의도적 비대칭
//
// 2026-04-30 (사용자 요청 #2): 태블릿+모바일 룸 카드 padding 1rem → 0.75rem
//   - D.cardPadding (touchLayout): p-4(1rem) → p-3(0.75rem)
//   - D.btnBottomPadding: "1rem" 단일값 → 데스크탑 "1rem" / touchLayout "0.75rem" 분기
//   - 데스크탑은 변경 없음 (큰 화면 시각 여유 유지)
//   - 태블릿/모바일은 작은 화면에서 정보 밀도 확보
//
// 2026-04-30 (사용자 요청 #1): 룸 카드 컨텐츠/버튼 영역 padding 1rem 통일
//   - 데스크탑 버튼 영역: D.btnBottomPadding 0.5rem → 1rem
//   - 모바일 컨텐츠 영역: D.cardPadding p-2(0.5rem) → p-4(1rem)
//   - 모바일 버튼 영역: D.btnBottomPadding 0.5rem → 1rem (위와 동일 - 환경 무관 단일값)
//   - 결과: 모든 환경(데스크탑/태블릿/모바일)에서 컨텐츠/버튼 영역 모두 1rem 통일
//   - ※ #2에서 touchLayout 0.75rem로 재조정됨
//
// 2026-04-29 (Figma UI갱신): "오늘 내 예약" 소형 카드 디자인 전면 개편
//   - Figma 노드 377:314 (기본) / 306:5704 (참석자) 기준 정확히 반영
//   - 구조 재편: 뱃지→제목→상태칩 순 → 제목행→상태칩행→방+시간행→버튼 순
//   - 참석자 뱃지: 제목 위 별도행 → 제목 행 앞에 인라인 (border:1px solid #111)
//   - 반복 뱃지: 제목 위 별도행 → 상태칩 행으로 이동
//   - border-radius: rounded-3xl(24px) → rounded-2xl(16px)
//   - 카드 높이: 140/160 → 160/180 (버튼 h-40px 수용)
//   - 상태칩 size: sm → xs (10px / 1px 4px / radius 4px)
//   - 방 이름: 10px text-slate-400 → 11px #262930 font-500
//   - 시간: 10px text-slate-400 → 11px #6a7282 font-500
//   - 버튼: height 40px / borderRadius 14px / 12px font-500
//   - 대기/완료 버튼 bg/color: #F1F5F9/#94A3B8 → #e7ecf6/#8e97ab (Figma 정확히)
//
// 2026-04-24 (P2): "오늘 내 예약" 판정을 MyPage 방식(UUID + email)으로 통일
//   - 배경: 팀즈에서 이름 변경한 사용자의 '오늘 내 예약' 카드 미표시 버그
//   - 원인: L137 `b.user === currentUser` — 이름 snapshot 비교
//           Admin 'Azure AD 동기화' 후 profiles.name 변경 → bookings.user_name(snapshot)과 불일치
//   - 해결: isMyBooking(b, currentUserId, currentUserEmail) — UUID + email 조합
//           · 예약자: b.user_id === currentUserId (이름 변경 불변)
//           · 참석자: attendees.email === currentUserEmail (기존 로직 유지)
//   - 변경: L137 조건식 한 줄 교체 + currentUserId prop 추가 (import + 시그니처)
//   - 짝 배포: App.tsx HomeView 호출에 currentUserId={authUser?.user_id ?? ''} 추가
//   - 리스크: 낮음 — 기존에 이미 email 비교 존재, 예약자 비교 기준만 이름→UUID
//   - 기존 P1-hotfix(DetailModal)와 동일 패턴의 P2~P8 순차 배포 중
//
// 2026-04-17: 그리드 밀도 토글(comfortable 3열 / compact 5열) 추가
//   - localStorage 'cnr-grid-density'에 선호도 저장
//   - 데스크탑(1024px+)에서만 토글 노출, 모바일/태블릿은 기존 1/2열 유지
//   - compact 모드: 썸네일 120px, 회의실명 16px, '오늘 남은 예약' 박스 숨김
//   - 반응형 규칙: 1024~1279px=4열, 1280px+=5열 (너무 좁게 찌그러지지 않도록)
//
// 2026-04-17 (2차): 반응형 breakpoint 재조정
//   - 모바일(<640px): 1열 → 2열로 변경 + density와 무관하게 강제 compact 스타일 적용
//     → 카드 폭 170~200px에서 comfortable 스타일(썸네일 160px, 회의실명 21px)은
//       찌그러지므로 모바일은 항상 compact 스타일로 렌더링 (localStorage 선택값은 유지)
//   - 5열 전환 경계점: 1280px → 1400px로 상향 (min-[1400px]: arbitrary variant)
//     → 1024~1399px 구간은 compact=4열로 유지, 큰 데스크탑에서만 5열
//   - "오늘 내 예약" 가로 스크롤 스트립: 모바일 42vw → 45vw (회의실 카드와 정렬)
//
// 2026-04-17 (3차): "오늘 내 예약" 카드를 정사각형으로 변경
//   - 기존: width 45vw(모바일) / 160px(데스크탑), minHeight 120/140 — 세로로 길어 보임
//   - 변경: 모바일 140×140, 데스크탑 160×160 고정 정사각형
//   - minWidth 제거(width가 고정값이라 불필요), minHeight → height로 변경
//   - 제목 line-clamp-2 → line-clamp-1 (정사각형 높이에 맞춰 1줄만)
//
// 2026-04-17 (4차): 1024px 미만 (터치 환경) 룸카드 단순화
//   - touchLayout 개념 도입: isMobile || isTablet (< 1024px)
//   - 썸네일 높이: 모바일만 80px로 축소, 태블릿/데스크탑 compact는 기존 120px 유지
//   - 회의실명 폰트: 1024 미만에서 14px (기존 모바일 compact 16px → 14px)
//   - 버튼 단순화 (1024 미만):
//     · AVAILABLE: '바로 예약' 하나만 표시 (자세히 보기 제거)
//     · SOON / BUSY: 버튼 영역 자체 숨김 (카드 탭으로 상세 모달 진입)
//   - 1024 이상 데스크탑은 기존 동작 완전 동일 (comfortable 3열 / compact 4-5열)
//
// 2026-04-17 (5차): 터치 환경 간격/폰트 미세 조정
//   - 회의실명 14px → 16px (가독성 개선)
//   - 카드 내부 padding: p-4 (16px) → p-2 (8px) (여백 축소로 정보 밀도 증가)
//   - 버튼 영역 padding: '4px 16px 16px' → '8px' (상하좌우 균일)
//   - 룸카드 그리드 gap: gap-4 (16px) → gap-2 (8px), 1024 이상은 lg:gap-4 유지
//   - 모두 1024 미만 (touchLayout)에만 적용, 데스크탑은 변경 없음
//
// 2026-04-17 (6차): "오늘 내 예약" 카드 디자인 미세 조정
//   - 카드 width: 140→150(모바일) / 160→170(데스크탑) — 가로만 10px 확장
//   - 카드 height: 140/160 유지 — 정사각형에서 가로 약간 긴 직사각형으로 변경
//   - border-radius: rounded-2xl(16px) → rounded-3xl(24px) — 더 부드러운 모서리
//   - "+ 예약하기" 버튼만 font-weight 600 → 500 (예약카드/뱃지/제목은 600 유지)
//
// 2026-04-17 (7차): 룸카드 버튼 영역 공통 컴포넌트 추출
//   - 새 파일: RoomCardButtonArea.tsx 생성
//   - 기존 문제: '자세히 보기' 버튼이 AVAILABLE/SOON/BUSY 분기에서 3번 반복 렌더링,
//     버튼 영역 padding도 D.btnBottomPadding 문자열로 인라인에 분산
//   - 추출 후: RoomCard 내부 ~40줄 블록 → 1줄 컴포넌트 호출로 축소
//   - D.btnBottomPadding 터치 환경 값: "8px" → "0.5rem" (CSS 단위 일관성)
//
// 2026-04-17 (8차): 버튼 padding 통일 + 태블릿 3열 + 그리드 gap 계단식
//   - D.btnPadding: compact 10px / comfortable 13px → 전체 "14px" 통일
//   - 그리드 breakpoint에 md:grid-cols-3 (768px+) 추가
//     → 큰 태블릿(768~1023px)에서 2열 → 3열 (이전 태블릿 카드 486px 너무 큼)
//     → 작은 태블릿(640~767px)은 2열 유지 (3열 시 192px 이하로 좁아짐)
//   - gap 계단식: 모바일 gap-2(8) / 태블릿 md:gap-3(12) / 데스크탑 lg:gap-4(16)
//   - RoomCardButtonArea.tsx 스타일 객체 BASE + override 패턴으로 정리 (46→15줄)
//
// 2026-04-18 (9차): 데스크탑 룸카드 padding 미세 조정 + 5열 경계 재조정
//   - 컨텐츠 영역 cardPadding (comfortable): "p-5 gap-3" (20px) → "p-4 gap-3" (16px)
//     · compact/touch는 기존값 유지 (16/8px)
//   - 버튼 영역 btnBottomPadding: 전체 뷰포트 "0.5rem" (8px 상하좌우) 통일
//     · 이전 비대칭 패딩("4px 20px 20px", "4px 16px 16px")을 대칭으로 단순화
//     · 데스크탑에서도 버튼이 카드 하단 · 좌우 테두리와 동일한 여백 유지
//   - 5열 전환 경계: 1400px → 1280px (Tailwind 표준 xl: breakpoint)
//     · arbitrary variant(min-[1400px]:) 제거, xl:grid-cols-5로 단순화
//     · 1280~1399px 구간에서도 compact 선택 시 5열 표시
//
// 2026-04-18 (10차): 뱃지·칩 정리 — 반복/참석자 인라인 뱃지를 MetaBadge 공통화
//   - 기존: '오늘 내 예약' 카드에 인라인 span으로 반복(인디고)·참석자(연초록) 뱃지 직접 스타일
//   - 변경: <MetaBadge type="recurring" size="xs" /> / <MetaBadge type="guest" size="xs" /> 사용
//   - 효과: BookingListTable의 반복 뱃지(민트)와 색상 통일, tokens.css 단일 소스
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect, useCallback, useRef, useMemo, useLayoutEffect } from 'react'  // ← [2026-05-07 v2] useLayoutEffect 추가 (pill 깜빡임 방지)
import { Layers, Search, UsersRound, X, LayoutGrid, Grid3x3 } from 'lucide-react' // ← [그리드 토글 아이콘 추가]
import { useBreakpoint, useVisualViewport } from '../../hooks/useBreakpoint'
import { todayStr, nowMinutes, tsDate, tsTime, tsMin, fmtTime, fmtTS, fmtRange,
  fmtTSRange, fmtRangeFull, fmtTimeFull, fmtTSRangeFull, fmtTSFull, timeToMin, dateToObj, objToStr, addDays, getWeekStart, nowStr,
  fmt2, makeTZ, getRoomStatus, hasTimeConflict, isRoomAvailable, getAvailableRooms,
  DAY_NAMES, MONTH_NAMES, HOURS, CHECKIN_WINDOW_MIN, CHECKIN_EARLY_MIN, isCheckinable, isCheckedInWaiting, isStartingSoon } from '../../utils/time'  // ← [2026-12-09] isStartingSoon 추가 ('곧 시작' 구간 SSOT) / [2026-05-28] isCheckedInWaiting 추가 — 시작 전 체크인 완료 미니카드 분기용
import { FLOORS, getFloor } from '../../data/floors'
import type { Booking, Room, AppUser, ModalState, Toast, AppView, CalViewType, BookingForm } from '../../types'
import { RoomStatusBadge } from '../common/RoomStatusBadge'
import { BookingStatusBadge } from '../common/BookingStatusBadge'
import type { BadgeType } from '../common/BookingStatusBadge'  // ← [Figma UI갱신 2026-04-29] MINI_BADGE_ONLY 상수 타입용
import { MetaBadge } from '../common/MetaBadge'  // ← [10차] 반복·참석자 뱃지 공통화
import { RoomCardButtonArea } from './RoomCardButtonArea' // ← [6차] 공통 컴포넌트 추출
import { isMyBooking, isAttendee } from '../../utils/bookingOwnership' // ← [2026-04-24 P2/P6-C] isMyBooking(필터) + isAttendee(참석자 뱃지)

// ← [Figma UI갱신 2026-04-29] 소형 카드 뱃지 정책 상수
//   · '내 예약'(mine) 숨김: 오늘 내 예약 섹션은 모두 "내 것"이므로 중복 정보
//   · maxChips=1 조합: 우선순위 1위 칩만 표시 (2개 이상 숨김)
const MINI_BADGE_ONLY: BadgeType[] = [
  'rejected', 'expired-pending', 'admin-cancel', 'noshow', 'user-cancel',
  'pending', 'approved', 'active', 'checkin-wait', 'checkin-done',
  'past', 'early-end', 'countdown',
]

export function HomeView({bookings, rooms:roomsData=[], tick, searchQ, setSearchQ, filterFloor, setFilterFloor, onBook, onDetail, onBookingDetail, onCheckIn, onEarlyEnd, onCancel, currentUser, currentUserId='', currentUserEmail='', dark}) {  // ← [2026-04-24 P2] currentUserId 추가 — MyPage 방식 예약자 판정용
  const { isMobile, isTablet } = useBreakpoint();
  const today = todayStr();
  const now   = nowMinutes();
  const nowDisplay = nowStr();
  const [filterStatus,  setFilterStatus]  = useState("ALL");   // ALL | AVAILABLE | BUSY
  const [bookingSort,   setBookingSort]   = useState<'recent' | 'time'>('recent');  // 최근 생성순 | 시간 가까운 순

  // ← [그리드 밀도 상태 추가] comfortable(3열) | compact(4~5열) - localStorage 연동
  const [gridDensity, setGridDensity] = useState<'comfortable' | 'compact'>(() => {
    if (typeof window === 'undefined') return 'comfortable';
    const saved = window.localStorage.getItem('cnr-grid-density');
    return (saved === 'compact' || saved === 'comfortable') ? saved : 'comfortable';
  });

  // ← [gridDensity 변경 시 localStorage 저장]
  useEffect(() => {
    try { window.localStorage.setItem('cnr-grid-density', gridDensity); } catch {}
  }, [gridDensity]);

  // ── [2026-05-07] grid density toggle sliding pill ─────────────────────────
  const gridBtnRefs      = useRef<(HTMLButtonElement | null)[]>([])    // ← [2026-05-07] 버튼 ref
  const gridContainerRef = useRef<HTMLDivElement | null>(null)          // ← [2026-05-07] 컨테이너 ref
  const [gridPill, setGridPill]   = useState({ left: 0, width: 0 })    // ← [2026-05-07] pill 위치/크기
  const [gridReady, setGridReady] = useState(false)                     // ← [2026-05-07] 첫 측정 완료 여부
  const measureGridPill = useCallback(() => {
    const i = gridDensity === 'comfortable' ? 0 : 1
    const btn = gridBtnRefs.current[i]
    if (!btn) return
    setGridPill({ left: btn.offsetLeft, width: btn.offsetWidth })       // ← [2026-05-07] offsetLeft 기준
    setGridReady(true)
  }, [gridDensity])
  useLayoutEffect(() => { measureGridPill() }, [measureGridPill])  // ← [2026-05-07 v2] useEffect→useLayoutEffect: 깜빡임 제거
  useEffect(() => {
    const el = gridContainerRef.current
    if (!el) return
    const ro = new ResizeObserver(measureGridPill)                      // ← [2026-05-07] 반응형 재측정
    ro.observe(el)
    return () => ro.disconnect()
  }, [measureGridPill])

  const activeRooms = roomsData.filter(r => r.is_active);

  // 검색 + 층 필터
  const filtered = activeRooms.filter(r => {
    const floor = getFloor(r.floor_id);
    const matchSearch = !searchQ || r.room_name.includes(searchQ) || r.room_name_ko?.includes(searchQ) || floor?.floor_name?.includes(searchQ);
    const matchFloor  = filterFloor==="ALL" || r.floor_id === parseInt(filterFloor);
    return matchSearch && matchFloor;
  });

  // 상태별 그룹 (검색+층 필터 적용 후)
  const withStatusAll = filtered.map(r => ({ room: r, status: getRoomStatus(r.room_id, bookings, today) }));
  const availCount = withStatusAll.filter(x => x.status.type==="AVAILABLE").length;
  const busyCount  = withStatusAll.filter(x => x.status.type==="BUSY" || x.status.type==="SOON").length;

  // 상태 필터 적용
  const withStatus = filterStatus==="ALL" ? withStatusAll
    : filterStatus==="AVAILABLE" ? withStatusAll.filter(x => x.status.type==="AVAILABLE")
    : withStatusAll.filter(x => x.status.type==="BUSY" || x.status.type==="SOON");

  const available  = withStatus.filter(x => x.status.type==="AVAILABLE");
  const soon       = withStatus.filter(x => x.status.type==="SOON");
  const busy       = withStatus.filter(x => x.status.type==="BUSY");

  // 오늘 내 예약 — 직접 취소만 제외, 노쇼 자동취소는 유지 (예약자 + 참석자 모두 포함)
  // ← [2026-04-24 P2] isMyBooking(UUID + email)로 통일 — 이름 snapshot 비교 제거
  //   기존: (b.user === currentUser || (currentUserEmail && attendees.some(a=>a.email===currentUserEmail)))
  //   변경: isMyBooking(b, currentUserId, currentUserEmail) — MyPage allMyBookings와 동일 기준
  const myBookingsBase = bookings.filter(b =>
    tsDate(b.start_at) === today &&
    b.cancelledBy !== 'user' &&
    isMyBooking(b, currentUserId, currentUserEmail)
  )

  const myBookings = [...myBookingsBase].sort((a, b) => {
    if (bookingSort === 'recent') {
      // 최근 생성순 (createdAt 내림차순 — 가장 최근에 만든 게 앞)
      return b.createdAt - a.createdAt
    } else {
      // 현재 시각과 가까운 순
      const aStart = tsMin(a.start_at), aEnd = tsMin(a.end_at)
      const bStart = tsMin(b.start_at), bEnd = tsMin(b.end_at)
      const aActive   = aStart <= now && now < aEnd
      const bActive   = bStart <= now && now < bEnd
      const aUpcoming = aStart > now
      const bUpcoming = bStart > now
      if (aActive   && !bActive)    return -1
      if (!aActive  && bActive)     return  1
      if (aUpcoming && bUpcoming)   return aStart - bStart
      if (!aUpcoming && !bUpcoming) return bEnd - aEnd
      if (aUpcoming && !bUpcoming)  return -1
      return 1
    }
  })

  return (
    <div>
      {/* ── 오늘 내 예약 (가로 스크롤 스트립) ── */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">오늘 내 예약</span>
            <span className="text-xs text-slate-400 font-medium">{myBookings.length}건</span>
          </div>
          {/* 정렬 토글 */}
          {myBookings.length > 1 && (
            <div className="flex items-center rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700" style={{fontSize:11}}>
              <button
                onClick={()=>setBookingSort('recent')}
                className="px-2.5 py-1 font-semibold transition-colors"
                style={{
                  background: bookingSort==='recent' ? '#111' : 'transparent',
                  color: bookingSort==='recent' ? '#fff' : '#94A3B8',
                }}>
                최근 생성순
              </button>
              <button
                onClick={()=>setBookingSort('time')}
                className="px-2.5 py-1 font-semibold transition-colors"
                style={{
                  background: bookingSort==='time' ? '#111' : 'transparent',
                  color: bookingSort==='time' ? '#fff' : '#94A3B8',
                }}>
                시간순
              </button>
            </div>
          )}
        </div>
        <div className="flex gap-3 pb-2"
          style={{overflowX:"auto",scrollbarWidth:"none",WebkitOverflowScrolling:"touch",
            paddingLeft:0, paddingRight:4}}>

          {/* + 예약하기 첫 카드 — [2026-04-30 Figma 417:7465 정밀 반영]
              · 좌측 상단 정렬 (items-start), padding 16, gap 2
              · plus.svg 인라인 적용 (mask 단순화 - path만 사용)
              · "예약하기" Pretendard SemiBold 16px white
              · drop-shadow 4px 4px 10px rgba(0,0,0,0.1) */}
          <button onClick={()=>{/* onBook 없이 새 예약 모달 */document.dispatchEvent(new CustomEvent("openNewBooking"))}}
            className="btn flex-none flex flex-col items-start text-white"
            style={{
              width: isMobile ? 150 : 170,
              height: 160,
              background: "#111111",
              borderRadius: 24,
              padding: 16,
              gap: 2,
              boxShadow: "4px 4px 10px rgba(0,0,0,0.1)",
              flexShrink: 0,
            }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M11.5 20V12.5H4V11.5H11.5V4H12.5V11.5H20V12.5H12.5V20H11.5Z" fill="white"/>
            </svg>
            <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.5 }}>예약하기</span>
          </button>

          {myBookings.length === 0 ? (
            // [2026-04-30 Figma 417:7471 정밀 반영]
            // · 좌측 상단 정렬, padding 12, justify-between + 40px 빈 영역
            // · [2026-04-30 사용자 요청] bg #E3E6ED → #FFF, color #fff → #E5E6EB (연한 회색)
            // · 3줄 텍스트: "오늘 / 내 예약이 / 없어요"
            <div className="flex-none flex flex-col items-start justify-between"
              style={{
                width: isMobile ? 150 : 170,
                height: 160,
                background: "#FFF",
                borderRadius: 24,
                padding: 12,
                flexShrink: 0,
              }}>
              <div style={{
                fontSize: 16,
                fontWeight: 500,        // ← [2026-04-30] 700 → 500 (Pretendard Bold → Medium)
                lineHeight: 1.25,
                color: "#C7CED1",       // rgb(199, 206, 209)
                flex: "1 0 0",          // 텍스트가 위 공간 모두 차지
              }}>
                오늘<br/>내 예약이<br/>없어요
              </div>
              <div style={{ height: 40, width: "100%", flexShrink: 0 }} aria-hidden />
            </div>
          ) : myBookings.map(b => {
            const r = roomsData.find(r=>r.room_id===b.room_id);
            const isActive   = tsDate(b.start_at)===today && tsMin(b.start_at)<=now && now<tsMin(b.end_at) && !b.autoCancelled;
            const isPast     = tsMin(b.end_at) < now;
            const minsUntil  = tsMin(b.start_at) - now;   // 시작까지 남은 분
            // ← [2026-05-12] isSoon 범위 변경: 체크인 활성 직전 구간만 "곧 시작" 표시
            //   체크인 활성 시점 이후는 isCheckinable로 진입 → 활성 체크인 버튼이 자리 대체
            const isSoon     = isStartingSoon(minsUntil);  // ← [2026-12-09] 숫자 10 직접 비교 → SSOT (15~10분 전). 기존: minsUntil > CHECKIN_EARLY_MIN && minsUntil <= 10
            // ← [2026-05-12] cardState 분기 변경
            //   · "checkin" 활성 조건: isActive → isCheckinable(b) (5분 전부터 활성)
            //   · "soon" 의미: 10~5분 전 (5분 전부터는 checkin이 자리 대체)
            //   · "soon"/"waiting" 라벨: "체크인 대기" → "곧 시작" (전체 라벨 통일)
            // ← [2026-05-28] checkedInWaiting 분기 신규 추가 — 시작 전 체크인 완료 케이스
            //   배경: 5분 전 체크인 시 checkedIn=true && isActive=false 상태로
            //         기존 분기에서 "done"(종료)으로 잘못 폴백되어 미니카드에 "종료" 표시되는 버그
            //   해결: isCheckedInWaiting SSOT 헬퍼로 새 분기 추가, "{N}분 뒤 사용" 카운트다운 라벨
            //   상단 뱃지: BookingStatusBadge가 "체크인 완료" 칩 자동 표시 (별도 작업)
            const cardState: string = b.status === 'rejected'                                  ? "rejected"
              : b.cancelledBy === 'admin'                                                      ? "adminCancel"
              : b.autoCancelled && b.cancelledBy === 'system' && b.status === 'cancelled'      ? "pendingExpired"
              : b.autoCancelled && b.cancelledBy === 'system' && b.status === 'confirmed'      ? "noshow"
              : b.autoCancelled                                                                ? "cancelled"
              : b.earlyEnded                      ? "earlyEnded"
              : b.checkedIn && isActive           ? "using"
              : isCheckedInWaiting(b)             ? "checkedInWaiting"   // ← [2026-05-28] 시작 전 체크인 완료 (시작 전 + checkedIn) — "{N}분 뒤 사용"
              : b.checkedIn                       ? "done"
              : isCheckinable(b)                  ? "checkin"   // ← [2026-05-12] 5분 전부터 활성
              : isActive                          ? "checkin"   // 진행중인데 isCheckinable=false (e.g. cancelled_by 가드) → 일반 checkin 폴백
              : isPast                            ? "done"
              : b.status === 'pending'            ? "pending"
              : isSoon                            ? "soon"      // ← [2026-05-12] 10~5분 전
              : "waiting";

            const S = {
              // ← [2026-05-12 Figma 556:6212~6225 사용자 요청] 라벨/색상 변경
              //   · checkin 라벨: "체크인" → "체크인 하세요" (Figma 556:6225)
              //   · earlyEnded 색상: #DBEAFE/#2563EB(파랑) → #EDE9FE/#7C3AED(보라)
              //     → chip-earlyend(보라)와 통일, Figma 556:6231/6237 "반납됨" 카드와 일치
              waiting:    {label:"곧 시작",       btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true,  action:null,                showBtn:true},
              soon:       {label:"곧 시작",       btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true,  action:null,                showBtn:true},
              pending:    {label:"승인 대기",    btnBg:"#E6FFB0", btnColor:"#111",    disabled:true,  action:null,                showBtn:true},
              checkin:    {label:"체크인 하세요", btnBg:"#16A34A", btnColor:"#fff",    disabled:false, action:()=>onCheckIn(b.id), showBtn:true},  // ← [2026-05-12] 라벨 변경
              using:      {label:"조기반납",     btnBg:"#111111", btnColor:"#fff",    disabled:false, action:()=>onEarlyEnd(b.id),showBtn:true},
              // ← [2026-05-28] 시작 전 체크인 완료 — "{N}분 뒤 사용" 카운트다운 (비활성 회색)
              //   · 라벨: minsUntil이 양수면 "{N}분 뒤 사용", 0 이하면 "곧 시작" 폴백 (경계 케이스)
              //   · 색상: waiting/soon과 동일한 회색 톤 (#e7ecf6 / #8e97ab) — 비활성 일관성
              //   · disabled:true — 체크인 후엔 별도 액션 없음 (조기반납은 시작 후 isActive 시점에 활성화)
              //   · 상단 BookingStatusBadge가 "체크인 완료" 칩 자동 표시 (별도 작업)
              checkedInWaiting: {label: minsUntil > 0 ? `${minsUntil}분 뒤 사용` : "곧 시작", btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true, action:null, showBtn:true},
              noshow:        {label:null,           btnBg:"",        btnColor:"",        disabled:true,  action:null,                showBtn:false},
              pendingExpired:{label:null,           btnBg:"",        btnColor:"",        disabled:true,  action:null,                showBtn:false},
              done:       {label:"종료",         btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true,  action:null,                showBtn:true},
              earlyEnded: {label:"반납됨",       btnBg:"#EDE9FE", btnColor:"#7C3AED", disabled:true,  action:null,                showBtn:true},  // ← [2026-05-12] 칩과 색상 통일 (chip-earlyend)
              adminCancel:{label:"강제취소",      btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true,  action:null,                showBtn:false},
              rejected:   {label:"거절됨",       btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true,  action:null,                showBtn:false},
              cancelled:  {label:"취소됨",       btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true,  action:null,                showBtn:true},
            }[cardState] ?? {label:"곧 시작", btnBg:"#e7ecf6", btnColor:"#8e97ab", disabled:true, action:null, showBtn:true};

            const isCancellable = cardState==="waiting" || cardState==="soon" || cardState==="pending";

            return (
              /* ← [Figma UI갱신] 377:314 기준 — height 160px 고정 / width 모바일 분기 유지 */
              <div key={b.id} className="flex-none flex flex-col justify-between bg-white dark:bg-slate-800 rounded-3xl p-3"
                onClick={()=>onBookingDetail&&onBookingDetail(b)}
                style={{width:isMobile?150:170, height:160,  /* ← [Figma] 데스크탑 170 / 모바일 150 / height 160 */
                  flexShrink:0, overflow:"hidden",
                  opacity: (cardState==="cancelled"||cardState==="noshow"||cardState==="adminCancel"||cardState==="rejected"||cardState==="pendingExpired") ? 0.45 : 1,
                  border: cardState==="pending" ? "1.5px solid #FCD34D" : "none",
                  cursor:"pointer"}}>

                {/* ── Upper block (377:334): flex-col items-start shrink-0
                     title + badge + info 를 하나로 묶어 justify-between이
                     [upper | gap | button] 2-children 구조 유지 → 버튼 항상 맨 아래 */}
                <div style={{display:"flex", flexDirection:"column", alignItems:"flex-start", flexShrink:0}}>

                  {/* ① 타이틀 행 (377:315): height auto, padding 0 0 4px 0, w-146px */}
                  <div style={{
                    display:"flex", alignItems:"center",
                    height:"auto",          /* ← [변경] 24px → auto */
                    padding:"0 0 4px 0",    /* ← [변경] paddingBottom:6 → padding: 0 0 4px 0 */
                    width:146,
                    gap:6,
                    overflow:"hidden"
                  }}>
                    {/* ← [2026-05-04 핫픽스 v13] 인라인 "참석자" span 제거
                          배경: 제목 행 앞 인라인 → 사용자 요청 "사용완료 칩 앞으로 (상태 뱃지 행에 통합)"
                          해결: BookingStatusBadge가 상태 뱃지 행에서 mine 칩(=참석자) 표시 담당
                                · 본인이 참석자(isAttendeeOnly): MINI_BADGE_ATTENDEE only로 "참석자" 칩 표시
                                · 본인이 예약자(isOwner): mine 칩은 자명하므로 숨김 (기존 정책 유지) */}
                    {/* ← [Figma UI갱신] 반복 뱃지: 상태칩 행 → 타이틀 행으로 이동 */}
                    {b.recurGroupId && <MetaBadge type="recurring" size="xs" />}
                    {/* ← [2026-05-04 핫픽스 v8] 회의 제목 폰트 변경 (사용자 요청)
                         · fontSize 12 → 13
                         · fontWeight 700 → 600
                         · 색상/leading/ellipsis 유지 */}
                    <p style={{
                      flex:"1 0 0", minWidth:0,
                      fontSize:13, fontWeight:600, color:"#111",
                      overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
                      lineHeight:1.5, margin:0
                    }}>{b.title}</p>
                  </div>

                  {/* ② 상태 뱃지 행 (377:320): flex gap-4px items-start py-2px
                       · ← [2026-05-04 핫픽스 v13] 본인이 참석자일 때 "참석자" 칩 + 상태 칩 동시 표시
                         정책 분기 (isAttendeeOnly 판정 — 메인 행 처리 전에 계산):
                           · 본인이 예약자: mine 칩 제외 (기존 정책 — "내 예약"은 자명)
                           · 본인이 참석자: mine 칩 포함 ("참석자" 라벨, BookingStatusBadge에서 자동 분기)
                         maxChips: 참석자일 때 2 (참석자 + 상태) / 그 외 1 (상태만)
                         only 배열: 참석자일 때 'mine' 추가 / 그 외 기존 MINI_BADGE_ONLY */}
                  {(() => {
                    // ← [핫픽스 v13] 본인이 참석자(예약자가 아니면서 attendees에 포함)인지 판정
                    //   userMemories §1.3: 예약자 OR 참석자 상호 배타 → user_id 비교만으로 충분
                    //   email fallback도 함께 사용 (UUID OR email 이중 복원 룰)
                    const isMyAttendee = isAttendee(b, currentUserEmail)
                                       && b.user_id !== currentUserId
                                       && b.user_email !== currentUserEmail
                    const onlyArr: BadgeType[] = isMyAttendee ? [...MINI_BADGE_ONLY, 'mine'] : MINI_BADGE_ONLY
                    const maxN = isMyAttendee ? 2 : 1
                    return (
                      <div style={{
                        display:"flex", gap:4, alignItems:"flex-start",
                        paddingTop:2, paddingBottom:2  /* ← [Figma] py-2px */
                      }}>
                        <BookingStatusBadge
                          booking={b} room={r} isAdminRoom={!!r?.is_admin_only}
                          size="xs"              /* ← [Figma] StatusBadge-XS: 10px / px-4 py-1 / radius-4 */
                          maxChips={maxN}        /* ← [핫픽스 v13] 참석자일 때 2 (참석자+상태) */
                          only={onlyArr}         /* ← [핫픽스 v13] 참석자일 때만 'mine' 포함 */
                          currentUserId={currentUserId} currentUserEmail={currentUserEmail} />
                      </div>
                    )
                  })()}

                  {/* ③ 회의실 정보 (377:325): flex-col gap-6px items-start py-8px
                       12px Medium leading-none whitespace-nowrap */}
                  <div style={{
                    display:"flex", flexDirection:"column", gap:6, alignItems:"flex-start",
                    fontSize:12, fontWeight:500, lineHeight:1, whiteSpace:"nowrap",  /* ← [변경] 11px → 12px */
                    paddingTop:8, paddingBottom:8
                  }}>
                    <span style={{color:"#262930"}}>{r?.room_name ?? ''}</span>  {/* ← [Figma] #262930 */}
                    <span style={{color:"#6a7282"}}>{fmtTSRangeFull(b.start_at, b.end_at)}</span>  {/* ← [Figma] #6a7282 */}
                  </div>

                </div>{/* /Upper block */}

                {/* ④ 버튼 영역 (377:328): h-40px rounded-14px w-146px
                     justify-between의 2번째 자식 → 항상 카드 맨 아래 */}
                <div style={{display:"flex", gap:6}}>
                  {S.showBtn && (
                    <button className="btn flex-1"
                      onClick={e=>{e.stopPropagation(); S.action?.();}}
                      disabled={S.disabled}
                      style={{
                        height:40, borderRadius:14,       /* ← [Figma] h-40px / rounded-14px */
                        fontSize:12, fontWeight:500,       /* ← [Figma] 12px / Medium */
                        background:S.btnBg, color:S.btnColor,
                        cursor:S.disabled?"default":"pointer",
                        display:"flex", alignItems:"center", justifyContent:"center",
                        whiteSpace:"nowrap"
                      }}>
                      {S.label}
                    </button>
                  )}
                  {isCancellable && (
                    <button className="btn dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                      onClick={e=>{e.stopPropagation(); onCancel(b.id);}}
                      style={{
                        height:40, borderRadius:14,
                        fontSize:11, fontWeight:500,
                        background:"#F3F4F8", padding:"0 10px",
                        whiteSpace:"nowrap"
                      }}>취소</button>
                  )}
                </div>

              </div>
            );
          })}
        </div>
      </div>

      {/* ── 상태 필터 + 층 필터 + 검색 (한 줄) ── */}
      <div className="flex items-center gap-2 mb-5 overflow-x-auto" style={{scrollbarWidth:"none"}}>
        {/* 상태 필터 */}
        {[
          {id:"ALL",label:"전체",count:withStatusAll.length},
          {id:"AVAILABLE",label:"예약가능",count:availCount,badgeBg:"#D5F0FF",badgeColor:"#000"},
          {id:"BUSY",label:"사용중",count:busyCount,badgeBg:"#ffdaed",badgeColor:"#000"},
        ].map(s=>(
          <button key={s.id} className="btn flex-shrink-0 font-semibold rounded-full"
            onClick={()=>setFilterStatus(s.id)}
            style={{
              padding:"7px 14px", fontSize:13,
              background: filterStatus===s.id ? "#111111" : (dark?"#334155":"#fff"),
              color:      filterStatus===s.id ? "#fff"    : (dark?"#94A3B8":"#64748B"),
              border:"none",
              display:"flex",alignItems:"center",gap:5,
            }}>
            {s.label}
            <span style={{
              background: filterStatus===s.id ? "rgba(255,255,255,0.2)" : (s.badgeBg || (dark?"#475569":"#F1F5F9")),
              color: filterStatus===s.id ? "#fff" : (s.badgeColor || "#94A3B8"),
              fontSize:11, fontWeight:600, padding:"1px 7px", borderRadius:999,
            }}>{s.count}</span>
          </button>
        ))}

        {/* 구분선 */}
        <div style={{width:1,height:20,background:dark?"#475569":"#E2E8F0",flexShrink:0}}/>

        {/* 층 필터 */}
        {[{id:"ALL",label:"전체층"}, ...FLOORS.map(f=>({id:f.floor_id,label:f?.floor_name}))].map(f=>(
          <button key={f.id} className="btn flex-shrink-0 font-semibold rounded-full"
            onClick={()=>setFilterFloor(f.id==="ALL"?"ALL":f.id)}
            style={{
              padding:"7px 14px", fontSize:13,
              background: filterFloor===(f.id==="ALL"?"ALL":f.id) ? "#111111" : (dark?"#334155":"#fff"),
              color:      filterFloor===(f.id==="ALL"?"ALL":f.id) ? "#fff"    : (dark?"#94A3B8":"#64748B"),
              border: "none",
            }}>
            {f.label}
          </button>
        ))}

        {/* 검색 */}
        <div className="flex items-center gap-2 bg-white dark:bg-slate-800 rounded-full flex-1 min-w-[160px]"
          style={{padding:"7px 16px"}}>
          <Search size={14} strokeWidth={1.8} className="text-slate-300 dark:text-slate-500 flex-shrink-0"/>
          <input className="bg-transparent flex-1 text-sm text-slate-900 dark:text-white outline-none min-w-0"
            style={{fontSize:13}}
            placeholder="회의실 이름, 층수로 검색..."
            value={searchQ} onChange={e=>setSearchQ(e.target.value)}/>
          {searchQ && <button className="text-slate-300 flex-shrink-0 text-xs" onClick={()=>setSearchQ("")}><X size={10} strokeWidth={1.8}/></button>}
        </div>

        {/* ← [그리드 토글 버튼] 데스크탑(1024px+)에서만 표시. 모바일/태블릿은 1열/2열 고정이므로 숨김 */}
        <div
          ref={gridContainerRef}                                         // ← [2026-05-07] ResizeObserver 대상
          className="hidden lg:flex items-center flex-shrink-0"
          style={{
            position: 'relative',                                        // ← [2026-05-07] pill absolute 기준점
            background: dark?"#334155":"#fff",
            borderRadius: 9999,
            padding: 4,
            gap: 0,
            overflow: 'hidden',
          }}>
          {/* Sliding pill */}
          {gridReady && (
            <div style={{
              position: 'absolute', top: 4, bottom: 4,                  // ← [2026-05-07 v2] padding 4와 일치
              left: 0,                                                    // ← [2026-05-07 v3] translate3d 사용
              width: gridPill.width,
              transform: `translate3d(${gridPill.left}px, 0, 0)`,        // ← [2026-05-07 v3] GPU 가속
              background: '#111', borderRadius: 9999,
              transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1), width 0.22s cubic-bezier(0.4,0,0.2,1)',
              willChange: 'transform, width',                             // ← [2026-05-07 v3] composite layer 힌트
              zIndex: 0, pointerEvents: 'none',
            }} />
          )}
          <button
            ref={el => { gridBtnRefs.current[0] = el }}                // ← [2026-05-07] 버튼 ref 등록 (comfortable)
            className="btn flex items-center justify-center rounded-full"
            onClick={()=>setGridDensity('comfortable')}
            aria-label="3열 보기"
            title="3열 보기"
            style={{
              position: 'relative', zIndex: 1,                         // ← [2026-05-07] pill 위에 아이콘
              width:30, height:30,
              background: 'transparent',                                // ← [2026-05-07] pill이 배경 담당
              color: gridDensity==='comfortable' ? "#fff" : "#94A3B8",
              border:"none",
              transition: 'color 0.22s cubic-bezier(0.4,0,0.2,1)',
              WebkitTapHighlightColor: 'transparent',                    // ← [2026-05-07 v3] iOS 회색 박스 제거
              touchAction: 'manipulation',                                // ← [2026-05-07 v3] 300ms tap delay 제거
              userSelect: 'none',                                          // ← [2026-05-07 v3] 텍스트 선택 차단
            }}>
            <LayoutGrid size={15} strokeWidth={2}/>
          </button>
          <button
            ref={el => { gridBtnRefs.current[1] = el }}                // ← [2026-05-07] 버튼 ref 등록 (compact)
            className="btn flex items-center justify-center rounded-full"
            onClick={()=>setGridDensity('compact')}
            aria-label="조밀하게 보기"
            title="조밀하게 보기"
            style={{
              position: 'relative', zIndex: 1,                         // ← [2026-05-07] pill 위에 아이콘
              width:30, height:30,
              background: 'transparent',                                // ← [2026-05-07] pill이 배경 담당
              color: gridDensity==='compact' ? "#fff" : "#94A3B8",
              border:"none",
              transition: 'color 0.22s cubic-bezier(0.4,0,0.2,1)',
              WebkitTapHighlightColor: 'transparent',                    // ← [2026-05-07 v3] iOS 회색 박스 제거
              touchAction: 'manipulation',                                // ← [2026-05-07 v3] 300ms tap delay 제거
              userSelect: 'none',                                          // ← [2026-05-07 v3] 텍스트 선택 차단
            }}>
            <Grid3x3 size={15} strokeWidth={2}/>
          </button>
        </div>
      </div>

      {/* ── 회의실 그리드 ── */}
      {withStatus.length===0 ? (
        <div className="text-center py-20 text-slate-400">
          <div className="mb-4" style={{display:"flex",justifyContent:"center"}}><Search size={48} strokeWidth={1.8} color="#CBD5E1"/></div>
          <div className="text-lg font-semibold">검색 결과가 없습니다</div>
        </div>
      ) : (
        // ← [그리드 반응형 규칙 - 2026-04-18 9차 수정]
        //   모바일(~639px):         2열
        //   작은 태블릿(640~767px):  2열 (경계 구간, 너무 좁아 3열 부적합)
        //   큰 태블릿(768~1023px):   3열
        //   작은 데스크탑(1024~1279px): comfortable=3열 / compact=4열
        //   큰 데스크탑(1280px+):    comfortable=3열 / compact=5열 ⬅ [9차] 경계 1400 → 1280
        //   ※ xl:grid-cols-5 (Tailwind 표준 1280px breakpoint 사용, 이전 arbitrary variant 제거)
        // gap: 모바일 gap-2(8) / 태블릿 md:gap-3(12) / 데스크탑 lg:gap-4(16)
        <div className={
          gridDensity === 'compact'
            ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 md:gap-3 lg:gap-4"
            : "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-2 md:gap-3 lg:gap-4"
        }>
          {withStatus.map((item,i) => (
            // ← [density prop 전달 - 모바일은 강제 compact 적용]
            //   isMobile일 때 사용자의 localStorage 선택값과 무관하게 compact 스타일 사용
            //   이유: 모바일 2열은 카드 폭 170~200px이라 comfortable 스타일은 찌그러짐
            //   localStorage 값은 유지되므로 데스크탑 접속 시 원래 선택값 복원됨
            // ← [2026-04-17 4차] isMobile, isTouchLayout 추가 전달 (썸네일/폰트/버튼 분기용)
            <RoomCard key={item.room.room_id} room={item.room} status={item.status} animDelay={i*40}
              onBook={onBook} onDetail={onDetail} bookings={bookings} onCheckIn={onCheckIn} dark={dark}
              density={isMobile ? 'compact' : gridDensity}
              isMobile={isMobile} isTouchLayout={isMobile || isTablet}/>
          ))}
        </div>
      )}
    </div>
  );
}

export function Section({title, count, accent, children}) {
  return (
    <div className="mb-9">
      <div className="flex items-center gap-2.5 mb-4">
        <div style={{width:4,height:20,background:accent,borderRadius:2}} />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">{title}</h2>
        <span style={{background:accent+"18",color:accent,fontSize:12,fontWeight:600,padding:"2px 9px",borderRadius:20}}>{count}</span>
      </div>
      {children}
    </div>
  );
}

export function RoomGrid({items, onBook, onDetail, bookings, onCheckIn}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {items.map(({room:r, status},i) => (
        <RoomCard key={r.room_id} room={r} status={status} onBook={onBook} onDetail={onDetail} bookings={bookings} onCheckIn={onCheckIn} animDelay={i*40} />
      ))}
    </div>
  );
}

// ─── Room Card ─────────────────────────────────────────────────────────────────
// ← [density prop 추가] comfortable(기본) | compact(5그리드 시 좁은 카드)
// ← [2026-04-17 4차] isMobile, isTouchLayout prop 추가
//    - isMobile: 모바일 전용 썸네일 80px 적용
//    - isTouchLayout: 1024 미만에서 폰트/버튼 단순화
export function RoomCard({room:r, status, onBook, onDetail, bookings, onCheckIn, animDelay, dark=false, density='comfortable', isMobile=false, isTouchLayout=false}: {room:any,status:any,onBook?:any,onDetail?:any,bookings:any[],onCheckIn?:any,animDelay?:number,dark?:boolean,density?:'comfortable'|'compact',isMobile?:boolean,isTouchLayout?:boolean}) {
  const floor    = getFloor(r.floor_id);
  const isBusy   = status.type === "BUSY";
  const isSoon   = status.type === "SOON";
  const isAvail  = status.type === "AVAILABLE";

  // ← [density에 따른 스타일 값 한 곳에 모음 - 유지보수 용이]
  // ← [2026-04-17 4차] 썸네일은 isMobile만, 폰트는 isTouchLayout 기준으로 분기
  // ← [2026-04-17 5차] 1024 미만 padding/폰트 미세조정
  // ← [2026-04-30 사용자 요청 #1] 컨텐츠/버튼 영역 padding 0.5rem → 1rem
  // ← [2026-04-30 사용자 요청 #2] 태블릿+모바일(touchLayout)만 1rem → 0.75rem
  // ← [2026-04-30 사용자 요청 #3] 데스크탑 버튼 영역도 1rem → 0.75rem
  //    · 결과: btnBottomPadding 모든 환경 0.75rem 단일값 (분기 제거)
  //    · cardPadding은 그대로: 데스크탑 1rem / 태블릿+모바일 0.75rem 유지
  const isCompact = density === 'compact';
  const D = {
    thumbHeight: isMobile ? 80 : (isCompact ? 120 : 160),
    cardPadding: isTouchLayout ? "p-3 gap-2" : (isCompact ? "p-4 gap-2" : "p-4 gap-3"),   // ← [2026-04-30 #2] touchLayout p-4 → p-3 (1rem → 0.75rem)
    roomNameSize: isTouchLayout ? 16 : (isCompact ? 16 : 21),                              // ← [5차] 1024 미만: 14 → 16
    metaSize: isCompact ? 12 : 13,
    btnSize: isCompact ? 13 : 14,
    btnPadding: "14px",                                                                             // ← [8차] 전체 상황 14px 통일 (이전: compact 10px / comfortable 13px)
    btnBottomPadding: "0.75rem",                                                                    // ← [2026-04-30 #3] 데스크탑 1rem → 0.75rem (전 환경 단일값)
    showDetailBtn: !isTouchLayout,
  };

  const today   = todayStr();
  const now     = nowMinutes();
  const todayBks = bookings
    .filter(b => b.room_id===r.room_id && tsDate(b.start_at)===today && !b.autoCancelled && !b.earlyEnded)
    .sort((a,b) => a.start_at.localeCompare(b.start_at));

  // 현재 진행중인 예약
  const activeBk = todayBks.find(b => tsMin(b.start_at) <= now && now < tsMin(b.end_at));
  // 다음 예약 (현재 시각 이후 가장 가까운 것)
  const nextBk   = todayBks.find(b => tsMin(b.start_at) > now);

  const features  = r.features ?? [];
  const thumbnail = r.thumbnail ?? '';

  return (
    <div className="anm room-card bg-white dark:bg-slate-800 rounded-3xl flex flex-col"
      style={{animationDelay:`${animDelay}ms`, overflow:"hidden", cursor:"pointer"}}
      onClick={()=>onDetail&&onDetail(r)}>

      {/* ── 썸네일 영역 ── */}
      <div style={{width:"100%", height:D.thumbHeight, overflow:"hidden", flexShrink:0, background:thumbnail?"#F3F4F8":"rgb(251, 253, 255)", position:"relative"}}> {/* ← [썸네일 높이 density 분기] */}
        {thumbnail ? (
          <img src={thumbnail} alt={r.room_name}
            style={{width:"100%",height:"100%",objectFit:"cover",display:"block",
              filter:(isBusy||isSoon)?"grayscale(40%) brightness(1.08)":"none",
              opacity:(isBusy||isSoon)?0.35:1, transition:"filter 0.3s, opacity 0.3s"}}
            onError={e=>{(e.target as HTMLElement).style.display="none";}}/>
        ) : (
          <div style={{width:"100%",height:"100%",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8}}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgb(199, 213, 228)" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>
            </svg>
            <div style={{fontSize:11,color:"rgb(199, 213, 228)",fontWeight:500}}>이미지 준비중</div>
          </div>
        )}
      </div>

      <div className={`${D.cardPadding} flex flex-col flex-1`}> {/* ← [패딩/gap density 분기] */}

        {/* ① 상태 칩 */}
        <RoomStatusBadge status={status} isAdminRoom={!!r.is_admin_only} />

        {/* ② 회의실명 */}
        <div style={{fontSize:D.roomNameSize, fontWeight:600, letterSpacing:"-0.3px", lineHeight:1.2, /* ← [폰트 크기 density 분기] */
          color: (isBusy||isSoon) ? "#94A3B8" : dark?"#fff":"#111111"}}>
          {r.room_name}
        </div>

        {/* ③ 층 + 인원 */}
        <div style={{display:"flex", alignItems:"center", gap:12, fontSize:D.metaSize, /* ← [메타 폰트 density 분기] */
          color: (isBusy||isSoon) ? "#CBD5E1" : "#64748B"}}>
          <span style={{display:"flex",alignItems:"center",gap:4}}>
            <Layers size={13} strokeWidth={1.8} style={{flexShrink:0}}/>
            <span style={{fontWeight:500}}>{floor?.floor_no}층</span>
          </span>
          <span style={{display:"flex",alignItems:"center",gap:4}}>
            <UsersRound size={13} strokeWidth={1.8} style={{flexShrink:0}}/>
            <span style={{fontWeight:500}}>{r.capacity}명</span>
          </span>
        </div>

        {/* ④ 예약 현황 — compact 모드에서는 박스 자체를 숨김 */}
        {!isCompact && ( /* ← [compact 모드에서 '오늘 남은 예약' 박스 전체 숨김] */
        <div style={{marginTop:"auto", paddingTop:4}}>
          {(() => {
            const futureBks = todayBks.filter(b => tsMin(b.start_at) > now);
            if (activeBk) {
              return (
                <div style={{padding:"10px 16px", background:"#F8FAFC", borderRadius:8}}>
                  <div style={{fontSize:12, color:"#ff1999", marginBottom:0}}>
                    현재 사용 중 · <span style={{fontWeight:600, color:"#475569"}}>{activeBk.title}</span> · <span style={{fontWeight:600, color:"#64748B"}}>{fmtTSFull(activeBk.end_at)}까지</span>
                  </div>
                  {futureBks.length > 0 && (
                    <div style={{fontSize:11, color:"#CBD5E1", marginTop:2}}>
                      이후 예약 {futureBks.length}건
                    </div>
                  )}
                </div>
              );
            }
            if (futureBks.length > 0) {
              return (
                <div style={{padding:"10px 16px", background:"#F8FAFC", borderRadius:8}}>
                  <div style={{fontSize:12, color:"#94A3B8", marginBottom:6}}>
                    오늘 남은 예약&nbsp;
                    <span style={{fontWeight:600, color:"#64748B"}}>
                      {futureBks.length}건
                    </span>
                  </div>
                  <div style={{display:"flex", flexDirection:"column", gap:4}}>
                    {futureBks.slice(0,3).map(b=>(
                      <div key={b.id} style={{display:"flex", justifyContent:"space-between",
                        alignItems:"center", fontSize:12}}>
                        <span style={{color:"#475569", flex:1, overflow:"hidden",
                          textOverflow:"ellipsis", whiteSpace:"nowrap", marginRight:8}}>
                          {b.title}
                        </span>
                        <span style={{color:"#94A3B8", flexShrink:0, whiteSpace:"nowrap"}}>
                          {fmtTSFull(b.start_at)}–{fmtTSFull(b.end_at)}
                        </span>
                      </div>
                    ))}
                    {futureBks.length > 3 && (
                      <div style={{fontSize:11, color:"#CBD5E1"}}>
                        +{futureBks.length-3}건 더
                      </div>
                    )}
                  </div>
                </div>
              );
            }
            return <div style={{padding:"10px 16px", background:"#F8FAFC", borderRadius:8, fontSize:12, color:"#CBD5E1"}}>오늘 남은 예약 없음</div>;
          })()}
        </div>
        )} {/* ← [compact 모드에서 박스 숨김 조건부 렌더링 닫기] */}

        {/* ← [compact 모드에서 flex-1이 하단 버튼을 바닥으로 밀어내도록 spacer 추가] */}
        {isCompact && <div style={{flex:1}}/>}

      </div>

      {/* ⑤ 버튼 영역 — [2026-04-17 7차] RoomCardButtonArea 공통 컴포넌트로 추출
          분기 로직/스타일 전부 컴포넌트 내부로 이동. 여기서는 props만 주입. */}
      <RoomCardButtonArea
        status={status}
        onBook={() => onBook(r, status)}
        onDetail={() => onDetail(r)}
        isTouchLayout={isTouchLayout}
        showDetailBtn={D.showDetailBtn}
        btnSize={D.btnSize}
        btnPadding={D.btnPadding}
        containerPadding={D.btnBottomPadding}
      />
    </div>
  );
}

