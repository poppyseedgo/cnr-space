// ============================================================
// shipping.ts — 운송내역서 임시 등록 페이지(#shipping) 타입
// [2026-11-19] 신규 — DB public.shipping_records (20261023_shipping_temp.sql) 와 1:1 (snake_case)
// [2026-11-19 주소 검색] sender_zip / receiver_zip 추가 (20261024_shipping_zip.sql) — 저장 전용, 라벨·엑셀에는 내보내지 않는다
// [2026-12-02 신규 등록 종료] ShippingRegistrationState 추가 — DB shipping_registration_state() 응답(20261027_shipping_registration_close.sql)
// [2026-11-30 발송 상태] sent_at / sent_by / sent_by_name 추가 (20261025_shipping_sent.sql) — 관리자 RPC 만 쓴다. 관리자 검색 조건에 sent 추가
// ============================================================
import type { ShippingItemType, ShippingDirection, ShippingUnit, ShippingRegion, ShippingSentFilter } from '../data/shipping'   // ← [2026-11-30 발송 상태] ShippingSentFilter

/** DB 행 그대로 */
export interface ShippingRecord {
  id:               string
  shipping_no:      string             // 수발신번호 (DB 발급)
  item_type:        ShippingItemType
  issued_on:        string             // 등록일 (KST date) — 당일 수정 판정 기준
  seq:              number
  user_id:          string | null
  user_name:        string             // 등록 시점 스냅샷 (서버가 profiles 에서 채움)
  user_email:       string
  employee_no:      string             // 사번
  project_no:       string
  billable:         boolean
  requested_on:     string             // 신청일자 = 발송할 날짜 (KST date)
  amount:           number
  direction:        ShippingDirection
  unit:             ShippingUnit | null
  quantity:         number
  contents:         string
  tracking_no:      string
  region:           ShippingRegion
  weight_g:         number
  note:             string
  sender_company:   string
  sender_name:      string
  sender_phone:     string
  sender_addr1:     string
  sender_addr2:     string
  receiver_company: string
  receiver_name:    string
  receiver_phone:   string
  receiver_addr1:   string
  receiver_addr2:   string
  sender_zip:       string             // ← [2026-11-19 주소 검색] 우편번호 5자리 또는 '' (저장 전용)
  receiver_zip:     string             // ← [2026-11-19 주소 검색]
  sent_at:          string | null      // ← [2026-11-30 발송 상태] 발송 완료 처리 시각 (null = 미발송). 판정은 data/shipping isShippingSent
  sent_by:          string | null      // ← [2026-11-30 발송 상태] 처리한 관리자
  sent_by_name:     string             // ← [2026-11-30 발송 상태] 처리 시점 이름 스냅샷
  created_at:       string
  updated_at:       string
  deleted_at:       string | null
}

/** shipping_create / shipping_update 에 보내는 값 (등록자·번호는 서버가 채운다) */
export interface ShippingPayload {
  project_no:       string
  billable:         boolean | null     // null = 미선택 → 서버가 REQUIRED:billable
  item_type:        ShippingItemType | ''
  requested_on:     string
  direction:        ShippingDirection
  unit:             ShippingUnit | ''
  quantity:         string
  contents:         string
  tracking_no:      string
  region:           ShippingRegion | ''
  note:             string
  sender_company:   string
  sender_name:      string
  sender_phone:     string
  sender_addr1:     string
  sender_addr2:     string
  receiver_company: string
  receiver_name:    string
  receiver_phone:   string
  receiver_addr1:   string
  receiver_addr2:   string
  sender_zip:       string             // ← [2026-11-19 주소 검색] 우편번호 5자리 또는 '' (저장 전용)
  receiver_zip:     string             // ← [2026-11-19 주소 검색]
}

/** 관리자 화면 검색 조건 */
export interface ShippingAdminFilter {
  projectNo:  string
  userName:   string
  itemType:   ShippingItemType | ''
  direction:  ShippingDirection | ''
  trackingNo: string
  from:       string    // 조회기간 시작 (신청일자 기준, YYYY-MM-DD). '' = 제한 없음
  to:         string
  sent:       ShippingSentFilter   // ← [2026-11-30 발송 상태] '' 전체 · unsent 미발송 · sent 발송
}

/** [2026-12-02 신규 등록 종료] DB shipping_registration_state() 응답 — 판정은 DB 한 곳(SSOT), 화면은 이 값을 그대로 쓴다 */
export interface ShippingRegistrationState {
  closed:       boolean   // 신규 등록 종료 여부 (안내 배너 표시)
  can_register: boolean   // 지금 로그인한 사람이 새로 등록할 수 있는지 (종료 중에는 운송내역서 관리자만)
}
