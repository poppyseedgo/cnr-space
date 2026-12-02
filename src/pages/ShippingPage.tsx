// ============================================================
// ShippingPage — 운송내역서 임시 등록 (단독 페이지, #shipping)
// [2026-11-19] 신규 — 그룹웨어 이관 기간(2026-11-23~) 대체. 고지 확정 "SPACE 내 단독 페이지로 구현"
// [2026-12-02 신규 등록 종료] 고지 확정 — 그룹웨어 정상화에 따라 일반 직원의 신규 등록만 종료 (DB 20261027_shipping_registration_close.sql)
//   · 페이지 접근 · 본인 건 조회 · 인쇄 · 당일 수정/삭제는 그대로. 막는 것은 '새로 등록' 하나뿐이다.
//   · 종료 여부(closed) · 내가 등록할 수 있는지(can_register)는 DB shipping_registration_state() 가 판정한다(SSOT). 화면은 응답을 그대로 쓴다.
//     - closed 이면 모든 메뉴 위에 안내 배너(그룹웨어에서 등록 안내), 상단 칩 '임시 등록' → '신규 등록 종료'
//     - can_register 가 아니면 [등록하기] 버튼(조회 화면 2곳)을 숨긴다. 운송내역서 관리자는 계속 등록할 수 있다(배너에 한 줄 표시).
//     - 상태를 받기 전에는 [등록하기] 를 그리지 않는다(깜빡임 방지). 조회가 실패하면 이전과 같이 동작하고, 등록 시 서버가 막으면 오류 문구를 띄운다.
//   · 불변: 신청 · 수정 · 인쇄 · 관리자 화면의 입력 칸 · 검증 · 버튼, 번호 발급, 필수 검증, 발송 상태
// [2026-12-02 필수 4칸] 고지 확정 — 발신처·수신처의 회사·주소를 필수 입력으로 (DB 20261026_shipping_required.sql)
//   · 배경: 수신처 회사를 비운 채 등록된 건이 운영에서 5건 나왔다(관리자 목록·엑셀의 '수신처' 열 공란). 값 유실이 아니라 필수 검증이 없었던 것.
//   · 신청 화면: 발신처 회사 · 발신처 주소 · 수신처 회사 · 수신처 주소 라벨에 필수 표시(*), 비우고 등록하면 칸 아래 오류 문구 + 상단 안내.
//     수신처 회사 칸에 입력 예시와 안내문(주소 검색으로는 채워지지 않는다). 검증 목록은 data/shipping SHIPPING_REQUIRED_FIELDS(SSOT) — validate() 는 그대로.
//   · 주소 줄(AddressRow)에 오류 문구 자리 추가. 주소 검색으로 고르거나 발신처 회사를 바꾸면 해당 칸의 오류 표시를 지운다.
//   · 불변: 번호 발급, 당일 수정 · 발송 완료 잠금, 주소 검색, 전화번호 표기, 라벨 인쇄, 조회 · 관리자 화면, 엑셀
// [2026-11-30 발송 상태 · 퀵 필터] 고지 확정 — 임시 페이지 운영 연장에 따른 기능 추가 (DB 20261025_shipping_sent.sql)
//   · 발송 상태 라벨(발송완료/미발송): 본인 조회 목록 · 신청(상세) 화면 · 관리자 목록 · 관리자 상세 창. 본인 화면은 읽기 전용.
//   · 관리자: 줄 선택 → [발송 완료 처리] / [미발송으로 되돌리기] 일괄, 상세 창에서 1건 처리. 발송 시각은 서버가 찍는다(화면은 응답 행 반영).
//     되돌리기는 확인 창을 거친다. 상세 창에서 발송 완료 건의 운송장번호를 입력·저장한다(미발송 건은 입력 불가).
//   · 발송 완료 건은 본인 수정·삭제 불가 — canEdit 에 반영(버튼 숨김), 최종 판정은 RPC(SENT_LOCKED).
//   · 관리자 목록: 한 페이지 50건(50·100), 퀵 필터 — 기간(오늘·어제·일주일·전체 기간) × 상태(전체·미발송·발송). 누르면 바로 조회.
//     목록 열: 맨 앞 선택 칸·발송 상태, 맨 끝 발송 일시 추가. 기존 24열의 순서·값은 그대로.
//   · 불변: 등록·수정 입력 칸과 검증, 번호 발급, 라벨 인쇄, 주소 검색, 전화번호 표기, 상세 검색 6칸
// [2026-11-19 전화번호 입력 칸 안내] 표기 설계 「규칙 밖의 값」 · 확정 1-가(안내만, 등록 허용)
//   · 발신처·수신처 전화번호 칸 아래에 한 줄 안내 — 자릿수 부족 · 초과 · 없는 앞자리 · 지역번호 없음. 문구는 utils/phone(SSOT).
//     치는 동안에는 띄우지 않고 칸을 벗어난 뒤에만 보인다. 등록·저장 동작은 그대로(막지 않는다).
// [2026-11-19 전화번호 표기 설계 반영] 고지 확정 (「운송내역서 전화번호 하이픈 표기 설계」 권장안)
//   · 전화번호가 나오는 모든 곳이 같은 규칙(utils/phone)을 거친다: 수정 화면으로 불러올 때 · 라벨 인쇄 · 관리자 목록 · 관리자 상세 창.
//     (엑셀은 utils/shippingExcel 에서 같은 함수) 출력은 displayKoreanPhone — 완성 번호만 하이픈, 그 외는 저장된 그대로.
//   · 화면 배치 · DB · 저장 방식(하이픈 표기로 저장)은 그대로
// [2026-11-19 관리자 상세 · 헤더 프로필] 고지 요청
//   · 운송내역서(관리자) 목록의 줄을 누르면(또는 Enter) 그 건의 상세 창 — 목록 24열에 없는 비고·우편번호·등록 시각까지 한 화면.
//     이미 조회해 둔 줄 데이터를 그대로 보여준다(추가 조회 없음). 읽기 전용(관리자 = 조회 + 엑셀, 불변).
//   · 헤더 로그인 표시: 이름 글자 → 프로필 이미지 + 이름. SPACE 헤더(ProfileDropdown)와 같은 공용 UserAvatar · 같은 값(36px, #000/#fff, 16px/400).
//   · 불변: 목록 열·정렬·엑셀·검색·페이지, 조회·신청·인쇄 화면
// [2026-11-19 주소 검색 · 전화번호] 고지 확정 (GA 요청 — 주소 수기 입력 · 하이픈 없는 전화번호)
//   · 발신처·수신처 주소 줄에 [주소 검색] + 우편번호 칸 — 카카오(다음) 우편번호 서비스(utils/kakaoPostcode).
//     결과를 고르면 우편번호·기본주소가 채워지고 상세주소 칸으로 이동. 검색 후에도 기본주소는 직접 수정 가능(해외·신축 주소).
//     우편번호는 저장만 한다(20261024) — 라벨 인쇄·엑셀·관리자 목록에는 내보내지 않는다. 기본주소를 비우면 우편번호도 비운다.
//   · 전화번호 2칸 — 번호만 쳐도 하이픈이 들어간다(utils/phone, 규칙 SSOT). 커서가 끝에 있을 때와 칸을 벗어날 때 적용,
//     저장 직전에도 한 번 더 적용. 국제번호·내선 표기처럼 규칙 밖의 값은 입력한 그대로 둔다.
//   · 불변: 번호 발급·필수 검증·당일 수정 규칙, 조회·인쇄·관리자 화면, 엑셀 24열, 라벨 배치
//
// 구성 (그룹웨어 '확장기능 > 운송내역서' 3메뉴와 동일)
//   · 운송내역서 조회   본인 등록 건 목록(최신순) → [등록하기] / 수발신번호 클릭 → 신청 화면
//   · 운송내역서 신청   조회에서 진입. 버튼: 목록 / 계속등록 / 등록 / 취소 (우측 상단, 그룹웨어와 동일)
//   · 운송내역서 인쇄   본인 건 선택 → A4 가로 라벨 인쇄 (1건당 1장)
//   · 운송내역서(관리자) shipping 역할(GA)에게만 노출 — 전체 건 검색 · 엑셀다운로드
// 규칙
//   · 수발신번호·등록자(이름·사번)는 DB 가 채운다 — 화면은 RPC 응답을 그대로 반영(낙관적 갱신 없음)
//   · 수정·삭제 = 본인 · 등록 당일(KST). 최종 판정은 RPC, 화면의 canEdit 는 버튼 노출용
//   · 접근: 로그인 사용자 전원 (App.tsx authUser 게이트 뒤). 관리자 메뉴는 has_admin_role('shipping')
// 의존: useAuth().currentUser / shippingApi / data/shipping(SSOT) / utils/shippingExcel
// 종료 시: 이 파일 + ShippingPage.css + shippingApi + shippingExcel + data·types/shipping, App.tsx 의 #shipping 블록 제거
// ============================================================
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'  // ← [2026-11-19 주소 검색] useRef
import { createPortal } from 'react-dom'
import { useAuth } from '../hooks/useAuth'
import { ConfirmDialog } from '../components/common/ConfirmDialog'
import { UserAvatar } from '../components/common/UserAvatar'   // ← [2026-11-19 헤더 프로필] SPACE 헤더와 같은 공용 아바타
import { todayStr, tsDate, tsTime } from '../utils/time'      // ← [2026-11-19 관리자 상세] tsDate · tsTime (등록 시각 KST 표기)
import type { ShippingRecord, ShippingPayload, ShippingAdminFilter, ShippingRegistrationState } from '../types/shipping'   // ← [2026-12-02 신규 등록 종료] ShippingRegistrationState
import {
  SHIPPING_ITEM_TYPES, SHIPPING_DIRECTIONS, SHIPPING_UNITS, SHIPPING_REGIONS,
  SHIPPING_DEFAULT_DIRECTION, SHIPPING_DEFAULT_UNIT,
  SHIPPING_SENDER_PRESETS, SHIPPING_SENDER_CUSTOM, SHIPPING_DEFAULT_SENDER,
  SHIPPING_REQUIRED_FIELDS, SHIPPING_QUANTITY_RE, SHIPPING_FIELD_LABELS,
  SHIPPING_RECEIVER_COMPANY_PLACEHOLDER, SHIPPING_RECEIVER_COMPANY_HINT,   // ← [2026-12-02 필수 4칸] 수신처 회사 입력 예시 · 안내문
  SHIPPING_CHIP, SHIPPING_CLOSED_NOTICE, SHIPPING_REGISTRATION_FALLBACK,   // ← [2026-12-02 신규 등록 종료] 칩 · 안내 문구 · 상태 조회 실패 시 기본값
  SHIPPING_LABEL_LAYOUT, SHIPPING_ADMIN_COLUMNS, SHIPPING_GUIDE,
  itemTypeLabel, directionLabel, unitLabel, regionLabel, billableMark, joinAddress, shippingErrorMessage,
  isShippingSent, shippingSentLabel, shippingSentStamp, SHIPPING_SENT_FILTERS, SHIPPING_PERIODS,           // ← [2026-11-30 발송 상태]
  shippingPeriodRange, shippingPeriodOf, SHIPPING_ADMIN_PAGE_SIZES,                                        // ← [2026-11-30 퀵 필터]
} from '../data/shipping'
import {
  fetchMyShipping, fetchAllShipping, createShipping, updateShipping, deleteShipping, fetchShippingIsAdmin,
  setShippingSent, setShippingTracking,   // ← [2026-11-30 발송 상태]
  fetchShippingRegistrationState,         // ← [2026-12-02 신규 등록 종료]
} from '../lib/shippingApi'
import { downloadShippingExcel } from '../utils/shippingExcel'
import { formatKoreanPhone, displayKoreanPhone, koreanPhoneHint } from '../utils/phone'               // ← [2026-11-19] 전화번호 하이픈 · [표기 설계] 출력용 displayKoreanPhone
import { loadKakaoPostcode, embedKakaoPostcode, kakaoBaseAddress, type KakaoPostcodeData } from '../utils/kakaoPostcode'  // ← [2026-11-19] 주소 검색
import './ShippingPage.css'

