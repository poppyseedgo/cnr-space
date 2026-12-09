#!/usr/bin/env python3
"""⚠ LOCAL_ONLY — 체크인 후 '시작 전' 취소 허용(20261209) 로컬 시뮬. 운영 실행 금지.

운영 현재 상태 = 스텁(_sim_booking_guard/LOCAL_ONLY__00_stub_prod.sql) + 20261017(예약 쓰기 가드).
그 위에 저장소의 20261209 마이그레이션/롤백 파일을 수정 없이 그대로 적용해
적용 전 → 적용 후 → 재실행(멱등) → 롤백 → 재적용 5단계에서 통과/차단이 기대와 일치하는지 본다.

PostgREST 와 같은 방식: authenticator 로 접속 → 트랜잭션 안에서 SET LOCAL ROLE + request.jwt.claims.
각 테스트는 독립 트랜잭션에서 실행 후 ROLLBACK. SQL 은 프론트(api.ts)·Edge(auto-cancel-bookings)가
실제로 보내는 SET 목록·필터 그대로 (20261017 시뮬 러너에서 옮김).

실행 (로컬 PostgreSQL, trust 인증, 포트 5544, 슈퍼유저 postgres):
  initdb -D /tmp/pgsim -A trust -U postgres && pg_ctl -D /tmp/pgsim -o "-p 5544" -w start
  python3 LOCAL_ONLY__run_checkin_cancel_sim.py ../_sim_booking_guard/LOCAL_ONLY__00_stub_prod.sql \\
      ../20261017_booking_write_guard.sql ../20261209_checkin_cancel_before_start.sql ../_rollback_20261209_checkin_cancel_before_start.sql
"""
import json, subprocess, sys

PORT = "5544"
STUB, GUARD, MIG, ROLLBACK = sys.argv[1:5]
DB = "ck1"

U1 = "11111111-1111-1111-1111-111111111111"   # 예약자
U2 = "22222222-2222-2222-2222-222222222222"   # 참석자
U3 = "33333333-3333-3333-3333-333333333333"   # 외부인
A1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"   # 관리자
ACTORS = {
    "U1(예약자)":   ("authenticated", {"sub": U1, "email": "u1@cnrres.com", "role": "authenticated"}),
    "U2(참석자)":   ("authenticated", {"sub": U2, "email": "u2@cnrres.com", "role": "authenticated"}),
    "U3(외부인)":   ("authenticated", {"sub": U3, "email": "u3@cnrres.com", "role": "authenticated"}),
    "A1(관리자)":   ("authenticated", {"sub": A1, "email": "a1@cnrres.com", "role": "authenticated"}),
    "service_role": ("service_role",  {"role": "service_role"}),
    "postgres":     (None, None),
}
OK = ("OK",)
def RET(s):   return ("RET", s)
def BLOCK(s): return ("BLOCK", s)

# 픽스처 — postgres 로 직접 넣는다(과거 시작 예약은 일반 경로로 못 만든다). 방·시간이 겹치지 않게.
#   F1 시작 5분 전 · 체크인 완료            F2 시작 5분 후(진행 중) · 체크인 완료
#   F3 시작 5분 전 · 미체크인               F4 조기반납 완료
#   F5 시작 5분 전 · 체크인 완료 · 참석자 U2  F6 시작 12분 후 · 미체크인(노쇼 대상)
def fx(id_, room, start, end, checked, early="false"):
    return (f"INSERT INTO bookings (id, room_id, title, memo, start_at, end_at, user_id, user_email, user_name, user_dept, "
            f"checked_in, auto_cancelled, cancelled_by, early_ended, status) VALUES "
            f"('{id_}', {room}, 't', '', now()+interval '{start}', now()+interval '{end}', '{U1}', 'u1@cnrres.com', 'n', 'd', "
            f"{checked}, false, NULL, {early}, 'confirmed');")
