// ⚠ LOCAL_ONLY — 가짜 API (메모리). 규칙은 20261025_shipping_sent.sql · 20261026_shipping_required.sql 과 같은 순서로 흉내 낸다. 실제 DB 검증은 _sim__required_result_20261202.txt
//   [2026-12-02 신규 등록 종료] 20261027_shipping_registration_close.sql 흉내 추가 — 주소 뒤 ?admin=1(관리자) · ?open=1(종료 전) · ?statefail=1(상태 조회 실패) · ?slow=1(상태 응답 지연) · ?empty=1(내 건 없음)
//   [2026-12-02] _sim_shipping_20261130 하네스 복사본 + 등록(createShipping) 지원 · 입력값 검증(shipping_fill 과 같은 목록·순서) · 수신처 회사가 빈 기존 건 1개(r61)
import type { ShippingRecord, ShippingPayload, ShippingAdminFilter } from '../../../../src/types/shipping'
import { todayStr, addDays } from '../../../../src/utils/time'
const T = todayStr()
const Q = new URLSearchParams(location.search)
const admin = Q.get('admin') === '1'
const serverClosed = Q.get('open') !== '1'                    // 서버의 종료 스위치(shipping_registration_state 안의 값)
const canRegisterNow = () => !serverClosed || admin           // = (NOT closed) OR has_admin_role('shipping')
let seq = 0
function mk(owner: string, name: string, day: number, sentAt: string | null): ShippingRecord {
  seq++
  const d = addDays(T, day)
  return {
    id: 'r' + seq, shipping_no: `택배-${d.replace(/-/g, '')}-${String(seq).padStart(3, '0')}`, item_type: 'parcel', issued_on: d, seq,
    user_id: owner, user_name: name, user_email: '', employee_no: 'E' + (1000 + seq), project_no: '24-046', billable: true, requested_on: d, amount: 0,
    direction: seq % 5 === 0 ? 'receive' : 'send', unit: 'box', quantity: 1, contents: '검체 키트', tracking_no: '', region: 'seoul', weight_g: 0, note: '',
    sender_company: '씨엔알리서치(본사)', sender_name: name, sender_phone: '01012345678', sender_addr1: '서울특별시 강남구 역삼로 412', sender_addr2: '',
    receiver_company: '예시병원 ' + seq, receiver_name: '수신인', receiver_phone: '0212345678', receiver_addr1: '서울특별시 예시구 테스트로 ' + seq, receiver_addr2: '',
    sender_zip: '06199', receiver_zip: '', sent_at: sentAt, sent_by: sentAt ? 'adm' : null, sent_by_name: sentAt ? '관리자' : '',
    created_at: d + 'T01:00:00+00:00', updated_at: d + 'T01:00:00+00:00', deleted_at: null,
  }
}
const db: ShippingRecord[] = []
db.push(mk('u1', '홍길동', 0, null))                                  // r1 내 건 · 오늘 · 미발송
db.push(mk('u1', '홍길동', 0, T + 'T05:12:00+00:00'))                 // r2 내 건 · 오늘 · 발송완료(14:12 KST)
db.push(mk('u1', '홍길동', -1, null))                                 // r3 내 건 · 어제 · 미발송
for (let i = 0; i < 9; i++) db.push(mk('u2', '김직원', 0, null))      // 오늘 타인 9건
for (let i = 0; i < 6; i++) db.push(mk('u3', '이직원', -1, i < 4 ? addDays(T, -1) + 'T05:05:00+00:00' : null))   // 어제 6건(4건 발송)
for (let i = 0; i < 10; i++) db.push(mk('u2', '김직원', -4, addDays(T, -4) + 'T05:20:00+00:00'))                // 4일 전 10건(발송)
for (let i = 0; i < 32; i++) db.push(mk('u3', '이직원', -12, i % 8 === 0 ? null : addDays(T, -12) + 'T05:20:00+00:00'))   // 12일 전 32건
db.push({ ...mk('u1', '홍길동', 0, null), receiver_company: '' })   // r61 내 건 · 오늘 · 미발송 · 수신처 회사 공란(필수 검증 이전에 등록된 건)
export const __rows = () => db
const wait = () => new Promise(r => setTimeout(r, 30))
const alive = () => db.filter(r => !r.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.id < b.id ? -1 : 1))
export async function fetchMyShipping(uid: string) { await wait(); return Q.get('empty') === '1' ? [] : alive().filter(r => r.user_id === uid).map(r => ({ ...r })) }
export async function fetchAllShipping(f: ShippingAdminFilter) {
  await wait()
  return alive().filter(r => (!f.from || r.requested_on >= f.from) && (!f.to || r.requested_on <= f.to)
    && (f.sent === '' || (f.sent === 'sent') === !!r.sent_at) && (!f.userName.trim() || r.user_name.includes(f.userName.trim()))
    && (!f.trackingNo.trim() || r.tracking_no.includes(f.trackingNo.trim()))).map(r => ({ ...r }))
}
/** shipping_fill(20261026 적용본)과 같은 목록·순서 — 필수 텍스트 9칸 → 청구여부 → 항목 → 수발형태 → 지역 → 수량 */
function fill(p: ShippingPayload) {
  for (const k of ['project_no', 'sender_company', 'sender_name', 'sender_phone', 'sender_addr1', 'receiver_company', 'receiver_name', 'receiver_phone', 'receiver_addr1'] as const)
    if (String((p as any)[k] ?? '').trim() === '') throw new Error('REQUIRED:' + k)
  if (typeof p.billable !== 'boolean') throw new Error('REQUIRED:billable')
  if (!p.item_type) throw new Error('REQUIRED:item_type')
  if (!p.direction) throw new Error('REQUIRED:direction')
  if (!p.region) throw new Error('REQUIRED:region')
  if (String(p.quantity ?? '').trim() === '') throw new Error('REQUIRED:quantity')
  if (!/^[1-9][0-9]{0,5}$/.test(String(p.quantity).trim())) throw new Error('INVALID:quantity')
}
const trimAll = (p: ShippingPayload) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]))
export async function createShipping(p: ShippingPayload): Promise<ShippingRecord> {
  await wait()
  if (!canRegisterNow()) throw new Error('REGISTRATION_CLOSED 신규 등록이 종료되었습니다. 새로고침 후 안내를 확인해 주세요.')   // shipping_create: 입력값 검증보다 먼저
  fill(p)
  const base = mk('u1', '홍길동', 0, null)
  const row = { ...base, ...trimAll(p), quantity: Number(p.quantity), unit: p.unit || null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() } as ShippingRecord
  db.push(row); return { ...row }
}
export async function updateShipping(id: string, p: ShippingPayload) {
  await wait(); const r = db.find(x => x.id === id)!
  if (r.sent_at) throw new Error('SENT_LOCKED'); if (r.issued_on !== T) throw new Error('EDIT_WINDOW_CLOSED')
  fill(p)
  Object.assign(r, trimAll(p), { quantity: Number(p.quantity) }); return { ...r }
}
export async function deleteShipping(id: string) {
  await wait(); const r = db.find(x => x.id === id)!
  if (r.sent_at) throw new Error('SENT_LOCKED'); if (r.issued_on !== T) throw new Error('EDIT_WINDOW_CLOSED')
  r.deleted_at = new Date().toISOString()
}
export async function fetchShippingIsAdmin() { return admin }
export async function fetchShippingRegistrationState() {
  await new Promise(r => setTimeout(r, Q.get('slow') === '1' ? 600 : 30))
  if (Q.get('statefail') === '1') throw new Error('function public.shipping_registration_state() does not exist')
  return { closed: serverClosed, can_register: canRegisterNow() }
}
export async function setShippingSent(ids: string[], sent: boolean) {
  await wait(); if (!admin) throw new Error('NOT_SHIPPING_ADMIN'); if (!ids.length) throw new Error('INVALID:payload')
  for (const r of db) {
    if (!ids.includes(r.id) || r.deleted_at) continue
    if (sent && !r.sent_at) { r.sent_at = new Date().toISOString(); r.sent_by = 'adm'; r.sent_by_name = '관리자' }
    if (!sent && r.sent_at) { r.sent_at = null; r.sent_by = null; r.sent_by_name = '' }
  }
  return db.filter(r => ids.includes(r.id) && !r.deleted_at).map(r => ({ ...r }))
}
export async function setShippingTracking(id: string, v: string) {
  await wait(); if (!admin) throw new Error('NOT_SHIPPING_ADMIN'); const r = db.find(x => x.id === id)
  if (!r || r.deleted_at) throw new Error('NOT_FOUND'); if (!r.sent_at) throw new Error('NOT_SENT_YET')
  r.tracking_no = (v ?? '').trim(); return { ...r }
}