type Tab = 'list' | 'form' | 'print' | 'admin'
type FormMode = 'new' | 'edit' | 'view'
interface FormState extends ShippingPayload { senderKey: string }
type Errors = Partial<Record<keyof ShippingPayload, string>>

const errText = (e: unknown) => shippingErrorMessage(e instanceof Error ? e.message : String(e))

/** 등록 당일(KST)이고 아직 발송 완료 처리되지 않은 본인 건만 수정·삭제 버튼을 보여준다 — 최종 판정은 RPC */
const canEdit = (r: ShippingRecord) => r.issued_on === todayStr() && !isShippingSent(r)   // ← [2026-11-30 발송 상태] 발송 완료 건 잠금

function presetOf(key: string) { return SHIPPING_SENDER_PRESETS.find(p => p.key === key) }

function emptyForm(): FormState {
  const p = presetOf(SHIPPING_DEFAULT_SENDER)!
  return {
    project_no: '', billable: null, item_type: '', requested_on: todayStr(),
    direction: SHIPPING_DEFAULT_DIRECTION, unit: SHIPPING_DEFAULT_UNIT, quantity: '',
    contents: '', tracking_no: '', region: '', note: '',
    senderKey: p.key, sender_company: p.company, sender_name: '', sender_phone: '', sender_addr1: p.addr1, sender_addr2: p.addr2,
    receiver_company: '', receiver_name: '', receiver_phone: '', receiver_addr1: '', receiver_addr2: '',
    sender_zip: p.zip, receiver_zip: '',   // ← [2026-11-19 주소 검색] 발신처는 기본 회사(본사)의 우편번호, 수신처는 주소 검색으로 채운다
  }
}

function formFromRecord(r: ShippingRecord): FormState {
  const preset = SHIPPING_SENDER_PRESETS.find(p => p.company === r.sender_company)
  return {
    project_no: r.project_no, billable: r.billable, item_type: r.item_type, requested_on: r.requested_on,
    direction: r.direction, unit: r.unit ?? '', quantity: String(r.quantity),
    contents: r.contents, tracking_no: r.tracking_no, region: r.region, note: r.note,
    senderKey: preset ? preset.key : SHIPPING_SENDER_CUSTOM,
    sender_company: r.sender_company, sender_name: r.sender_name, sender_phone: formatKoreanPhone(r.sender_phone),   // ← [2026-11-19 표기 설계] 불러올 때 규칙 적용
    sender_addr1: r.sender_addr1, sender_addr2: r.sender_addr2,
    receiver_company: r.receiver_company, receiver_name: r.receiver_name, receiver_phone: formatKoreanPhone(r.receiver_phone),   // ← [2026-11-19 표기 설계]
    receiver_addr1: r.receiver_addr1, receiver_addr2: r.receiver_addr2,
    sender_zip: r.sender_zip ?? '', receiver_zip: r.receiver_zip ?? '',   // ← [2026-11-19 주소 검색]
  }
}

function toPayload(f: FormState): ShippingPayload {
  const { senderKey: _omit, ...rest } = f
  // ← [2026-11-19] 칸을 벗어나지 않고 바로 등록을 눌러도 하이픈 표기로 저장되게 한다
  return { ...rest, sender_phone: formatKoreanPhone(rest.sender_phone), receiver_phone: formatKoreanPhone(rest.receiver_phone) }
}

/** 화면 안내용 검증 — DB shipping_fill 과 같은 목록·식 */
function validate(f: FormState): Errors {
  const e: Errors = {}
  for (const k of SHIPPING_REQUIRED_FIELDS) {
    const v = f[k]
    const blank = k === 'billable' ? v === null : String(v ?? '').trim() === ''
    if (blank) e[k] = k === 'billable' || k === 'item_type' || k === 'region' || k === 'direction' ? '선택해 주세요' : '필수 항목입니다'
  }
  if (!e.quantity && !SHIPPING_QUANTITY_RE.test(f.quantity.trim())) e.quantity = '1 이상의 숫자만 입력해 주세요'
  return e
}