FIXTURES = "\n".join([
    # 스텁의 방 1~7 은 '지금' 전후로 예약이 이미 차 있다 — 겹침 제약(bookings_no_overlap)을 피하려고 시뮬 전용 방 11~16 을 쓴다
    # 과거 시작 픽스처(F2·F4·F6)를 넣는 동안만 '과거 예약 생성 금지' 트리거를 끈다 (픽스처 직후 다시 켠다 — 테스트 중에는 운영과 동일)
    "ALTER TABLE public.bookings DISABLE TRIGGER trg_prevent_past_booking;",
    "INSERT INTO public.rooms VALUES (11,'시뮬11',false),(12,'시뮬12',false),(13,'시뮬13',false),(14,'시뮬14',false),(15,'시뮬15',false),(16,'시뮬16',false);",
    fx("F1", 11, "5 minutes",   "65 minutes", "true"),
    fx("F2", 12, "-5 minutes",  "55 minutes", "true"),
    fx("F3", 13, "5 minutes",   "65 minutes", "false"),
    fx("F4", 14, "-30 minutes", "-10 minutes", "true", "true"),
    fx("F5", 15, "5 minutes",   "65 minutes", "true"),
    fx("F6", 16, "-12 minutes", "48 minutes", "false"),
    "INSERT INTO booking_attendees (booking_id, email, name) VALUES ('F5', 'u2@cnrres.com', 'U2');",
    "ALTER TABLE public.bookings ENABLE TRIGGER trg_prevent_past_booking;",
    # [B] 챗봇 지식 갱신 블록 검증용 최소 스텁 — 운영 2026-12-09 실측 문구 그대로
    "CREATE TABLE public.kb_chunks (id text PRIMARY KEY, content text, updated_at timestamptz DEFAULT now());",
    "INSERT INTO public.kb_chunks (id, content) VALUES ('ga-2-2-3', '체크인은 회의 시작 5분 전부터 시작 후 10분까지 총 15분간 가능하며, 예약자와 참석자 모두 체크인할 수 있습니다. 시작 후 5분에 노쇼(자동취소) 경고가 표시되고, 시작 후 10분까지 체크인하지 않으면 예약이 자동 취소되어 회의실이 반납되며 노쇼자로 등록되어 이용에 제한이 있을 수 있습니다. 예: 10:00 회의는 09:55부터 체크인 가능, 10:10에 자동 취소.');",
])

SHOW = " RETURNING checked_in::text || '/' || status || '/' || coalesce(cancelled_by,'-')"
CANCEL = ("UPDATE bookings SET status='cancelled', auto_cancelled=true, cancelled_by='user', cancelled_by_user_id='{u}' "
          "WHERE id = '{b}' AND cancelled_by IS NULL AND status IN ('confirmed','pending')" + SHOW)                      # api.cancelBooking
FORCE  = "UPDATE bookings SET status='cancelled', auto_cancelled=true, cancelled_by='admin', cancelled_by_user_id='{u}' WHERE id = '{b}'" + SHOW   # api.adminForceCancel
DEPART = "UPDATE bookings SET status='cancelled', auto_cancelled=true, cancelled_by='departed' WHERE id = '{b}'" + SHOW  # process_departure 가 쓰는 표식
NOSHOW = "UPDATE bookings SET auto_cancelled=true, cancelled_by='system' WHERE id = '{b}'"                               # auto-cancel-bookings (cron 직접 UPDATE)
SYSCXL = "UPDATE bookings SET status='cancelled', auto_cancelled=true, cancelled_by='system' WHERE id = '{b}'"
EXTEND = "UPDATE bookings SET title='수정', end_at = end_at + interval '30 minutes', status='confirmed' WHERE id = '{b}'" + SHOW  # 예약 변경(종료 연장)
CHECKIN = "UPDATE bookings SET checked_in = true WHERE id = '{b}'" + SHOW                                               # App.tsx checkIn

