// ⚠ LOCAL_ONLY — 운영 반영 파일 아님. 신규 등록 종료(그룹웨어 정상화 안내 · 등록 버튼 숨김) 화면 확인. 하네스(http://localhost:5199, _sim_shipping_20261202_close/LOCAL_ONLY__harness) 필요
const { chromium } = require('/opt/npm-tools/node_modules/playwright')
const out = process.env.SHOTS_DIR || '/home/claude/scratch/shots'
const R = []; const ok = (n, c, extra = '') => { R.push(!!c); console.log((c ? 'PASS' : 'FAIL'), n, extra) }
;(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errs.push(m.text() + ' @' + m.location().url) })
  const U = q => 'http://localhost:5199/' + q
  const toast = () => page.locator('.shp-toast').innerText()
  const title = () => page.locator('.shp-bar h2').innerText()
  const regBtns = () => page.locator('button:text-is("등록하기")').count()
  const banner = async () => (await page.locator('.shp-closed').count()) ? (await page.locator('.shp-closed').innerText()).replace(/\s*\n\s*/g, ' | ') : ''
  const chip = () => page.locator('.shp-chip').innerText()
  const settle = () => page.waitForTimeout(150)   // 상태 응답(30ms) 반영 대기
  const fillAll = async () => {
    await page.fill('#shp-project', '24-046'); await page.check('input[name=shp-billable] >> nth=0'); await page.selectOption('#shp-item', 'parcel')
    await page.fill('#shp-qty', '1'); await page.check('input[name=shp-region] >> nth=0')
    await page.fill('#shp-sname', '홍길동'); await page.fill('#shp-sphone', '01012345678')
    await page.fill('#shp-rco', '예시병원'); await page.fill('#shp-rname', '김수신'); await page.fill('#shp-rphone', '0212345678'); await page.fill('#shp-raddr1', '서울특별시 예시구 테스트로 1')
  }

  // ── 일반 직원 (종료 상태) ──
  await page.goto(U('')); await page.waitForSelector('.shp-table'); await settle()
  const b1 = await banner()
  ok('C1 일반 직원: 안내 배너(제목 + 2줄), 관리자용 줄 없음', b1 === '그룹웨어가 정상화되어 이 페이지의 신규 등록을 종료했습니다 | 운송내역서 신규 등록은 그룹웨어 [확장기능 > 운송내역서]에서 해 주세요. | 이 페이지에서는 이미 등록한 건의 조회·인쇄를 계속 할 수 있습니다.', b1)
  ok('C2 상단 칩 = 신규 등록 종료', await chip() === '신규 등록 종료', await chip())
  ok('C3 [등록하기] 버튼 없음', await regBtns() === 0)
  const acts = await page.locator('.shp-table tbody tr').evaluateAll(a => a.map(tr => [tr.querySelector('.shp-st').innerText, [...tr.querySelectorAll('td.act button')].map(b => b.innerText).join(',')].join(':')))
  ok('C4 기존 건 버튼은 그대로 — 오늘·미발송 = 인쇄·수정·삭제 / 발송완료·어제 = 인쇄만', acts.slice().sort().join(' ') === ['미발송:인쇄', '미발송:인쇄,수정,삭제', '미발송:인쇄,수정,삭제', '발송완료:인쇄'].sort().join(' '), acts.join(' '))
  await page.screenshot({ path: out + '/c1_user_list.png' })
  await page.locator('.shp-table tbody tr').filter({ hasText: '수정' }).filter({ hasText: '예시병원' }).first().locator('.shp-link').click(); await page.waitForSelector('#shp-project')
  ok('C5 수정 화면: 그대로 열리고 배너도 보임, 계속등록 버튼 없음', await title() === '운송내역서 수정' && (await banner()) !== '' && await page.locator('.shp-actions button:text-is("계속등록")').count() === 0)
  await page.fill('#shp-note', '종료 후 수정'); await page.click('.shp-actions button:text-is("저장")'); await page.waitForSelector('.shp-table')
  ok('C6 본인 당일 건 수정 저장 → 수정됨(종료와 무관)', / 수정됨$/.test(await toast()), await toast())
  await page.click('.shp-tabs button:text-is("운송내역서 인쇄")'); await page.waitForSelector('.shp-table')
  await page.locator('.shp-table tbody tr').first().click(); await page.waitForTimeout(100)
  ok('C7 인쇄 화면: 목록·선택·미리보기 그대로, 배너 보임', await page.locator('.shp-preview .shp-sheet').count() === 1 && await page.locator('.shp-bar button').innerText() === '인쇄 (1건)' && (await banner()) !== '')
  ok('C8 일반 직원에게 관리자 메뉴 없음(그대로)', await page.locator('.shp-tabs button').count() === 2)
  await page.goto(U('?empty=1')); await page.waitForSelector('.shp-empty'); await settle()
  ok('C9 등록한 건이 없는 일반 직원: 안내 문구만, [등록하기] 없음', (await page.locator('.shp-empty').innerText()).trim() === '등록한 운송내역서가 없습니다.' && await regBtns() === 0 && (await banner()) !== '')

  // ── 관리자 (종료 상태) ──
  await page.goto(U('?admin=1')); await page.waitForSelector('.shp-table'); await settle()
  const b2 = await banner()
  ok('C10 관리자: 배너 + 관리자용 줄, 칩 = 신규 등록 종료, [등록하기] 있음', b2.endsWith('| 운송내역서 관리자 계정은 이 페이지에서 계속 등록할 수 있습니다.') && await chip() === '신규 등록 종료' && await regBtns() === 1, b2)
  await page.screenshot({ path: out + '/c2_admin_list.png' })
  const n0 = await page.evaluate(() => window.__rows().length)
  await page.click('.shp-bar button:text-is("등록하기")'); await page.waitForSelector('#shp-project'); await fillAll()
  await page.click('.shp-actions button:text-is("등록")'); await page.waitForSelector('.shp-table')
  ok('C11 관리자는 등록 가능 → 등록됨', /등록됨$/.test(await toast()) && await page.evaluate(() => window.__rows().length) === n0 + 1, await toast())
  await page.click('.shp-tabs button:text-is("운송내역서(관리자)")'); await page.waitForSelector('.shp-table-admin')
  ok('C12 관리자 메뉴 그대로(전체 건 목록 · 일괄 처리 버튼)', await page.locator('.shp-table-admin tbody tr').count() > 0 && await page.locator('.shp-bulk .shp-btn').count() === 2 && (await banner()) !== '')

  // ── 종료 전 상태(스위치를 다시 열었을 때) = 이전 화면과 같음 ──
  await page.goto(U('?open=1')); await page.waitForSelector('.shp-table'); await settle()
  ok('C13 종료 전 상태: 배너 없음, 칩 = 임시 등록, [등록하기] 있음', (await banner()) === '' && await chip() === '임시 등록' && await regBtns() === 1)
  await page.click('.shp-bar button:text-is("등록하기")'); await page.waitForSelector('#shp-project'); await fillAll()
  await page.click('.shp-actions button:text-is("등록")'); await page.waitForSelector('.shp-table')
  ok('C14 종료 전 상태: 일반 직원 등록 가능', /등록됨$/.test(await toast()), await toast())
  await page.goto(U('?open=1&slow=1')); await page.waitForSelector('.shp-table')
  const early = await regBtns(); await page.waitForTimeout(800)
  ok('C15 상태를 받기 전에는 [등록하기] 를 그리지 않고, 받은 뒤 표시', early === 0 && await regBtns() === 1, early + ' → ' + await regBtns())

  // ── 상태 조회 실패(함수 없음 등) — 이전처럼 보이고, 등록은 서버가 막는다 ──
  await page.goto(U('?statefail=1')); await page.waitForSelector('.shp-table'); await settle()
  ok('C16 상태 조회 실패: 배너 없음 · [등록하기] 표시(이전과 같은 화면)', (await banner()) === '' && await regBtns() === 1 && await chip() === '임시 등록')
  const n1 = await page.evaluate(() => window.__rows().length)
  await page.click('.shp-bar button:text-is("등록하기")'); await page.waitForSelector('#shp-project'); await fillAll()
  await page.click('.shp-actions button:text-is("등록")'); await page.waitForTimeout(250)
  ok('C17 그 상태에서 등록 → 서버가 막고 안내 문구, 신청 화면 유지, 건수 그대로', await toast() === '신규 등록이 종료되었습니다. 그룹웨어 [확장기능 > 운송내역서]에서 등록해 주세요.' && await title() === '운송내역서 신청' && await page.evaluate(() => window.__rows().length) === n1, await toast())
  const m = await page.evaluate(() => window.__errMsg('REGISTRATION_CLOSED 신규 등록이 종료되었습니다. 새로고침 후 안내를 확인해 주세요.'))
  ok('C18 서버 문구(코드 + 이전 화면용 한글) → 화면 문구로 바꿔 표시', m === '신규 등록이 종료되었습니다. 그룹웨어 [확장기능 > 운송내역서]에서 등록해 주세요.', m)

  // ── 좁은 화면 ──
  await page.setViewportSize({ width: 390, height: 900 }); await page.goto(U('')); await page.waitForSelector('.shp-table'); await settle()
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok('C19 좁은 화면(390px): 배너가 있어도 가로 넘침 없음(표 영역 제외)', over <= 0, 'overflow=' + over)
  await page.screenshot({ path: out + '/c3_user_mobile.png' })
  ok('X1 콘솔·페이지 오류 없음', errs.length === 0, errs.join(' / '))
  console.log(`\n결과: ${R.filter(Boolean).length} / ${R.length} PASS`)
  await browser.close()
})().catch(e => { console.error(e); process.exit(1) })