// ─────────────────────────────────────────────────────────────
// 페이지 루트
// ─────────────────────────────────────────────────────────────
export default function ShippingPage() {
  const { currentUser } = useAuth()
  const uid = currentUser?.user_id ?? null

  const [tab, setTab] = useState<Tab>('list')
  const [isAdmin, setIsAdmin] = useState(false)
  const [reg, setReg] = useState<ShippingRegistrationState | null>(null)   // ← [2026-12-02 신규 등록 종료] null = 아직 모름(등록 버튼을 그리지 않는다)
  const closed = reg?.closed === true                                     // ← [2026-12-02 신규 등록 종료] 안내 배너 · 칩
  const canRegister = reg?.can_register === true                          // ← [2026-12-02 신규 등록 종료] [등록하기] 노출 — 최종 판정은 RPC
  const [mine, setMine] = useState<ShippingRecord[] | null>(null)   // null = 로딩 중
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [target, setTarget] = useState<ShippingRecord | null>(null)  // 신청 화면 대상 (null = 신규)
  const [printIds, setPrintIds] = useState<string[]>([])
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null)

  const notify = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => setToast({ msg, kind }), [])
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), toast.kind === 'err' ? 5000 : 3000)
    return () => window.clearTimeout(t)
  }, [toast])

  const reload = useCallback(async () => {
    if (!uid) return
    try {
      setLoadErr(null)
      setMine(await fetchMyShipping(uid))
    } catch (e) {
      setLoadErr(errText(e))
    }
  }, [uid])

  useEffect(() => {
    if (!uid) return
    let alive = true
    reload()
    // 관리자 판정은 실패해도 페이지 동작에 영향 없음(관리자 메뉴만 미노출)
    fetchShippingIsAdmin().then(v => { if (alive) setIsAdmin(v) }).catch(() => {})
    // ← [2026-12-02 신규 등록 종료] 종료 여부 · 등록 가능 여부. 실패하면 이전과 같이 동작(서버가 최종 판정)
    fetchShippingRegistrationState().then(v => { if (alive) setReg(v) }).catch(() => { if (alive) setReg(SHIPPING_REGISTRATION_FALLBACK) })
    return () => { alive = false }
  }, [uid, reload])

  // 관리자 메뉴가 닫힌 상태에서 admin 탭에 머물지 않게 한다
  useEffect(() => { if (tab === 'admin' && !isAdmin) setTab('list') }, [tab, isAdmin])

  const openNew = () => { if (!canRegister) return; setTarget(null); setTab('form') }   // ← [2026-12-02 신규 등록 종료] 등록할 수 없는 계정은 신청 화면을 열지 않는다
  const openRecord = (r: ShippingRecord) => { setTarget(r); setTab('form') }
  const openPrint = (r: ShippingRecord) => { setPrintIds([r.id]); setTab('print') }

  /** RPC 응답 행을 목록에 반영 (등록 = 맨 앞 추가, 수정 = 교체) */
  const applySaved = (row: ShippingRecord) => {
    setMine(prev => {
      const list = prev ?? []
      return list.some(x => x.id === row.id) ? list.map(x => (x.id === row.id ? row : x)) : [row, ...list]
    })
  }
  const applyDeleted = (id: string) => {
    setMine(prev => (prev ?? []).filter(x => x.id !== id))
    setPrintIds(prev => prev.filter(x => x !== id))
  }

  /** [2026-11-30 발송 상태] 관리자 화면에서 바뀐 행(RPC 응답)을 본인 목록에도 반영 — 목록에 있는 건만 교체 */
  const applyAdminRows = useCallback((updated: ShippingRecord[]) => {
    setMine(prev => (prev ? prev.map(x => updated.find(u => u.id === x.id) ?? x) : prev))
  }, [])

  const goSpace = () => { window.location.hash = 'home'; window.location.reload() }

  return (
    <div className="shp-root">
      <header className="shp-top">
        <div className="shp-top-in">
          <div className="shp-brand">
            <b>운송내역서</b>
            <span className="shp-chip">{closed ? SHIPPING_CHIP.closed : SHIPPING_CHIP.open}</span>{/* ← [2026-12-02 신규 등록 종료] 종료 시 칩 문구 */}
          </div>
          <div className="shp-top-right">
            {/* ← [2026-11-19 헤더 프로필] 프로필 이미지 + 이름. 아바타 값은 SPACE 헤더(ProfileDropdown desktop)와 동일 */}
            {currentUser && (
              <span className="shp-me">
                <UserAvatar name={currentUser.name} avatarUrl={currentUser.avatar_url} size={36} bgColor="#000" textColor="#fff" fontSize={16} fontWeight={400} />
                <span className="shp-me-name">{currentUser.name}</span>
              </span>
            )}
            <button type="button" className="shp-btn shp-btn-ghost" onClick={goSpace}>C&amp;R SPACE로 이동</button>
          </div>
        </div>
      </header>

      <main className="shp-main">
        {closed && <RegistrationClosedNotice canRegister={canRegister} />}{/* ← [2026-12-02 신규 등록 종료] 모든 메뉴 위 안내 배너 */}
        <nav className="shp-tabs" aria-label="운송내역서 메뉴">
          <button type="button" className={tab === 'list' || tab === 'form' ? 'on' : ''} onClick={() => setTab('list')}>운송내역서 조회</button>
          <button type="button" className={tab === 'print' ? 'on' : ''} onClick={() => setTab('print')}>운송내역서 인쇄</button>
          {isAdmin && (
            <button type="button" className={tab === 'admin' ? 'on' : ''} onClick={() => setTab('admin')}>운송내역서(관리자)</button>
          )}
        </nav>

        {tab === 'list' && (
          <ListView
            rows={mine} loadErr={loadErr} onRetry={reload}
            onNew={openNew} onOpen={openRecord} onPrint={openPrint}
            canRegister={canRegister}   /* ← [2026-12-02 신규 등록 종료] [등록하기] 노출 여부 */
            onDeleted={(r) => { applyDeleted(r.id); notify(`${r.shipping_no} 삭제됨 — 이 번호는 다시 쓰지 않습니다`) }}
            onError={(m) => notify(m, 'err')}
          />
        )}
        {tab === 'form' && (
          <FormView
            key={target?.id ?? 'new'}
            userName={currentUser?.name ?? ''}
            target={target}
            onList={() => setTab('list')}
            onSaved={(row, keep, isNew) => {
              applySaved(row)
              notify(isNew ? `${row.shipping_no} 등록됨` : `${row.shipping_no} 수정됨`)
              if (!keep) setTab('list')
            }}
            onError={(m) => notify(m, 'err')}
          />
        )}
        {tab === 'print' && (
          <PrintView rows={mine} loadErr={loadErr} onRetry={reload} selected={printIds} onSelect={setPrintIds} />
        )}
        {tab === 'admin' && isAdmin && <AdminView onError={(m) => notify(m, 'err')} onNotice={(m) => notify(m)} onRowsChanged={applyAdminRows} />}{/* ← [2026-11-30 발송 상태] onNotice · onRowsChanged */}
      </main>

      {toast && <div className={`shp-toast ${toast.kind === 'err' ? 'err' : ''}`} role="status">{toast.msg}</div>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// 공용 조각
// ─────────────────────────────────────────────────────────────
function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="shp-skel" aria-busy="true" aria-label="불러오는 중">
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="sk-block shp-skel-row" />)}
    </div>
  )
}

/** [2026-11-30 발송 상태] 발송 상태 라벨 — 판정·문구는 data/shipping(SSOT) */
function SentBadge({ r }: { r: ShippingRecord }) {
  return <span className={`shp-st ${isShippingSent(r) ? 'sent' : 'unsent'}`}>{shippingSentLabel(r)}</span>
}

/** [2026-12-02 신규 등록 종료] 그룹웨어 정상화 안내 — 문구는 data/shipping(SSOT) */
function RegistrationClosedNotice({ canRegister }: { canRegister: boolean }) {
  const N = SHIPPING_CLOSED_NOTICE
  return (
    <div className="shp-closed" role="status">
      <b>{N.title}</b>
      {N.lines.map((l, i) => <p key={i}>{l}</p>)}
      {canRegister && <p className="shp-closed-admin">{N.adminLine}</p>}
    </div>
  )
}

