// ⚠ LOCAL_ONLY — 운영 반영 파일 아님. 필수 4칸(발신처·수신처 회사·주소) 화면 확인. 하네스(http://localhost:5199, _sim_shipping_20261202/LOCAL_ONLY__harness) 필요
const { chromium } = require('/opt/npm-tools/node_modules/playwright')
const out = process.env.SHOTS_DIR || '/home/claude/scratch/shots'
const R = []; const ok = (n, c, extra = '') => { R.push(!!c); console.log((c ? 'PASS' : 'FAIL'), n, extra) }
;(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } })
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errs.push(m.text() + ' @' + m.location().url) })
  // 카카오 우편번호 스크립트 대역 — 외부 스크립트를 받지 않고, 고른 결과만 흉내 낸다(화면 코드는 실제 그대로)
  await page.addInitScript(() => { window.kakao = { Postcode: class { constructor(o) { this.o = o } embed() { window.__pick = d => this.o.oncomplete(d) } } } })
  const toast = () => page.locator('.shp-toast').innerText()
  const errTexts = () => page.locator('.shp-err').allInnerTexts()
  const title = () => page.locator('.shp-bar h2').innerText()
  const tops = ids => page.evaluate(a => a.map(i => Math.round(document.getElementById(i).getBoundingClientRect().top)), ids)
  const same = a => a.every(v => Math.abs(v - a[0]) <= 1)
  const submit = async (label = '등록') => { await page.click(`.shp-actions button:text-is("${label}")`); await page.waitForTimeout(150) }
  const fillBase = async () => {   // 새 필수 4칸 외의 필수값
    await page.fill('#shp-project', '24-046'); await page.check('input[name=shp-billable] >> nth=0'); await page.selectOption('#shp-item', 'parcel')
    await page.fill('#shp-qty', '1'); await page.check('input[name=shp-region] >> nth=0')
    await page.fill('#shp-sname', '홍길동'); await page.fill('#shp-sphone', '01012345678')
    await page.fill('#shp-rname', '김수신'); await page.fill('#shp-rphone', '0212345678')
  }
  const openNew = async () => { await page.goto('http://localhost:5199/'); await page.waitForSelector('.shp-table'); await page.click('.shp-bar button:text-is("등록하기")'); await page.waitForSelector('#shp-project') }

  // ── 신청 화면: 표시 ──
  await openNew()
  const req = await page.locator('.shp-f > label.req').allInnerTexts()
  ok('R1 필수 표시(*) 14칸 — 기존 10칸 + 발신처 회사·주소 + 수신처 회사·주소', req.join(',') === '프로젝트명,청구여부,항목,수발형태,수량,지역,회사,담당자,전화번호,주소,회사,담당자,전화번호,주소', req.join(','))
  const opt = await page.locator('.shp-f > label:not(.req)').allInnerTexts()
  ok('R2 필수 표시가 없는 칸은 그대로(상세주소·우편번호·내용물·단위·운송장번호·비고 등)', ['상세주소', '우편번호', '내용물', '단위', '운송장번호', '비고', '신청일자'].every(x => opt.includes(x)), opt.join(','))
  const hint = await page.locator('#shp-rco').evaluate(e => [e.placeholder, e.parentElement.querySelector('.shp-hint').innerText])
  ok('R3 수신처 회사: 입력 예시 + 안내문', hint[0] === '병원·기관·회사명' && hint[1].includes('주소 검색으로는 채워지지 않습니다') && hint[1].includes("'개인'"), hint.join(' / '))
  const t0 = [await tops(['shp-szip', 'shp-saddr1', 'shp-saddr2']), await tops(['shp-rzip', 'shp-raddr1', 'shp-raddr2'])]
  ok('R4 주소 줄 세 칸 높이 맞음(오류 없을 때)', same(t0[0]) && same(t0[1]), JSON.stringify(t0))

  // ── 수신처: 운영에서 나온 경우 재현 ──
  await fillBase(); const n0 = await page.evaluate(() => window.__rows().length)
  await submit()
  const e1 = await errTexts(); const tt1 = await toast()
  ok('R5 수신처 회사·주소를 비우고 등록 → 막힘, 상단 안내는 화면 순서상 첫 칸(수신처 회사), 칸 아래 오류 2곳', tt1 === '수신처 회사: 필수 항목입니다' && e1.length === 2 && e1.every(x => x === '필수 항목입니다') && await title() === '운송내역서 신청' && await page.evaluate(() => window.__rows().length) === n0, tt1 + ' | ' + e1.length)
  // 줄 전체가 내려간 만큼(= 위 회사 칸 오류 문구 높이)은 정상. 확인할 것은 세 칸이 서로 같은 높이인지 — 예전 정렬(아래 맞춤)이면 주소 오류 문구만큼 양옆 칸이 내려간다
  const t1 = await tops(['shp-rzip', 'shp-raddr1', 'shp-raddr2'])
  const errH = await page.evaluate(() => { const e = document.querySelector('#shp-rco ~ .shp-err'); const cs = getComputedStyle(e); return Math.round(e.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom)) })
  ok('R6 주소 칸 아래 오류 문구가 떠도 우편번호·주소·상세주소 세 칸 높이가 서로 같음(줄 이동 = 위 회사 칸 오류 문구 높이)', same(t1) && t1[0] - t0[1][0] === errH, JSON.stringify(t1) + ' 이동=' + (t1[0] - t0[1][0]) + ' 회사 오류 문구=' + errH)
  const st = await page.addStyleTag({ content: '.shp-addr{align-items:flex-end !important}' })
  const tOld = await tops(['shp-rzip', 'shp-raddr1', 'shp-raddr2']); await st.evaluate(e => e.remove())
  ok('R6b (대조) 예전 정렬값으로 되돌리면 어긋남 — 이 검사가 정렬 변경을 실제로 잡는지 확인', !same(tOld) && same(await tops(['shp-rzip', 'shp-raddr1', 'shp-raddr2'])), JSON.stringify(tOld))
  await page.screenshot({ path: out + '/r1_form_errors.png', fullPage: true })
  await page.click('.shp-addr >> nth=1 >> button:text-is("주소 검색")'); await page.waitForFunction(() => !!window.__pick)
  await page.evaluate(() => window.__pick({ zonecode: '03080', address: '서울 종로구 대학로 101', userSelectedType: 'R', roadAddress: '서울특별시 종로구 대학로 101', jibunAddress: '서울특별시 종로구 연건동 28', buildingName: '서울대학교병원' }))
  await page.waitForTimeout(100)
  const v2 = await page.evaluate(() => [document.getElementById('shp-rzip').value, document.getElementById('shp-raddr1').value, document.getElementById('shp-rco').value, document.activeElement.id])
  const e2 = await errTexts()
  ok('R7 주소 검색으로 고름 → 우편번호·주소 채움, 주소 오류 사라짐, 회사 칸은 자동으로 채워지지 않음(오류 유지), 초점은 상세주소', v2[0] === '03080' && v2[1] === '서울특별시 종로구 대학로 101 (서울대학교병원)' && v2[2] === '' && v2[3] === 'shp-raddr2' && e2.length === 1, JSON.stringify(v2) + ' err=' + e2.length)
  await submit(); const tt3 = await toast()
  ok('R8 주소만 검색하고 회사는 비운 채 등록(12/2 운영 사례) → 막힘', tt3 === '수신처 회사: 필수 항목입니다' && await title() === '운송내역서 신청' && await page.evaluate(() => window.__rows().length) === n0, tt3)
  await page.fill('#shp-rco', '   '); await submit()
  ok('R9 회사 칸에 공백만 → 막힘', await toast() === '수신처 회사: 필수 항목입니다' && (await errTexts()).length === 1)
  await page.fill('#shp-rco', '서울대학교병원')
  ok('R10 회사 칸을 채우면 오류 문구 사라짐', (await errTexts()).length === 0)
  await page.screenshot({ path: out + '/r2_form_filled.png', fullPage: true })
  await submit(); await page.waitForSelector('.shp-table'); const tt4 = await toast()
  const first = await page.locator('.shp-table tbody tr').first().locator('td').allInnerTexts()
  ok('R11 모두 채우고 등록 → 등록됨, 목록 맨 위에 수신처 표시', /^택배-\d{8}-\d{3} 등록됨$/.test(tt4) && first[4] === '서울대학교병원' && await page.evaluate(() => window.__rows().length) === n0 + 1, tt4 + ' | ' + first[4])

  // ── 발신처: '직접 입력' ──
  await openNew(); await fillBase(); await page.fill('#shp-rco', '예시병원'); await page.fill('#shp-raddr1', '서울특별시 예시구 테스트로 1')
  await page.check('input[name=shp-sender] >> nth=2'); await submit()
  const e5 = await errTexts(); const tt5 = await toast()
  ok("R12 발신처 '직접 입력'을 고르고 회사·주소 비움 → 막힘(발신처 회사가 먼저), 오류 2곳", tt5 === '발신처 회사: 필수 항목입니다' && e5.length === 2, tt5 + ' | ' + e5.length)
  await page.check('input[name=shp-sender] >> nth=0')
  const v6 = await page.evaluate(() => [document.querySelector('input[aria-label="발신처 회사명"]').value, document.getElementById('shp-saddr1').value, document.getElementById('shp-szip').value])
  ok('R13 본사로 다시 고르면 회사·주소·우편번호가 채워지고 오류 사라짐', v6.join('|') === '씨엔알리서치(본사)|서울특별시 강남구 역삼로 412|06199' && (await errTexts()).length === 0, v6.join('|'))
  await page.check('input[name=shp-sender] >> nth=2'); await page.fill('input[aria-label="발신처 회사명"]', '예시의원'); await submit()
  ok('R14 직접 입력: 회사만 채움 → 발신처 주소에서 막힘', await toast() === '발신처 주소: 필수 항목입니다' && (await errTexts()).length === 1)
  await page.fill('#shp-saddr1', '부산광역시 예시구 테스트로 2')
  ok('R15 주소를 직접 입력하면 오류 문구 사라짐', (await errTexts()).length === 0)
  await submit('계속등록'); await page.waitForTimeout(200); const tt7 = await toast()
  const v7 = await page.evaluate(() => [document.querySelector('input[aria-label="발신처 회사명"]').value, document.getElementById('shp-saddr1').value, document.getElementById('shp-rco').value, document.getElementById('shp-raddr1').value, document.getElementById('shp-project').value])
  ok('R16 계속등록 → 등록됨, 발신처(직접 입력 값)는 남고 나머지는 비움, 오류 없음(기존 동작)', /등록됨$/.test(tt7) && v7.join('|') === '예시의원|부산광역시 예시구 테스트로 2|||' && (await errTexts()).length === 0 && await title() === '운송내역서 신청', tt7 + ' | ' + v7.join('|'))

  // ── 수정: 수신처 회사가 비어 있는 기존 건 ──
  await page.goto('http://localhost:5199/'); await page.waitForSelector('.shp-table')
  const blankRow = page.locator('.shp-table tbody tr').filter({ has: page.locator('td:nth-child(5):text-is("")') }).filter({ hasText: '수정' })
  await blankRow.first().locator('.shp-link').click(); await page.waitForSelector('#shp-project')
  await page.fill('#shp-note', '비고만 수정'); await submit('저장')
  ok('R17 회사가 비어 있는 기존 건을 그대로 저장 → 막힘(수정할 때 채우게 됨)', await title() === '운송내역서 수정' && await toast() === '수신처 회사: 필수 항목입니다' && (await errTexts()).length === 1, await toast())
  await page.fill('#shp-rco', '예시병원'); await submit('저장'); await page.waitForSelector('.shp-table')
  ok('R18 채우고 저장 → 수정됨', / 수정됨$/.test(await toast()), await toast())

  // ── 열람(어제 건) · 서버 오류 문구 · 좁은 화면 ──
  await page.locator('.shp-table tbody tr').filter({ hasNotText: '수정' }).filter({ hasText: '미발송' }).first().locator('.shp-link').click(); await page.waitForSelector('#shp-project')
  ok('R19 열람 화면(당일 지난 건): 입력 잠김, 저장 버튼 없음, 오류 없음', await title() === '운송내역서 상세' && await page.locator('fieldset.shp-fs').evaluate(e => e.disabled) && await page.locator('.shp-actions button:text-is("저장")').count() === 0 && (await errTexts()).length === 0)
  const msgs = await page.evaluate(() => ['sender_company', 'sender_addr1', 'receiver_company', 'receiver_addr1'].map(k => window.__errMsg('REQUIRED:' + k)))
  ok('R20 서버가 막았을 때의 안내 문구(이전 화면이 캐시에 남은 경우)', msgs.join('|') === '발신처 회사은(는) 필수 항목입니다.|발신처 주소은(는) 필수 항목입니다.|수신처 회사은(는) 필수 항목입니다.|수신처 주소은(는) 필수 항목입니다.', msgs.join('|'))
  await page.setViewportSize({ width: 390, height: 900 }); await openNew(); await submit()
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok('R21 좁은 화면(390px): 오류가 떠 있어도 가로 넘침 없음', over <= 0, 'overflow=' + over)
  await page.screenshot({ path: out + '/r3_form_mobile.png', fullPage: true })
  ok('X1 콘솔·페이지 오류 없음', errs.length === 0, errs.join(' / '))
  console.log(`\n결과: ${R.filter(Boolean).length} / ${R.length} PASS`)
  await browser.close()
})().catch(e => { console.error(e); process.exit(1) })
