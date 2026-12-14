/**
 * YearEndBanner.tsx — 2026 송년회 띠 배너 (헤더 위, 가로로 흐름)
 *
 * ✅ 변경 이력
 *  - [2026-12-14 크기 축소] '사이즈 너무 크다' — Figma 169:152 수정본 반영: 높이 45→36 · 안내 16→14 · 제목 24→20 · 자간 0.96→0.8 (간격 40 유지)
 *      · 모바일은 80% 규칙 그대로: 높이 29 · 안내 11.2 · 제목 16 · 자간 0.64 · 간격 32
 *  - [2026-12-14 문구 교체] 안내 문구 '송년회가 열렸습니다' → '온라인 송년회가 진행중이에요' (Figma 169:152 수정본, 고지 지시) — 크기·움직임 불변
 *  - [2026-12-14 YEAR-END-BANNER] 신규 (고지 확정 — 채팅 미리보기 v2 승인본)
 *      · 디자인: Figma 'C&R Event · 메뉴별 화면 디자인' v3UlfEeGO2cEDRJoyT6C1X node 169:152 (GIFT BANNER - 2)
 *        - 배경 #B20000 · 높이 45 · 문구 간격 40 · 흰 글씨
 *        - 안내 문구: Pretendard 16 — 'C&R 2026 온라인 송년회가 진행중이에요' (앞의 'C&R 2026' 만 Instrument Sans 16)
 *        - 제목: Instrument Serif — Figma 27 → 24 로 축소 (고지 지시), 자간은 Figma 비율 4% 유지 → 0.96px
 *        - 모바일(isMobile, <768): 80% — 높이 36 · 안내 13 · 제목 19.2 · 간격 32
 *      · 움직임: 30px/초 · 오른쪽으로 · 마우스 올리면 멈춤 (EVENT 사이트 띠 배너와 같은 값)
 *      · 클릭: EVENT 사이트(cnr-event.pages.dev) 새 창
 *      · 노출 기간: 2026-12-14 00:00 ~ 2026-12-25 23:59:59 KST — 기간 동안 공지 배너(NoticeBar)를 대신해 같은 자리에 표시
 *        (5/12 핫픽스 공지가 두 달 넘게 남았던 교훈 → 종료 시각이 지나면 코드 수정 없이 저절로 사라지고 공지 배너가 돌아온다)
 *      · 끊김 없는 반복: 트랙 = 같은 절반 2개. 절반 = 화면 폭을 덮을 만큼의 문구 묶음 N개(실측).
 *        애니메이션은 -50% → 0 (% 이동이라 소수점 폭 오차로 이음매가 생기지 않음), 시간 = 절반 폭 ÷ 속도
 *      · 종료 후 정리: App.tsx 의 import 1줄 · useYearEndBannerLive 1줄 · 렌더 분기 1줄, index.css 의 yeb- 블록, 이 파일 삭제
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'

// ── 설정 SSOT — 기간·주소·움직임은 여기 한 곳에서만 정의 ─────────────────────
export const YEAR_END_BANNER = {
  startsAt: Date.parse('2026-12-14T00:00:00+09:00'), // 노출 시작 (KST, 포함)
  endsAt:   Date.parse('2026-12-26T00:00:00+09:00'), // 노출 종료 (KST, 미포함 — 12/25 23:59:59 까지 표시)
  href: 'https://cnr-event.pages.dev',               // 클릭 시 새 창으로 여는 EVENT 사이트
  speedPxPerSec: 30,                                  // 흐르는 속도
  direction: 'right' as 'right' | 'left',             // 흐르는 방향
}

/** 지금 배너를 보여줄 시각인가 — 판정은 이 함수 하나만 쓴다 */
export function isYearEndBannerLive(now: number = Date.now()): boolean {
  return now >= YEAR_END_BANNER.startsAt && now < YEAR_END_BANNER.endsAt
}

/**
 * 노출 여부 훅 — 탭을 켜 둔 채 시작·종료 시각을 넘겨도 새로고침 없이 바뀐다.
 *  · 다음 경계(시작 또는 종료)에 타이머를 걸고, 깨어나면 다시 판정한다
 *  · 노트북 절전 등으로 타이머가 밀릴 수 있어, 탭이 다시 보일 때(visibilitychange)도 다시 판정한다
 *  · setTimeout 최대 지연(약 24.8일)을 넘는 경계는 최대값으로 끊어 기다렸다가 다시 판정한다
 */