function LoadError({ msg, onRetry }: { msg: string; onRetry: () => void }) {
  return (
    <div className="shp-empty">
      <p>목록을 불러오지 못했습니다. {msg}</p>
      <button type="button" className="shp-btn" onClick={onRetry}>다시 시도</button>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// 1. 운송내역서 조회
// ─────────────────────────────────────────────────────────────
function ListView({ rows, loadErr, onRetry, onNew, onOpen, onPrint, onDeleted, onError, canRegister }: {   // ← [2026-12-02 신규 등록 종료] canRegister
  rows: ShippingRecord[] | null; loadErr: string | null; onRetry: () => void
  canRegister: boolean                                               // ← [2026-12-02 신규 등록 종료] false 면 [등록하기] 를 그리지 않는다
  onNew: () => void; onOpen: (r: ShippingRecord) => void; onPrint: (r: ShippingRecord) => void
  onDeleted: (r: ShippingRecord) => void; onError: (m: string) => void
}) {
  const [confirm, setConfirm] = useState<ShippingRecord | null>(null)
  const [busy, setBusy] = useState(false)

  const doDelete = async () => {
    if (!confirm) return
    setBusy(true)
    try {
      await deleteShipping(confirm.id)
      onDeleted(confirm)
      setConfirm(null)
    } catch (e) {
      onError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="shp-card">
      <div className="shp-bar">
        <h2>운송내역서 조회</h2>
        <span className="shp-sub">본인이 등록한 건만 보입니다</span>
        {canRegister && <button type="button" className="shp-btn shp-btn-primary shp-right" onClick={onNew}>등록하기</button>}{/* ← [2026-12-02 신규 등록 종료] */}
      </div>

      {loadErr ? <LoadError msg={loadErr} onRetry={onRetry} />
        : rows === null ? <SkeletonRows />
        : rows.length === 0 ? (
          <div className="shp-empty">
            <p>등록한 운송내역서가 없습니다.</p>
            {canRegister && <button type="button" className="shp-btn" onClick={onNew}>등록하기</button>}{/* ← [2026-12-02 신규 등록 종료] */}
          </div>
        ) : (
          <div className="shp-scroll">
            <table className="shp-table">
              <thead>
                <tr>
                  <th>수발신번호</th><th>발송 상태</th><th>항목</th><th>수발형태</th><th>수신처</th><th>수신인</th>{/* ← [2026-11-30 발송 상태] 열 추가 */}
                  <th>신청일자</th><th>수량</th><th>프로젝트 번호</th><th aria-label="작업" />
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id}>
                    <td><button type="button" className="shp-link" onClick={() => onOpen(r)}>{r.shipping_no}</button></td>
                    <td><SentBadge r={r} /></td>{/* ← [2026-11-30 발송 상태] 읽기 전용 라벨 */}
                    <td>{itemTypeLabel(r.item_type)}</td>
                    <td>{directionLabel(r.direction)}</td>
                    <td>{r.receiver_company}</td>
                    <td>{r.receiver_name}</td>
                    <td>{r.requested_on}</td>
                    <td className="num">{r.quantity}</td>
                    <td>{r.project_no}</td>
                    <td className="act">
                      <button type="button" className="shp-btn shp-btn-sm" onClick={() => onPrint(r)}>인쇄</button>
                      {canEdit(r) && <>
                        <button type="button" className="shp-btn shp-btn-sm" onClick={() => onOpen(r)}>수정</button>
                        <button type="button" className="shp-btn shp-btn-sm shp-btn-danger" onClick={() => setConfirm(r)}>삭제</button>
                      </>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <p className="shp-note">수정·삭제는 등록한 당일, 발송 완료 처리 전까지만 본인이 직접 할 수 있습니다.</p>{/* ← [2026-11-30 발송 상태] 문구 */}

      {confirm && (
        <ConfirmDialog
          title="운송내역서를 삭제할까요?"
          message={<>{confirm.shipping_no} 건을 삭제합니다.<br />삭제한 수발신번호는 다시 쓰이지 않으며, 이미 인쇄한 라벨은 폐기해 주세요.</>}
          confirmLabel="삭제"
          variant="danger"
          loading={busy}
          onConfirm={doDelete}
          onClose={() => { if (!busy) setConfirm(null) }}
        />
      )}
    </section>
  )
}

// ─────────────────────────────────────────────────────────────
// 2. 운송내역서 신청 (신규 · 수정 · 열람)
// ─────────────────────────────────────────────────────────────
function FormView({ userName, target, onList, onSaved, onError }: {
  userName: string; target: ShippingRecord | null
  onList: () => void
  onSaved: (row: ShippingRecord, keep: boolean, isNew: boolean) => void
  onError: (m: string) => void
}) {
  const mode: FormMode = !target ? 'new' : canEdit(target) ? 'edit' : 'view'
  const ro = mode === 'view'
  const [f, setF] = useState<FormState>(() => (target ? formFromRecord(target) : emptyForm()))
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF(prev => ({ ...prev, [k]: v }))
    setErrors(prev => (prev[k as keyof ShippingPayload] ? { ...prev, [k]: undefined } : prev))
  }

  /** [2026-12-02 필수 4칸] set() 을 거치지 않고 값이 바뀌는 칸(발신처 회사 선택 · 주소 검색 · 기본주소)의 오류 표시를 지운다 */
  const clearErr = (...keys: (keyof ShippingPayload)[]) => {
    setErrors(prev => (keys.some(k => prev[k]) ? { ...prev, ...Object.fromEntries(keys.map(k => [k, undefined])) } : prev))
  }

  const pickSender = (key: string) => {
    const p = presetOf(key)
    setF(prev => p
      ? { ...prev, senderKey: key, sender_company: p.company, sender_addr1: p.addr1, sender_addr2: p.addr2, sender_zip: p.zip }   // ← [2026-11-19 주소 검색] 회사를 바꾸면 우편번호도 그 회사 값으로
      : { ...prev, senderKey: SHIPPING_SENDER_CUSTOM, sender_company: '', sender_addr1: '', sender_addr2: '', sender_zip: '' })
    clearErr('sender_company', 'sender_addr1')   // ← [2026-12-02 필수 4칸] 회사를 바꾸면 회사·주소 값이 새로 정해지므로 이전 오류 표시를 지운다
  }

  // ── [2026-11-19 주소 검색] ──
  type AddrSide = 'sender' | 'receiver'
  const [addrSide, setAddrSide] = useState<AddrSide | null>(null)      // 열려 있는 주소 검색 창 (null = 닫힘)
  const detailRef = { sender: useRef<HTMLInputElement>(null), receiver: useRef<HTMLInputElement>(null) }
  /** 검색 결과 선택 → 우편번호·기본주소 채움, 상세주소는 비우고 그 칸으로 이동 */
  const onAddrPicked = (side: AddrSide, d: KakaoPostcodeData) => {
    setF(prev => ({ ...prev, [`${side}_zip`]: d.zonecode ?? '', [`${side}_addr1`]: kakaoBaseAddress(d), [`${side}_addr2`]: '' }))
    clearErr(`${side}_addr1`)   // ← [2026-12-02 필수 4칸] 주소가 채워졌으므로 오류 표시를 지운다
    setAddrSide(null)
    window.setTimeout(() => detailRef[side].current?.focus(), 0)
  }
  /** 기본주소 직접 수정 — 허용(해외·신축 주소). 다 지우면 우편번호도 비운다 */
  const onAddr1 = (side: AddrSide, v: string) => {
    setF(prev => ({ ...prev, [`${side}_addr1`]: v, ...(v.trim() === '' ? { [`${side}_zip`]: '' } : {}) }))
    clearErr(`${side}_addr1`)   // ← [2026-12-02 필수 4칸] 고치기 시작하면 오류 표시를 지운다(다른 칸의 set() 과 같은 동작)
  }

  // ── [2026-11-19 전화번호] 번호만 쳐도 하이픈 — 커서가 끝에 있을 때만 즉시 적용(중간 수정 시 커서가 튀지 않게), 칸을 벗어나면 확정 ──
  const onPhone = (k: 'sender_phone' | 'receiver_phone') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target
    const atEnd = el.selectionStart === null || el.selectionStart === el.value.length
    set(k, atEnd ? formatKoreanPhone(el.value) : el.value)
  }
  const onPhoneBlur = (k: 'sender_phone' | 'receiver_phone') => () => { setPhoneFocus(null); setF(prev => ({ ...prev, [k]: formatKoreanPhone(prev[k]) })) }   // ← [2026-11-19 입력 칸 안내] 초점 해제
  // ── [2026-11-19 입력 칸 안내] 치는 중인 칸은 안내를 띄우지 않는다 ──
  const [phoneFocus, setPhoneFocus] = useState<'sender_phone' | 'receiver_phone' | null>(null)
  const PhoneHint = ({ k }: { k: 'sender_phone' | 'receiver_phone' }) => {
    const msg = phoneFocus === k || errors[k] ? '' : koreanPhoneHint(f[k])
    return msg ? <p className="shp-hint shp-hint-warn" role="status">{msg}</p> : null
  }

  const submit = async (keep: boolean) => {
    if (busy || ro) return
    const e = validate(f)
    setErrors(e)
    if (Object.values(e).some(Boolean)) {
      const first = Object.keys(e)[0]
      onError(`${SHIPPING_FIELD_LABELS[first] ?? first}: ${e[first as keyof ShippingPayload]}`)
      return
    }
    setBusy(true)
    try {
      const isNew = mode === 'new'
      const row = isNew ? await createShipping(toPayload(f)) : await updateShipping(target!.id, toPayload(f))
      onSaved(row, keep, isNew)
      if (keep) {
        // 계속등록 — 발신처만 남기고 비운다
        setF(prev => ({ ...emptyForm(), senderKey: prev.senderKey, sender_company: prev.sender_company,
          sender_name: prev.sender_name, sender_phone: prev.sender_phone, sender_addr1: prev.sender_addr1, sender_addr2: prev.sender_addr2,
          sender_zip: prev.sender_zip }))   // ← [2026-11-19 주소 검색] 발신처 우편번호도 함께 유지
        setErrors({})
        window.scrollTo({ top: 0 })
      }
    } catch (err) {
      onError(errText(err))
    } finally {
      setBusy(false)
    }
  }

  const E = ({ k }: { k: keyof ShippingPayload }) => (errors[k] ? <p className="shp-err">{errors[k]}</p> : null)

  return (
    <section className="shp-card">
      <div className="shp-bar">
        <h2>{mode === 'new' ? '운송내역서 신청' : mode === 'edit' ? '운송내역서 수정' : '운송내역서 상세'}</h2>
        {/* ← [2026-11-30 발송 상태] 등록된 건이면 라벨(+발송 일시) 표시, 발송 완료 건은 잠금 안내 */}
        {target && <SentBadge r={target} />}
        {target && isShippingSent(target) && <span className="shp-sub">{shippingSentStamp(target)}</span>}
        {mode === 'view' && <span className="shp-sub">{isShippingSent(target!) ? '발송 완료된 건은 수정할 수 없습니다' : '등록한 당일이 지나 수정할 수 없습니다'}</span>}
        <div className="shp-right shp-actions">
          <button type="button" className="shp-btn" onClick={onList} disabled={busy}>목록</button>
          {mode === 'new' && <button type="button" className="shp-btn" onClick={() => submit(true)} disabled={busy}>계속등록</button>}
          {!ro && <button type="button" className="shp-btn shp-btn-primary" onClick={() => submit(false)} disabled={busy}>{busy ? '저장 중…' : mode === 'new' ? '등록' : '저장'}</button>}
          {!ro && <button type="button" className="shp-btn" onClick={onList} disabled={busy}>취소</button>}
        </div>
      </div>

      <fieldset className="shp-fs" disabled={ro || busy}>
        <h3 className="shp-h">운송 등록</h3>
        <div className="shp-grid">
          <div className="shp-f"><label>사원</label><input value={target ? target.user_name : userName} disabled readOnly /></div>
          <div className="shp-f">
            <label className="req" htmlFor="shp-project">프로젝트명</label>
            <input id="shp-project" value={f.project_no} onChange={e => set('project_no', e.target.value)} placeholder="프로젝트 번호 (예: 24-046, 과제가 없으면 CNR)" />
            <E k="project_no" />
          </div>
          <div className="shp-f">
            <label className="req">청구여부</label>
            <div className="shp-radios" role="radiogroup" aria-label="청구여부">
              <label><input type="radio" name="shp-billable" checked={f.billable === true} onChange={() => set('billable', true)} /> Yes</label>
              <label><input type="radio" name="shp-billable" checked={f.billable === false} onChange={() => set('billable', false)} /> No</label>
            </div>
            <E k="billable" />
          </div>

          <div className="shp-f">
            <label className="req" htmlFor="shp-item">항목</label>
            <select id="shp-item" value={f.item_type} disabled={mode !== 'new'} onChange={e => set('item_type', e.target.value as FormState['item_type'])}>
              <option value="">선택</option>
              {SHIPPING_ITEM_TYPES.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
            </select>
            {mode === 'edit' && <p className="shp-hint">항목은 수발신번호와 묶여 있어 바꿀 수 없습니다</p>}
            <E k="item_type" />
          </div>
          <div className="shp-f">
            <label htmlFor="shp-date">신청일자</label>
            <input id="shp-date" type="date" value={f.requested_on} onChange={e => set('requested_on', e.target.value)} />
            <p className="shp-hint">발송할 날짜</p>
          </div>
          <div className="shp-f"><label>사용금액</label><input className="num" value={target ? target.amount : 0} disabled readOnly /></div>

          <div className="shp-f">
            <label className="req">수발형태</label>
            <div className="shp-radios" role="radiogroup" aria-label="수발형태">
              {SHIPPING_DIRECTIONS.map(o => (
                <label key={o.code}><input type="radio" name="shp-direction" checked={f.direction === o.code} onChange={() => set('direction', o.code)} /> {o.label}</label>
              ))}
            </div>
            <E k="direction" />
          </div>
          <div className="shp-f">
            <label>단위</label>
            <div className="shp-radios" role="radiogroup" aria-label="단위">
              {SHIPPING_UNITS.map(o => (
                <label key={o.code}><input type="radio" name="shp-unit" checked={f.unit === o.code} onChange={() => set('unit', o.code)} /> {o.label}</label>
              ))}
            </div>
          </div>
          <div className="shp-f">
            <label className="req" htmlFor="shp-qty">수량</label>
            <input id="shp-qty" inputMode="numeric" value={f.quantity} onChange={e => set('quantity', e.target.value)} placeholder="숫자만" />
            <E k="quantity" />
          </div>

          <div className="shp-f"><label htmlFor="shp-contents">내용물</label><input id="shp-contents" value={f.contents} onChange={e => set('contents', e.target.value)} /></div>
          <div className="shp-f"><label>수발신번호</label><input value={target ? target.shipping_no : ''} placeholder="등록 시 자동 부여" disabled readOnly /></div>
          <div className="shp-f"><label htmlFor="shp-track">운송장번호</label><input id="shp-track" value={f.tracking_no} onChange={e => set('tracking_no', e.target.value)} placeholder="수령 건만 입력" /></div>

          <div className="shp-f">
            <label className="req">지역</label>
            <div className="shp-radios" role="radiogroup" aria-label="지역">
              {SHIPPING_REGIONS.map(o => (
                <label key={o.code}><input type="radio" name="shp-region" checked={f.region === o.code} onChange={() => set('region', o.code)} /> {o.label}</label>
              ))}
            </div>
            <E k="region" />
          </div>
          <div className="shp-f"><label>무게(g)</label><input className="num" value={target ? target.weight_g : 0} disabled readOnly /></div>
          <div className="shp-f"><label htmlFor="shp-note">비고</label><input id="shp-note" value={f.note} onChange={e => set('note', e.target.value)} /></div>
        </div>

        <h3 className="shp-h">발신처</h3>
        <div className="shp-grid">
          <div className="shp-f shp-span3">
            <label className="req">회사</label>{/* ← [2026-12-02 필수 4칸] 필수 표시 */}
            <div className="shp-radios" role="radiogroup" aria-label="발신처 회사">
              {SHIPPING_SENDER_PRESETS.map(p => (
                <label key={p.key}><input type="radio" name="shp-sender" checked={f.senderKey === p.key} onChange={() => pickSender(p.key)} /> {p.company}</label>
              ))}
              <label><input type="radio" name="shp-sender" checked={f.senderKey === SHIPPING_SENDER_CUSTOM} onChange={() => pickSender(SHIPPING_SENDER_CUSTOM)} /> 직접 입력</label>
              <input className="shp-inline" aria-label="발신처 회사명" value={f.sender_company} disabled={f.senderKey !== SHIPPING_SENDER_CUSTOM}
                onChange={e => set('sender_company', e.target.value)} placeholder="회사명" />
            </div>
            <E k="sender_company" />{/* ← [2026-12-02 필수 4칸] '직접 입력'을 고르고 회사명을 비운 경우 */}
          </div>
          <div className="shp-f">
            <label className="req" htmlFor="shp-sname">담당자</label>
            <input id="shp-sname" value={f.sender_name} onChange={e => set('sender_name', e.target.value)} placeholder="직책 없이 성함만" />
            <E k="sender_name" />
          </div>
          <div className="shp-f">
            <label className="req" htmlFor="shp-sphone">전화번호</label>
            <input id="shp-sphone" type="tel" inputMode="tel" autoComplete="off" value={f.sender_phone} onChange={onPhone('sender_phone')} onFocus={() => setPhoneFocus('sender_phone')} onBlur={onPhoneBlur('sender_phone')} placeholder="번호만 입력 (예: 01012345678)" />{/* ← [2026-11-19] 하이픈 자동 */}
            <E k="sender_phone" />
            <PhoneHint k="sender_phone" />{/* ← [2026-11-19 입력 칸 안내] */}
          </div>
          <div />
        </div>
        {/* ← [2026-11-19 주소 검색] 우편번호 + [주소 검색] + 주소 + 상세주소 */}
        <AddressRow side="sender" zip={f.sender_zip} addr1={f.sender_addr1} addr2={f.sender_addr2} detailRef={detailRef.sender} disabled={ro || busy}
          error={errors.sender_addr1}   /* ← [2026-12-02 필수 4칸] 발신처 주소 오류 문구 */
          onSearch={() => setAddrSide('sender')} onAddr1={v => onAddr1('sender', v)} onAddr2={v => set('sender_addr2', v)} />

        <h3 className="shp-h">수신처</h3>
        <div className="shp-grid">
          {/* ← [2026-12-02 필수 4칸] 수신처 회사: 필수 표시 · 입력 예시 · 오류 문구 · 안내문 */}
          <div className="shp-f">
            <label className="req" htmlFor="shp-rco">회사</label>
            <input id="shp-rco" value={f.receiver_company} onChange={e => set('receiver_company', e.target.value)} placeholder={SHIPPING_RECEIVER_COMPANY_PLACEHOLDER} />
            <E k="receiver_company" />
            <p className="shp-hint">{SHIPPING_RECEIVER_COMPANY_HINT}</p>
          </div>
          <div className="shp-f">
            <label className="req" htmlFor="shp-rname">담당자</label>
            <input id="shp-rname" value={f.receiver_name} onChange={e => set('receiver_name', e.target.value)} placeholder="직책 없이 성함만" />
            <E k="receiver_name" />
          </div>
          <div className="shp-f">
            <label className="req" htmlFor="shp-rphone">전화번호</label>
            <input id="shp-rphone" type="tel" inputMode="tel" autoComplete="off" value={f.receiver_phone} onChange={onPhone('receiver_phone')} onFocus={() => setPhoneFocus('receiver_phone')} onBlur={onPhoneBlur('receiver_phone')} placeholder="번호만 입력 (예: 01012345678)" />{/* ← [2026-11-19] 하이픈 자동 */}
            <E k="receiver_phone" />
            <PhoneHint k="receiver_phone" />{/* ← [2026-11-19 입력 칸 안내] */}
          </div>
        </div>
        {/* ← [2026-11-19 주소 검색] */}
        <AddressRow side="receiver" zip={f.receiver_zip} addr1={f.receiver_addr1} addr2={f.receiver_addr2} detailRef={detailRef.receiver} disabled={ro || busy}
          error={errors.receiver_addr1}   /* ← [2026-12-02 필수 4칸] 수신처 주소 오류 문구 */
          onSearch={() => setAddrSide('receiver')} onAddr1={v => onAddr1('receiver', v)} onAddr2={v => set('receiver_addr2', v)} />
        <p className="shp-hint">[주소 검색]으로 고르면 우편번호와 주소가 채워집니다. 해외 주소처럼 검색되지 않으면 주소 칸에 직접 입력할 수 있습니다.</p>
      </fieldset>

      {addrSide && (
        <AddressSearchModal
          label={addrSide === 'sender' ? '발신처' : '수신처'}
          onPick={d => onAddrPicked(addrSide, d)}
          onClose={() => setAddrSide(null)}
        />
      )}

      <aside className="shp-guide" aria-label="참고사항">
        <h3>참고사항</h3>
        {SHIPPING_GUIDE.map(g => (
          <div key={g.title} className="shp-guide-blk">
            <b>{g.title}</b>
            <ul>
              {g.lines.map((l, i) => <li key={i} className={`${l.strong ? 'strong' : ''} ${l.warn ? 'warn' : ''}`}>{l.text}</li>)}
            </ul>
          </div>
        ))}
      </aside>
    </section>
  )
}

// ─────────────────────────────────────────────────────────────
// [2026-11-19 주소 검색] 주소 줄 · 주소 검색 창
// ─────────────────────────────────────────────────────────────
/** 우편번호(읽기 전용) + [주소 검색] + 주소(직접 수정 가능 · 필수) + 상세주소 */
function AddressRow({ side, zip, addr1, addr2, detailRef, disabled, error, onSearch, onAddr1, onAddr2 }: {   // ← [2026-12-02 필수 4칸] error
  side: 'sender' | 'receiver'; zip: string; addr1: string; addr2: string
  detailRef: React.RefObject<HTMLInputElement>; disabled: boolean
  error?: string                                                     // ← [2026-12-02 필수 4칸] 주소(기본주소) 칸 오류 문구
  onSearch: () => void; onAddr1: (v: string) => void; onAddr2: (v: string) => void
}) {
  const id = side === 'sender' ? 'shp-s' : 'shp-r'
  return (
    <div className="shp-addr">
      <div className="shp-f shp-addr-zip">
        <label htmlFor={`${id}zip`}>우편번호</label>
        <div className="shp-addr-zipbox">
          <input id={`${id}zip`} value={zip} readOnly tabIndex={-1} placeholder="검색 시 자동" />
          <button type="button" className="shp-btn shp-btn-search" onClick={onSearch} disabled={disabled}>주소 검색</button>
        </div>
      </div>
      <div className="shp-f shp-addr-main">
        <label className="req" htmlFor={`${id}addr1`}>주소</label>{/* ← [2026-12-02 필수 4칸] 필수 표시 */}
        <input id={`${id}addr1`} value={addr1} onChange={e => onAddr1(e.target.value)} placeholder="[주소 검색]으로 선택하거나 직접 입력" />
        {error ? <p className="shp-err">{error}</p> : null}{/* ← [2026-12-02 필수 4칸] */}
      </div>
      <div className="shp-f shp-addr-detail">
        <label htmlFor={`${id}addr2`}>상세주소</label>
        <input id={`${id}addr2`} ref={detailRef} value={addr2} onChange={e => onAddr2(e.target.value)} placeholder="동·호수, 층 등" />
      </div>
    </div>
  )
}

/** 주소 검색 창 — 안쪽은 카카오(다음) 우편번호 서비스 화면(iframe). 우리가 정하는 것은 창 크기·제목·닫기뿐이다 */
function AddressSearchModal({ label, onPick, onClose }: {
  label: string; onPick: (d: KakaoPostcodeData) => void; onClose: () => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const pickRef = useRef(onPick); pickRef.current = onPick

  useEffect(() => {
    let alive = true
    loadKakaoPostcode()
      .then(() => {
        if (!alive || !boxRef.current) return
        embedKakaoPostcode(boxRef.current, d => pickRef.current(d))
        setState('ready')
      })
      .catch(() => { if (alive) setState('error') })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="shp-modal-dim" onClick={onClose}>
      <div className="shp-modal" role="dialog" aria-modal="true" aria-label={`${label} 주소 검색`} onClick={e => e.stopPropagation()}>
        <div className="shp-modal-head">
          <b>주소 검색</b><span>{label}</span>
          <button type="button" className="shp-btn shp-btn-sm shp-right" onClick={onClose}>닫기</button>
        </div>
        <div className="shp-modal-body">
          {state === 'loading' && <div className="shp-modal-skel" aria-busy="true"><div className="sk-block" /><div className="sk-block" /><div className="sk-block" /></div>}
          {state === 'error' && (
            <div className="shp-modal-err">
              <p>주소 검색을 불러오지 못했습니다.</p>
              <p>인터넷 연결을 확인하거나, 창을 닫고 주소 칸에 직접 입력해 주세요.</p>
              <button type="button" className="shp-btn" onClick={onClose}>닫고 직접 입력</button>
            </div>
          )}
          <div ref={boxRef} className="shp-modal-embed" style={{ display: state === 'ready' ? 'block' : 'none' }} />
        </div>
      </div>
    </div>,
    document.body,
  )
}

// ─────────────────────────────────────────────────────────────
// 3. 운송내역서 인쇄 — A4 가로, 1건당 1장
// ─────────────────────────────────────────────────────────────
const L = SHIPPING_LABEL_LAYOUT

/** 라벨 1장 — 화면 미리보기와 인쇄가 같은 컴포넌트를 쓴다(mm 단위) */
function LabelSheet({ r }: { r: ShippingRecord }) {
  const block = (title: string, addr: string, company: string, name: string, phone: string) => (
    <>
      <div>{title}</div>
      <div>{addr}</div>
      <div>{company}</div>
      <div>{name}</div>
      <div>{phone}</div>
    </>
  )
  return (
    <div className="shp-sheet" style={{ width: `${L.pageWidthMm}mm`, height: `${L.pageHeightMm}mm`, fontSize: `${L.fontPt}pt`, ['--shp-pitch' as any]: `${L.linePitchMm}mm` }}>
      <div className="shp-sheet-blk" style={{ left: `${L.senderLeftMm}mm`, top: `${L.senderTopMm}mm`, width: `${L.numberLeftMm - L.senderLeftMm - 3}mm` }}>
        {block('보내는 사람', joinAddress(r.sender_addr1, r.sender_addr2), r.sender_company, r.sender_name, displayKoreanPhone(r.sender_phone))}{/* ← [2026-11-19 표기 설계] */}
      </div>
      <div className="shp-sheet-blk" style={{ left: `${L.numberLeftMm}mm`, top: `${L.numberTopMm}mm` }}>{r.shipping_no}</div>
      <div className="shp-sheet-blk" style={{ left: `${L.receiverLeftMm}mm`, top: `${L.receiverTopMm}mm`, width: `${L.pageWidthMm - L.receiverLeftMm - 5}mm` }}>
        {block('받는 사람', joinAddress(r.receiver_addr1, r.receiver_addr2), r.receiver_company, r.receiver_name, displayKoreanPhone(r.receiver_phone))}{/* ← [2026-11-19 표기 설계] */}
      </div>
    </div>
  )
}

function PrintView({ rows, loadErr, onRetry, selected, onSelect }: {
  rows: ShippingRecord[] | null; loadErr: string | null; onRetry: () => void
  selected: string[]; onSelect: (ids: string[]) => void
}) {
  const picked = useMemo(() => (rows ?? []).filter(r => selected.includes(r.id)), [rows, selected])
  const allOn = !!rows && rows.length > 0 && picked.length === rows.length

  const toggle = (id: string) => onSelect(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id])

  /** 인쇄하는 동안만 A4 가로·여백 0 을 건다 — @page 를 CSS 파일에 두면 SPACE 다른 화면 인쇄까지 가로가 된다 */
  const print = () => {
    if (picked.length === 0) return
    const style = document.createElement('style')
    style.textContent = '@page { size: A4 landscape; margin: 0; }'
    document.head.appendChild(style)
    document.documentElement.classList.add('shp-printing')
    const cleanup = () => {
      document.documentElement.classList.remove('shp-printing')
      style.remove()
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.print()
  }

  return (
    <section className="shp-card">
      <div className="shp-bar">
        <h2>운송내역서 인쇄</h2>
        <span className="shp-sub">A4 가로 · 1건당 1장</span>
        <button type="button" className="shp-btn shp-btn-primary shp-right" onClick={print} disabled={picked.length === 0}>
          인쇄{picked.length > 0 ? ` (${picked.length}건)` : ''}
        </button>
      </div>

      {loadErr ? <LoadError msg={loadErr} onRetry={onRetry} />
        : rows === null ? <SkeletonRows />
        : rows.length === 0 ? <div className="shp-empty"><p>등록한 운송내역서가 없습니다.</p></div>
        : (
          <>
            <div className="shp-scroll">
              <table className="shp-table">
                <thead>
                  <tr>
                    <th className="chk"><input type="checkbox" aria-label="전체 선택" checked={allOn} onChange={() => onSelect(allOn ? [] : rows.map(r => r.id))} /></th>
                    <th>수발신번호</th><th>항목</th><th>수신처</th><th>수신인</th><th>신청일자</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.id} className={selected.includes(r.id) ? 'sel' : ''} onClick={() => toggle(r.id)}>
                      <td className="chk"><input type="checkbox" aria-label={`${r.shipping_no} 선택`} checked={selected.includes(r.id)} onChange={() => toggle(r.id)} onClick={e => e.stopPropagation()} /></td>
                      <td>{r.shipping_no}</td><td>{itemTypeLabel(r.item_type)}</td><td>{r.receiver_company}</td><td>{r.receiver_name}</td><td>{r.requested_on}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="shp-h">미리보기</h3>
            {picked.length === 0 ? <p className="shp-note">인쇄할 건을 선택하면 라벨이 보입니다.</p> : (
              <div className="shp-preview">
                {picked.map(r => <div key={r.id} className="shp-preview-crop"><LabelSheet r={r} /></div>)}
              </div>
            )}
            <p className="shp-note">미리보기는 실제 크기이며 종이 위쪽만 보여줍니다. 글자 위치·크기는 그룹웨어 인쇄 서식과 같습니다.</p>
          </>
        )}

      {createPortal(<div className="shp-print-root">{picked.map(r => <LabelSheet key={r.id} r={r} />)}</div>, document.body)}
    </section>
  )
}

// ─────────────────────────────────────────────────────────────
// 4. 운송내역서(관리자) — 전체 건 검색 · 엑셀다운로드
// ─────────────────────────────────────────────────────────────
function AdminView({ onError, onNotice, onRowsChanged }: {
  onError: (m: string) => void
  onNotice: (m: string) => void                              // ← [2026-11-30 발송 상태] 처리 결과 안내
  onRowsChanged: (rows: ShippingRecord[]) => void            // ← [2026-11-30 발송 상태] 바뀐 행을 본인 목록에도 반영
}) {
  const today = todayStr()
  const [filter, setFilter] = useState<ShippingAdminFilter>({ projectNo: '', userName: '', itemType: '', direction: '', trackingNo: '', from: today, to: today, sent: '' })   // ← [2026-11-30 퀵 필터] sent
  const [applied, setApplied] = useState<ShippingAdminFilter>(filter)   // 마지막으로 검색한 조건 (엑셀 파일명 · 재조회 · 퀵 필터 강조)
  const [rows, setRows] = useState<ShippingRecord[] | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState<number>(SHIPPING_ADMIN_PAGE_SIZES[0])   // ← [2026-11-30] 기본 50건 (10·20·50 → 50·100)
  const [exporting, setExporting] = useState(false)
  const [detail, setDetail] = useState<{ id: string; n: number } | null>(null)   // ← [2026-11-30 발송 상태] 행 대신 id — 처리 뒤 바뀐 행을 목록에서 다시 읽는다
  const [sel, setSel] = useState<string[]>([])                                   // ← [2026-11-30 발송 상태] 선택한 건 (현재 페이지)
  const [busy, setBusy] = useState(false)                                        // ← [2026-11-30 발송 상태] 발송 처리 · 운송장번호 저장 중
  const [revert, setRevert] = useState<{ ids: string[]; fromDetail: boolean } | null>(null)   // ← [2026-11-30 발송 상태] 되돌리기 확인 창
  const detailDirty = useRef(false)                                              // ← [2026-11-30 발송 상태] 상세 창에서 발송 상태를 바꿨는지

  const search = useCallback(async (f: ShippingAdminFilter) => {
    setRows(null); setLoadErr(null); setPage(1); setApplied(f); setDetail(null); setSel([]); detailDirty.current = false   // ← [2026-11-30] 선택 초기화
    try {
      setRows(await fetchAllShipping(f))
    } catch (e) {
      setLoadErr(errText(e))
    }
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { search(filter) }, [])

  const setK = <K extends keyof ShippingAdminFilter>(k: K, v: ShippingAdminFilter[K]) => setFilter(prev => ({ ...prev, [k]: v }))
  /** [2026-11-30 퀵 필터] 누르면 조건을 바꾸고 바로 조회 — 상세 검색 칸에 적어 둔 값은 그대로 함께 적용된다 */
  const quick = (patch: Partial<ShippingAdminFilter>) => { const next = { ...filter, ...patch }; setFilter(next); search(next) }
  const period = shippingPeriodOf(applied.from, applied.to, today)

  const total = rows?.length ?? 0
  const unsent = (rows ?? []).filter(r => !isShippingSent(r)).length   // ← [2026-11-30 발송 상태] 조회된 건 중 미발송
  const pages = Math.max(1, Math.ceil(total / size))
  const view = (rows ?? []).slice((page - 1) * size, page * size)
  const goPage = (p: number) => { setPage(p); setSel([]) }             // ← [2026-11-30 발송 상태] 페이지를 옮기면 선택 해제(보이지 않는 건이 처리되지 않게)
  const allOn = view.length > 0 && view.every(r => sel.includes(r.id))
  const toggle = (id: string) => setSel(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))

  /** [2026-11-30 발송 상태] RPC 응답 행을 목록에 반영 (낙관적 갱신 없음) */
  const applyRows = (updated: ShippingRecord[]) => {
    setRows(prev => (prev ? prev.map(x => updated.find(u => u.id === x.id) ?? x) : prev))
    onRowsChanged(updated)
  }

  /** [2026-11-30 발송 상태] 발송 완료 처리 / 미발송으로 되돌리기 */
  const doSent = async (ids: string[], sent: boolean, fromDetail: boolean) => {
    if (busy || ids.length === 0) return
    setBusy(true)
    try {
      const updated = await setShippingSent(ids, sent)
      applyRows(updated)
      onNotice(sent ? `${updated.length}건 발송 완료 처리됨` : `${updated.length}건 미발송으로 되돌림`)
      setRevert(null)
      if (fromDetail) detailDirty.current = true
      else { setSel([]); if (applied.sent) search(applied) }   // 상태 필터가 걸려 있으면 조건에서 벗어난 건이 빠지도록 다시 조회
    } catch (e) {
      onError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  /** [2026-11-30 발송 상태] 운송장번호 저장 (상세 창) */
  const doTracking = async (id: string, value: string) => {
    if (busy) return
    setBusy(true)
    try {
      const row = await setShippingTracking(id, value)
      applyRows([row])
      onNotice(`${row.shipping_no} 운송장번호 저장됨`)
    } catch (e) {
      onError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const detailRow = detail ? (rows ?? []).find(r => r.id === detail.id) ?? null : null
  const closeDetail = () => {
    setDetail(null)
    if (detailDirty.current && applied.sent) search(applied)   // 상세 창에서 상태를 바꿨고 상태 필터가 걸려 있으면 다시 조회
  }

  const exportExcel = async () => {
    if (!rows || rows.length === 0 || exporting) return
    setExporting(true)
    try {
      const label = applied.from && applied.to ? (applied.from === applied.to ? applied.from : `${applied.from}_${applied.to}`) : today
      await downloadShippingExcel(rows, label)
    } catch (e) {
      onError(errText(e))
    } finally {
      setExporting(false)
    }
  }

  const cells = (r: ShippingRecord, n: number): (string | number)[] => [
    n, r.user_name, r.employee_no, r.shipping_no, r.receiver_company, r.receiver_name, displayKoreanPhone(r.receiver_phone),   // ← [2026-11-19 표기 설계]
    joinAddress(r.receiver_addr1, r.receiver_addr2), directionLabel(r.direction), itemTypeLabel(r.item_type), unitLabel(r.unit),
    r.contents, r.quantity, r.sender_company, r.sender_name, displayKoreanPhone(r.sender_phone), joinAddress(r.sender_addr1, r.sender_addr2),   // ← [2026-11-19 표기 설계]
    r.requested_on, regionLabel(r.region), r.amount, r.weight_g, r.tracking_no, r.project_no, billableMark(r.billable),
  ]
  const LONG = [7, 11, 16]         // 주소·내용물 — 말줄임
  const NUM = [12, 19, 20]         // 수량·사용금액·무게 — 오른쪽 정렬

  return (
    <section className="shp-card">
      <div className="shp-bar">
        <h2>운송내역서(관리자)</h2>
        <span className="shp-sub">전 직원 등록 건</span>
      </div>

      {/* ← [2026-11-30 퀵 필터] 기간(신청일자) × 발송 상태 — 누르면 바로 조회 */}
      <div className="shp-quick" role="group" aria-label="빠른 조회">
        <span className="shp-quick-l">기간</span>
        {SHIPPING_PERIODS.map(o => (
          <button type="button" key={o.code} className={period === o.code ? 'on' : ''} aria-pressed={period === o.code}
            onClick={() => quick(shippingPeriodRange(o.code, today))}>{o.label}</button>
        ))}
        <span className="shp-quick-sep" aria-hidden="true" />
        <span className="shp-quick-l">상태</span>
        {SHIPPING_SENT_FILTERS.map(o => (
          <button type="button" key={o.code || 'all'} className={applied.sent === o.code ? 'on' : ''} aria-pressed={applied.sent === o.code}
            onClick={() => quick({ sent: o.code })}>{o.label}</button>
        ))}
      </div>

      <form className="shp-filter" onSubmit={e => { e.preventDefault(); search(filter) }}>
        <div className="shp-f"><label htmlFor="shp-a-proj">프로젝트번호</label><input id="shp-a-proj" value={filter.projectNo} onChange={e => setK('projectNo', e.target.value)} /></div>
        <div className="shp-f"><label htmlFor="shp-a-emp">사원명</label><input id="shp-a-emp" value={filter.userName} onChange={e => setK('userName', e.target.value)} /></div>
        <div className="shp-f">
          <label htmlFor="shp-a-item">항목</label>
          <select id="shp-a-item" value={filter.itemType} onChange={e => setK('itemType', e.target.value as ShippingAdminFilter['itemType'])}>
            <option value="">전체</option>
            {SHIPPING_ITEM_TYPES.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
          </select>
        </div>
        <div className="shp-f">
          <label htmlFor="shp-a-dir">수발형태</label>
          <select id="shp-a-dir" value={filter.direction} onChange={e => setK('direction', e.target.value as ShippingAdminFilter['direction'])}>
            <option value="">전체</option>
            {SHIPPING_DIRECTIONS.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
          </select>
        </div>
        <div className="shp-f"><label htmlFor="shp-a-track">운송장번호</label><input id="shp-a-track" value={filter.trackingNo} onChange={e => setK('trackingNo', e.target.value)} /></div>
        <div className="shp-f">
          <label htmlFor="shp-a-from">조회기간 (신청일자)</label>
          <div className="shp-range">
            <input id="shp-a-from" type="date" aria-label="시작일" value={filter.from} onChange={e => setK('from', e.target.value)} />
            <span>~</span>
            <input type="date" aria-label="종료일" value={filter.to} onChange={e => setK('to', e.target.value)} />
          </div>
        </div>
        <div className="shp-filter-act">
          <button type="submit" className="shp-btn shp-btn-primary">검색</button>
          <button type="button" className="shp-btn" onClick={exportExcel} disabled={!rows || rows.length === 0 || exporting}>{exporting ? '만드는 중…' : '엑셀다운로드'}</button>
        </div>
      </form>

      {loadErr ? <LoadError msg={loadErr} onRetry={() => search(applied)} />
        : rows === null ? <SkeletonRows rows={6} />
        : rows.length === 0 ? <div className="shp-empty"><p>조건에 맞는 운송내역서가 없습니다.</p></div>
        : (
          <>
            {/* ← [2026-11-30 발송 상태] 건수(미발송 포함) + 선택 건 일괄 처리 */}
            <div className="shp-bulk">
              <p className="shp-count">조회 {total}건 · 미발송 {unsent}건 · 줄을 누르면 상세 내역이 열립니다 · 엑셀은 조회된 전체 건이 내려받아집니다</p>
              <div className="shp-actions">
                <button type="button" className="shp-btn shp-btn-primary" onClick={() => doSent(sel, true, false)} disabled={sel.length === 0 || busy}>
                  발송 완료 처리{sel.length > 0 ? ` (${sel.length}건)` : ''}
                </button>
                <button type="button" className="shp-btn" onClick={() => setRevert({ ids: sel, fromDetail: false })} disabled={sel.length === 0 || busy}>미발송으로 되돌리기</button>
              </div>
            </div>
            <div className="shp-scroll">
              <table className="shp-table shp-table-admin">
                <thead>
                  <tr>
                    {/* ← [2026-11-30 발송 상태] 맨 앞 선택 칸 · 발송 상태, 맨 끝 발송 일시 */}
                    <th className="chk"><input type="checkbox" aria-label="현재 페이지 전체 선택" checked={allOn} onChange={() => setSel(allOn ? [] : view.map(r => r.id))} /></th>
                    <th>발송 상태</th>
                    {SHIPPING_ADMIN_COLUMNS.map(c => <th key={c}>{c}</th>)}
                    <th>발송 일시</th>
                  </tr>
                </thead>
                <tbody>
                  {view.map((r, i) => (
                    // ← [2026-11-19 관리자 상세] 줄 클릭 · Enter/Space → 상세 창
                    <tr key={r.id} className={`shp-row-click ${sel.includes(r.id) ? 'sel' : ''}`} tabIndex={0} aria-label={`${r.shipping_no} 상세 보기`}
                      onClick={() => setDetail({ id: r.id, n: (page - 1) * size + i + 1 })}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetail({ id: r.id, n: (page - 1) * size + i + 1 }) } }}>
                      {/* ← [2026-11-30 발송 상태] 선택 칸은 상세 창을 열지 않는다(클릭·키 입력 전파 차단) */}
                      <td className="chk" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
                        <input type="checkbox" aria-label={`${r.shipping_no} 선택`} checked={sel.includes(r.id)} onChange={() => toggle(r.id)} />
                      </td>
                      <td><SentBadge r={r} /></td>
                      {cells(r, (page - 1) * size + i + 1).map((v, ci) => (
                        <td key={ci} className={`${LONG.includes(ci) ? 'long' : ''} ${NUM.includes(ci) ? 'num' : ''}`} title={LONG.includes(ci) ? String(v) : undefined}>{v}</td>
                      ))}
                      <td>{shippingSentStamp(r) || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="shp-pager">
              <button type="button" className="shp-btn shp-btn-sm" onClick={() => goPage(1)} disabled={page === 1} aria-label="첫 페이지">«</button>
              <button type="button" className="shp-btn shp-btn-sm" onClick={() => goPage(Math.max(1, page - 1))} disabled={page === 1} aria-label="이전 페이지">‹</button>
              <span>{page} / {pages}</span>
              <button type="button" className="shp-btn shp-btn-sm" onClick={() => goPage(Math.min(pages, page + 1))} disabled={page === pages} aria-label="다음 페이지">›</button>
              <button type="button" className="shp-btn shp-btn-sm" onClick={() => goPage(pages)} disabled={page === pages} aria-label="마지막 페이지">»</button>
              <select aria-label="페이지당 건수" value={size} onChange={e => { setSize(Number(e.target.value)); goPage(1) }}>
                {SHIPPING_ADMIN_PAGE_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </>
        )}
      {/* ← [2026-11-19 관리자 상세] · [2026-11-30 발송 상태] 발송 처리 · 운송장번호 입력 */}
      {detail && detailRow && (
        <AdminDetailModal r={detailRow} n={detail.n} busy={busy} escBlocked={!!revert} onClose={closeDetail}
          onSent={(sent) => (sent ? doSent([detailRow.id], true, true) : setRevert({ ids: [detailRow.id], fromDetail: true }))}
          onTracking={(v) => doTracking(detailRow.id, v)} />
      )}
      {/* ← [2026-11-30 발송 상태] 되돌리기 확인 */}
      {revert && (
        <ConfirmDialog
          title="미발송으로 되돌릴까요?"
          message={<>선택한 {revert.ids.length}건의 발송 완료 표시와 발송 일시를 지웁니다.<br />되돌린 건은 등록자가 등록 당일에 한해 다시 수정·삭제할 수 있습니다. 운송장번호는 그대로 남습니다.</>}
          confirmLabel="되돌리기"
          variant="warn"
          loading={busy}
          onConfirm={() => doSent(revert.ids, false, revert.fromDetail)}
          onClose={() => { if (!busy) setRevert(null) }}
        />
      )}
    </section>
  )
}

// ─────────────────────────────────────────────────────────────
// [2026-11-19 관리자 상세] 운송내역서 1건 상세 창 — 읽기 전용
// ─────────────────────────────────────────────────────────────
/** 값이 비면 '-' */
const dash = (v: string | number | null | undefined) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v))

function AdminDetailModal({ r, n, busy, escBlocked, onClose, onSent, onTracking }: {
  r: ShippingRecord; n: number; onClose: () => void
  busy: boolean; escBlocked: boolean                       // ← [2026-11-30 발송 상태] 처리 중 · 확인 창이 떠 있는 동안 Esc 무시
  onSent: (sent: boolean) => void; onTracking: (v: string) => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  // ← [2026-11-30 발송 상태] 창이 열려 있는 동안 부모가 다시 그려져도(처리 중 표시 등) 초점이 [닫기]로 튀지 않게 — 열 때 한 번만 초점 이동, 최신 값은 ref 로 읽는다
  const closeFn = useRef(onClose); closeFn.current = onClose
  const escOff = useRef(escBlocked); escOff.current = escBlocked
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null      // 창을 연 줄 — 닫으면 그 줄로 돌아간다
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !escOff.current) closeFn.current() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [])

  // ── [2026-11-30 발송 상태] 운송장번호 입력 — 저장된 값이 바뀌면(저장 응답) 칸도 그 값으로 맞춘다 ──
  const sent = isShippingSent(r)
  const [track, setTrack] = useState(r.tracking_no)
  useEffect(() => { setTrack(r.tracking_no) }, [r.tracking_no])
  const trackDirty = track.trim() !== r.tracking_no
  const saveTrack = () => { if (!busy && sent && trackDirty) onTracking(track.trim()) }

  const stamp = (ts: string) => (ts ? `${tsDate(ts)} ${tsTime(ts)}` : '-')
  const edited = !!r.updated_at && stamp(r.updated_at) !== stamp(r.created_at)
  const L = SHIPPING_FIELD_LABELS

  /** 발신처·수신처 한 칸 */
  const Party = ({ title, company, name, phone, zip, addr1, addr2 }: { title: string; company: string; name: string; phone: string; zip: string; addr1: string; addr2: string }) => (
    <div className="shp-dt-party">
      <h4>{title}</h4>
      <p className="shp-dt-who"><b>{dash(name)}</b><span>{dash(company)}</span></p>
      <dl>
        <div><dt>전화번호</dt><dd>{dash(phone)}</dd></div>
        <div><dt>주소</dt><dd>{zip ? <span className="shp-dt-zip">{zip}</span> : null}{dash(`${addr1} ${addr2}`.trim())}</dd></div>
      </dl>
    </div>
  )

  return createPortal(
    <div className="shp-modal-dim" onClick={onClose}>
      <div className="shp-modal shp-modal-detail" role="dialog" aria-modal="true" aria-label={`${r.shipping_no} 상세 내역`} onClick={e => e.stopPropagation()}>
        <div className="shp-modal-head">
          <b className="shp-dt-no">{r.shipping_no}</b>
          <span className="shp-dt-tags">
            <span className="shp-dt-tag">{itemTypeLabel(r.item_type)}</span>
            <span className="shp-dt-tag">{directionLabel(r.direction)}</span>
          </span>
          <button type="button" ref={closeRef} className="shp-btn shp-btn-sm shp-right" onClick={onClose}>닫기</button>
        </div>

        {/* ← [2026-11-30 발송 상태] 라벨 + 발송 일시·처리자 + 이 건만 처리하는 버튼 */}
        <div className={`shp-dt-sent ${sent ? 'sent' : ''}`}>
          <SentBadge r={r} />
          <span className="shp-dt-sent-info">{sent ? `${shippingSentStamp(r)}${r.sent_by_name ? ` · ${r.sent_by_name} 처리` : ''}` : '아직 발송 완료 처리되지 않았습니다'}</span>
          <button type="button" className={`shp-btn shp-btn-sm shp-right ${sent ? '' : 'shp-btn-primary'}`} onClick={() => onSent(!sent)} disabled={busy}>
            {sent ? '미발송으로 되돌리기' : '발송 완료 처리'}
          </button>
        </div>

        <div className="shp-dt-scroll">
          <dl className="shp-dt-grid">
            <div><dt>순번</dt><dd>{n}</dd></div>
            <div><dt>사원명</dt><dd>{dash(r.user_name)}</dd></div>
            <div><dt>사원ID</dt><dd>{dash(r.employee_no)}</dd></div>
            <div><dt>프로젝트 번호</dt><dd>{dash(r.project_no)}</dd></div>
            <div><dt>{L.billable}</dt><dd>{billableMark(r.billable)}</dd></div>
            <div><dt>{L.requested_on}</dt><dd>{dash(r.requested_on)}</dd></div>
            <div><dt>{L.unit}</dt><dd>{dash(unitLabel(r.unit))}</dd></div>
            <div><dt>{L.quantity}</dt><dd>{r.quantity}</dd></div>
            <div><dt>{L.region}</dt><dd>{regionLabel(r.region)}</dd></div>
            <div><dt>사용금액</dt><dd>{r.amount.toLocaleString('ko-KR')}</dd></div>
            <div><dt>무게(g)</dt><dd>{r.weight_g.toLocaleString('ko-KR')}</dd></div>
            {/* ← [2026-11-30 발송 상태] 운송장번호 — 발송 완료 건은 여기서 입력·저장, 미발송 건은 값만 보여준다 */}
            <div className="wide shp-dt-track">
              <dt>{L.tracking_no}</dt>
              <dd>
                {sent ? (
                  <>
                    <input aria-label="운송장번호" value={track} onChange={e => setTrack(e.target.value)} readOnly={busy} placeholder="운송장번호 입력"   /* 저장 중에는 읽기 전용 — disabled 로 두면 초점을 잃는다 */
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveTrack() } }} />
                    <button type="button" className="shp-btn shp-btn-sm" onClick={saveTrack} disabled={busy || !trackDirty}>저장</button>
                  </>
                ) : (
                  <>{dash(r.tracking_no)}<span className="shp-dt-track-hint">발송 완료 처리 후 입력할 수 있습니다</span></>
                )}
              </dd>
            </div>
            <div className="wide"><dt>{L.contents}</dt><dd>{dash(r.contents)}</dd></div>
            <div className="wide"><dt>{L.note}</dt><dd>{dash(r.note)}</dd></div>
          </dl>

          {/* ← [2026-11-19 표기 설계] 전화번호는 displayKoreanPhone 경유 */}
          <div className="shp-dt-parties">
            <Party title="발신처" company={r.sender_company} name={r.sender_name} phone={displayKoreanPhone(r.sender_phone)} zip={r.sender_zip ?? ''} addr1={r.sender_addr1} addr2={r.sender_addr2} />
            <div className="shp-dt-arrow" aria-hidden="true">→</div>
            <Party title="수신처" company={r.receiver_company} name={r.receiver_name} phone={displayKoreanPhone(r.receiver_phone)} zip={r.receiver_zip ?? ''} addr1={r.receiver_addr1} addr2={r.receiver_addr2} />
          </div>

          <p className="shp-dt-foot">등록 {stamp(r.created_at)}{edited ? ` · 수정 ${stamp(r.updated_at)}` : ''}</p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
