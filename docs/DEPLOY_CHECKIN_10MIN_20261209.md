# 체크인 10분 전 확대 · 정각 알림 2종 · 체크인 후 시작 전 취소 — 운영 배포 기록 (2026-12-09)

고지 지시: "운영시간 규칙 무관하게 지금 배포 시작 (점심시간)". PR #23 → main `3fbc8a30930b6f490e10736a577579cf2b73ff77`.

## 배포 순서와 시각 (KST)

| 순서 | 대상 | 시각 | 결과 |
|---|---|---|---|
| 1 | 화면 — PR #23 병합 → Cloudflare Pages | 12:23 병합 · 12:25 배포 완료 | `space.cnrres.com/guide/` 에서 "시작 10분전 · 오전 09:50 · 체크인 가능 시간 20분" 확인 |
| 2 | DB — `20261209_checkin_cancel_before_start.sql` | 12:24 | MCP apply_migration (이력 `20261209032448`). 함수 본문 md5 `98d8cf75…` = 저장소 파일과 일치 |
| 3 | Edge — `send-notification` v123 → **v124** | 12:40 | 헬스 체크: 없는 타입 호출 → 400 `지원하지 않는 type` (정상 부팅) |
| 4 | Edge — `checkin-reminder` v55 → **v56** | 12:40 | 12:41 cron 응답에 새 집계 키(`before_10` · `start_unchecked` · `start_checked`) |

순서를 지킨 이유: 메일 함수가 화면보다 먼저 나가면 "메일은 왔는데 버튼이 안 눌린다". `checkin-reminder` 가 `send-notification` 보다 먼저 나가면 신규 타입이 400.

## 운영 실트래픽 확인

| 시각 | 사건 | 기록 |
|---|---|---|
| 12:50:03 | 13:00 예약의 10분 전 체크인 요청 (`checkin_before_5`) | cron `before_10: 1` · 메일 4통 sent · 인앱 제목 "회의 10분 전 — 체크인해 주세요" |
| 13:00:04 | 같은 예약이 시작 전에 체크인됨 → 회의 시작 알림 (`meeting_started`) | cron `start_checked: 1` · 메일 4통 sent · 인앱 제목 "회의가 시작되었습니다" |

정각 미체크인 분기(`checkin_at_start`)는 이 시점까지 실트래픽이 없었다 — 로컬 시뮬(실물 코드, 12시나리오)로만 확인된 상태.

## Edge 함수 배포 방식 — 커밋 고정 불러오기 (고지 확정)

`send-notification` 은 본문 + `_shared` 가 약 20만 자라 MCP `deploy_edge_function` 에 본문을 직접 실어 보낼 수 없다
(2026-11-23 이후 고지 PC 에서 CLI 배포 불가). 그래서 진입 파일을 아래 한 줄 로더로 배포했다.

```ts
import 'https://raw.githubusercontent.com/poppyseedgo/cnr-space/3fbc8a30930b6f490e10736a577579cf2b73ff77/supabase/functions/send-notification/index.ts'
```

- 배포(번들) 시점에 그 커밋의 `index.ts` 와 상대 경로 `../_shared/*.ts` 가 통째로 묶인다. 커밋 SHA 는 내용이 바뀌지 않는다.
- 배포 전에 raw 주소의 6개 파일이 저장소 작업본과 md5 일치함을 확인했다.
- **Supabase 화면·`get_edge_function` 에는 이 한 줄 로더만 보인다.** 원본은 저장소다. "배포본 = 저장소" 대조는 로더의 SHA 로 한다.
- `checkin-reminder` 도 같은 방식 (`…/3fbc8a3…/supabase/functions/checkin-reminder/index.ts`).
- 두 함수 모두 `verify_jwt: false` 유지.

### 되돌리기

| 대상 | 방법 |
|---|---|
| Edge 2종 | 로더의 SHA 를 직전 배포 커밋 `5aa74316664d6b234b9e4350429661dc10825356` 로 바꿔 재배포. **순서: checkin-reminder 먼저 → send-notification** (배포 때의 역순) |
| DB | `_rollback_20261209_checkin_cancel_before_start.sql` (본문 = 적용 전 운영 함수와 md5 `06f90c09…` 일치) |
| 화면 | PR #23 revert 병합. 화면을 되돌릴 때는 Edge 를 먼저 되돌릴 것 (메일이 화면보다 앞서지 않게) |

### 다음 배포 때

- CLI 로 배포하면(`supabase functions deploy … --no-verify-jwt`) 로더가 일반 배포본으로 자연히 교체된다.
- 로더 방식으로 다시 배포하려면 SHA 만 새 main 커밋으로 바꾼다.
- 병합 시 함수까지 자동 배포하는 GitHub Actions 는 아직 없다 (Supabase 액세스 토큰을 저장소 시크릿에 등록해야 함 — 미결).

## 함께 반영된 것

- 체크인 요청 메일 배너의 `{NOSHOW_TIME}` 글자 노출 수정 (v124 부터 시각으로 치환)
- GA 가이드 챗봇 지식 `kb_chunks` `ga-2-2-3` 문구 갱신

## 남은 것

- 미병합 PR #16(에메랄드 기한초과)은 main 을 다시 받아야 한다 (`notification-types.ts` · `notificationCatalog.ts` · `send-notification/index.ts` 상단 변경 이력 충돌 가능)
- 이용 가이드 Figma 원본(`ao8W27NmGnKynW8WyyCQ3z`)과 Notion GA 가이드의 체크인 정책 문구는 미수정
- 열어 둔 탭은 새로고침 전까지 기존 5분 규칙으로 동작