# (이름, 주체, SQL, 적용 전 기대, 적용 후 기대)
T = [
 ("시작 전 체크인 건 — 예약자 취소",            "U1(예약자)",   CANCEL.format(b="F1", u=U1), BLOCK("BLOCKED"), RET("false/cancelled/user")),
 ("시작 전 체크인 건 — 참석자 취소",            "U2(참석자)",   CANCEL.format(b="F5", u=U2), BLOCK("BLOCKED"), RET("false/cancelled/user")),
 ("시작 전 체크인 건 — 관리자 강제취소",        "A1(관리자)",   FORCE.format(b="F1", u=A1),  BLOCK("BLOCKED"), RET("false/cancelled/admin")),
 ("시작 전 체크인 건 — 퇴사 처리 취소",         "service_role", DEPART.format(b="F1"),       BLOCK("BLOCKED"), RET("false/cancelled/departed")),
 ("시작 전 체크인 건 — 외부인 취소",            "U3(외부인)",   CANCEL.format(b="F1", u=U3), BLOCK("BLOCKED"), BLOCK("NOT_PARTICIPANT")),
 ("시작 전 체크인 건 — 예약 변경(종료 연장)",   "U1(예약자)",   EXTEND.format(b="F1"),       RET("true/confirmed/-"), RET("true/confirmed/-")),
 ("시작 전 체크인 건 — 노쇼 전환(cron)",        "service_role", NOSHOW.format(b="F1"),       BLOCK("BLOCKED"), BLOCK("BLOCKED")),
 ("시작 전 체크인 건 — 시스템 표식 취소",       "service_role", SYSCXL.format(b="F1"),       BLOCK("BLOCKED"), BLOCK("BLOCKED")),
 ("시작 전 체크인 건 — 취소 아닌 상태 변경",    "A1(관리자)",   "UPDATE bookings SET status='pending' WHERE id='F1'", BLOCK("BLOCKED"), BLOCK("BLOCKED")),
 ("진행 중 체크인 건 — 예약자 취소",            "U1(예약자)",   CANCEL.format(b="F2", u=U1), BLOCK("BLOCKED"), BLOCK("BLOCKED")),
 ("진행 중 체크인 건 — 관리자 강제취소",        "A1(관리자)",   FORCE.format(b="F2", u=A1),  BLOCK("BLOCKED"), BLOCK("BLOCKED")),
 ("진행 중 체크인 건 — SQL Editor 수동 취소",   "postgres",     FORCE.format(b="F2", u=A1),  RET("true/cancelled/admin"), RET("true/cancelled/admin")),
 ("조기반납 건 — 예약자 취소",                  "U1(예약자)",   CANCEL.format(b="F4", u=U1), BLOCK("BLOCKED"), BLOCK("BLOCKED")),
 ("미체크인 건 — 예약자 취소(기존 경로)",       "U1(예약자)",   CANCEL.format(b="F3", u=U1), RET("false/cancelled/user"), RET("false/cancelled/user")),
 ("미체크인 건 — 체크인(기존 경로)",            "U1(예약자)",   CHECKIN.format(b="F3"),      RET("true/confirmed/-"), RET("true/confirmed/-")),
 ("노쇼 판정 — 시작 12분 경과 미체크인",        "U1(예약자)",   "SELECT 'n=' || mark_noshow('F6')", RET("n=1"), RET("n=1")),
 ("노쇼 판정 — 시작 전 미체크인은 거부",        "U1(예약자)",   "SELECT 'n=' || mark_noshow('F3')", RET("n=0"), RET("n=0")),
 ("노쇼 판정 — 시작 전 체크인 건은 대상 아님",  "U1(예약자)",   "SELECT 'n=' || mark_noshow('F1')", RET("n=0"), RET("n=0")),
 ("챗봇 지식 — 체크인 정책 문구",               "postgres",     "SELECT CASE WHEN content LIKE '%시작 10분 전부터%총 20분간%09:50%' THEN 'kb=new' WHEN content LIKE '%시작 5분 전부터%총 15분간%09:55%' THEN 'kb=old' ELSE 'kb=?' END FROM kb_chunks WHERE id='ga-2-2-3'", RET("kb=old"), RET("kb=new")),
]