export function useYearEndBannerLive(): boolean {
  const [live, setLive] = useState(() => isYearEndBannerLive())
  const [recheck, setRecheck] = useState(0)

  useEffect(() => {
    const now = Date.now()
    setLive(isYearEndBannerLive(now))
    const next =
      now < YEAR_END_BANNER.startsAt ? YEAR_END_BANNER.startsAt :
      now < YEAR_END_BANNER.endsAt   ? YEAR_END_BANNER.endsAt   : null
    if (next === null) return
    const delay = Math.min(next - now + 50, 2147483647)
    const t = window.setTimeout(() => setRecheck(n => n + 1), delay)
    return () => window.clearTimeout(t)
  }, [recheck])

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setRecheck(n => n + 1) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  return live
}

// ── 크기 토큰 (데스크톱 = Figma 169:152, 모바일 = 80%) ─────────────────────
const SIZE = {
  desktop: { height: 36, sub: 14, title: 20, tracking: 0.8, gap: 40 },     // ← [2026-12-14 크기 축소] Figma 169:152 수정본 (이전: 45 / 16 / 24 / 0.96)
  mobile:  { height: 29, sub: 11.2, title: 16, tracking: 0.64, gap: 32 },  // ← [2026-12-14 크기 축소] 데스크톱의 80% 규칙 유지 (높이 28.8 → 29 정수, 이전: 36 / 13 / 19.2 / 0.77)
}

interface YearEndBannerProps {
  isMobile: boolean
}

export const YearEndBanner: React.FC<YearEndBannerProps> = ({ isMobile }) => {
  const s = isMobile ? SIZE.mobile : SIZE.desktop
  const barRef = useRef<HTMLAnchorElement>(null)
  const unitRef = useRef<HTMLDivElement>(null)
  const [perHalf, setPerHalf] = useState(1)   // 절반 1개에 들어가는 문구 묶음 수
  const [unitW, setUnitW] = useState(0)       // 문구 묶음 1개 폭(실측, 0 = 아직 측정 전 → 움직이지 않음)

  // ── 실측: 배너 폭·묶음 폭이 바뀔 때마다(창 크기·모바일 전환·웹폰트 로드) 다시 계산 ─────
  useLayoutEffect(() => {
    const bar = barRef.current
    const unit = unitRef.current
    if (!bar || !unit) return
    const measure = () => {
      const w = unit.getBoundingClientRect().width
      if (w <= 0) return
      setUnitW(w)
      setPerHalf(Math.ceil(bar.clientWidth / w) + 1)  // 절반 하나가 화면 폭보다 넓어야 이동 중 빈틈이 없다
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(bar)
    ro.observe(unit)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro.disconnect()
  }, [isMobile])

  const halfW = unitW * perHalf
  const durationSec = halfW > 0 ? halfW / YEAR_END_BANNER.speedPxPerSec : 0

  const unitStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: s.gap,
    paddingRight: s.gap,       // 묶음과 묶음 사이도 같은 간격
    whiteSpace: 'nowrap',
    flexShrink: 0,
  }

  const renderUnit = (key: string, withRef: boolean) => (
    <div key={key} ref={withRef ? unitRef : undefined} style={unitStyle}>
      <span style={{ fontFamily: 'Pretendard, sans-serif', fontSize: s.sub, lineHeight: 'normal' }}>
        <span style={{ fontFamily: "'Instrument Sans', sans-serif", fontWeight: 400 }}>C&amp;R 2026</span>
        {' 온라인 송년회가 진행중이에요'}{/* ← [2026-12-14 문구 교체] Figma 169:152 수정본 — 이전: ' 송년회가 열렸습니다' */}
      </span>
      <span style={{ fontFamily: "'Instrument Serif', serif", fontWeight: 400, fontSize: s.title, letterSpacing: s.tracking, lineHeight: 'normal' }}>
        2026 C&amp;R YEAR-END CELEBRATION
      </span>
    </div>
  )

  const half = (h: number) =>
    Array.from({ length: perHalf }, (_, i) => renderUnit(`${h}-${i}`, h === 0 && i === 0))

  return (
    <a
      ref={barRef}
      href={YEAR_END_BANNER.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="2026 C&R 송년회 이벤트 사이트 열기 (새 창)"
      className="yeb"
      style={{
        display: 'flex',
        alignItems: 'center',
        height: s.height,
        background: '#B20000',
        color: '#FFFFFF',
        overflow: 'hidden',
        textDecoration: 'none',
        cursor: 'pointer',
      }}
    >
      <div
        aria-hidden="true"
        className="yeb-track"
        style={{
          display: 'flex',
          width: 'max-content',
          animationDuration: durationSec > 0 ? `${durationSec}s` : undefined,
          animationName: durationSec > 0 ? undefined : 'none',   // 측정 전에는 멈춰 있다가 측정 후 시작
          animationDirection: YEAR_END_BANNER.direction === 'right' ? 'normal' : 'reverse',
        }}
      >
        {half(0)}
        {half(1)}
      </div>
    </a>
  )
}
