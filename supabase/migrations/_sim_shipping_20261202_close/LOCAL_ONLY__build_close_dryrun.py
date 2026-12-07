# ⚠ LOCAL_ONLY — 운영 반영 파일 아님. 20261027_shipping_registration_close.sql 을 "한 문장(DO 블록)" 으로 감싼 드라이런 SQL 을 만든다.
#   만들어진 SQL 은 마이그레이션 2회 실행(멱등) + 시나리오 검사 뒤 마지막에 반드시 예외를 던져 전체가 롤백된다(DB 에 남는 것 없음).
#   사용: python3 LOCAL_ONLY__build_close_dryrun.py ../20261027_shipping_registration_close.sql > LOCAL_ONLY__close_dryrun.sql
import re, sys
src = open(sys.argv[1], encoding='utf-8').read()
body = src.split('\nBEGIN;\n', 1)[1].rsplit('\nCOMMIT;', 1)[0]
# 달러 인용($tag$ … $tag$) 밖의 세미콜론에서만 문장을 자른다
stmts, buf, tag, i = [], [], None, 0
while i < len(body):
    m = re.match(r'\$[A-Za-z_]*\$', body[i:])
    if m:
        t = m.group(0)
        if tag is None: tag = t
        elif tag == t: tag = None
        buf.append(t); i += len(t); continue
    if tag is None and body.startswith('--', i):
        j = body.find('\n', i); j = len(body) if j < 0 else j
        buf.append(body[i:j]); i = j; continue
    ch = body[i]
    if ch == ';' and tag is None:
        s = ''.join(buf).strip()
        if s: stmts.append(s)
        buf = []
    else:
        buf.append(ch)
    i += 1
assert tag is None and not ''.join(buf).strip(), '문장 분리 실패'
run = '\n'.join(f"    EXECUTE $mig{n}${s}$mig{n}$;" for n, s in enumerate(stmts))
print(open(__file__.replace('LOCAL_ONLY__build_close_dryrun.py', 'LOCAL_ONLY__close_dryrun_template.sql'), encoding='utf-8').read()
      .replace('/*__MIGRATION__*/', run).replace('/*__N__*/', str(len(stmts))))