def psql(db, sql, user="postgres"):
    p = subprocess.run(["psql", "-h", "127.0.0.1", "-p", PORT, "-U", user, "-d", db, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-f", "-"],
                       input=sql, capture_output=True, text=True)
    return p.returncode, p.stdout, p.stderr

def run_test(db, actor, sql):
    role, claims = ACTORS[actor]
    if role is None:
        rc, out, err = psql(db, f"BEGIN;\n\\echo ---S---\n{sql};\n\\echo ---E---\nROLLBACK;\n", "postgres")
    else:
        cj = json.dumps(claims).replace("'", "''")
        rc, out, err = psql(db, (f"BEGIN;\nSET LOCAL ROLE {role};\nSELECT set_config('request.jwt.claims', '{cj}', true) IS NOT NULL;\n"
                                 f"\\echo ---S---\n{sql};\n\\echo ---E---\nROLLBACK;\n"), "authenticator")
    body = out.split("---S---")[-1].split("---E---")[0].strip() if "---S---" in out else ""
    errline = next((l for l in err.splitlines() if "ERROR:" in l), "")
    return rc, body, errline

def judge(expect, rc, body, errline):
    if expect[0] == "BLOCK":
        return (rc != 0 and expect[1] in errline), (errline or f"(오류 없음) {body}")
    if rc != 0:
        return False, errline
    if expect[0] == "RET":
        return (expect[1] in body), body
    return True, body

def run_suite(which, label):
    idx = 3 if which == "pre" else 4
    fails = 0
    for t in T:
        rc, body, errline = run_test(DB, t[1], t[2])
        ok, detail = judge(t[idx], rc, body, errline)
        if not ok:
            fails += 1
            print(f"    FAIL [{t[1]}] {t[0]} — 기대 {t[idx]} / 실제: {detail[:170]}")
    n_block = sum(1 for t in T if t[idx][0] == "BLOCK")
    print(f"  {label}: {len(T) - fails}/{len(T)} 일치 (통과 기대 {len(T) - n_block} · 차단 기대 {n_block})" + ("" if fails == 0 else f"  ← FAIL {fails}"))
    return fails

def apply(path, label):
    p = subprocess.run(["psql", "-h", "127.0.0.1", "-p", PORT, "-U", "postgres", "-d", DB, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-f", path],
                       capture_output=True, text=True)
    errs = [l for l in p.stderr.splitlines() if "ERROR" in l]
    last = [l for l in p.stdout.splitlines() if "|" in l or l in ("t", "f")][-1:] or ["(확인 행 없음)"]
    print(f"  {label}: rc={p.returncode} 확인행={last[0]}" + (f" 오류={errs[0][:200]}" if errs else ""))
    return p.returncode

psql("postgres", f"DROP DATABASE IF EXISTS {DB};"); psql("postgres", f"CREATE DATABASE {DB};")
rc, out, err = psql(DB, open(STUB).read())
if rc != 0: print("스텁 적용 실패:", err[:500]); sys.exit(2)
total = apply(GUARD, "운영 상태 맞춤(20261017 예약 쓰기 가드)")
rc, out, err = psql(DB, FIXTURES)
if rc != 0: print("픽스처 실패:", err[:500]); sys.exit(2)

print("[1] 적용 전(운영 현재 상태) — 체크인 건 취소가 시각 무관 전부 막히는지")
total += run_suite("pre", "적용 전")
print("[2] 20261209 적용 후")
total += apply(MIG, "마이그레이션 적용"); total += run_suite("post", "적용 후")
print("[3] 재실행(멱등)")
total += apply(MIG, "마이그레이션 재실행"); total += run_suite("post", "재실행 후")
print("[4] 롤백 → 적용 전 동작으로 복귀하는지")
total += apply(ROLLBACK, "롤백 적용"); total += run_suite("pre", "롤백 후")
print("[5] 롤백 뒤 재적용")
total += apply(MIG, "마이그레이션 재적용"); total += run_suite("post", "재적용 후")
print(f"총 불일치: {total}")
sys.exit(0 if total == 0 else 1)
