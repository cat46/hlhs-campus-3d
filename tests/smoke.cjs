// 實際開啟建置後的網頁，檢查電腦與手機。先執行 npm run build，並需自備 playwright。
// 用法：node tests/smoke.cjs [d|m] [base|guide]
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const only = process.argv[2], part = process.argv[3];

const port = 4200 + (process.pid % 700);

async function run(kind) {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const problems = [];
  try {
    const page = await (await browser.newContext(kind === 'd' ? { viewport: { width: 1280, height: 760 } } : { ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
    let bytes = 0;
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ERR_|GPU stall|GL Driver/.test(m.text())) problems.push(m.text()); });
    page.on('response', async (r) => { if (r.url().includes('localhost')) bytes += (await r.body().catch(() => '')).length; });
    await page.goto(`http://localhost:${port}/#debug`);
    await page.waitForSelector('body.ready', { state: 'attached', timeout: 25000 });
    fs.mkdirSync('tests/shots', { recursive: true });
    const shot = async (n) => { await page.waitForTimeout(700); await page.screenshot({ path: `tests/shots/${kind}-${n}.png` }); };
    const light = (s, t) => page.evaluate(([s, t]) => { const d = window.campusDebug; d.light.set(s, t, true); d.night(); d.orbit.controls.dispatchEvent({ type: 'change' }); }, [s, t]);
    const me = () => page.evaluate(() => { const w = window.campusDebug.walk(); return [w.feet.x, w.feet.y, w.feet.z, w.yaw]; });
    if (part !== 'guide') {
    await shot('home');
    for (const [s, t] of [['夏', '正午'], ['秋', '黃昏'], ['冬', '夜晚']]) { await light(s, t); await shot(`${s}${t}`); }
    await light('夏', '正午');
    // 手機的光線與天氣平常收起，點一下才展開
    if (kind === 'm') {
      if (await page.locator('#light').isVisible()) problems.push('控制列沒有收起');
      await page.click('#sky');
    }
    // 下雨時持續有雨絲，放晴後要停止重畫
    for (const w of ['陰天', '下雨']) { await page.getByRole('button', { name: w, exact: true }).click(); await page.waitForTimeout(2500); await shot(w); }
    if (!(await page.evaluate(() => window.campusDebug.scene.children.some((m) => m.material?.uniforms?.time?.value > 0)))) problems.push('雨沒有動');
    await page.getByRole('button', { name: '晴天', exact: true }).click();
    await light('春', '早晨');
    // 過渡結束後應停止重畫與重算陰影；沒有顯示卡的檢查機每秒只畫約 3 張，上限放寬，停了就提早結束
    await page.locator('#slot button', { hasText: '正午' }).click();
    const frames = () => page.evaluate(() => window.campusDebug.renderer.info.render.frame);
    let still = false;
    for (let i = 0, a = await frames(); i < 40 && !still; i++) { await page.waitForTimeout(700); const b = await frames(); still = a === b; a = b; }
    if (!still) problems.push('靜止時仍在重畫');
    await page.fill('#q', '203');
    await page.locator('#results button').first().click();
    await page.waitForTimeout(3500);
    const found = await page.textContent('#found');
    if (found !== '203 班教室在 1 樓') problems.push(`搜尋結果不對：${found}`);
    await shot('203');
    // 全螢幕時收起清單，離開後恢復
    await page.click('#full');
    await shot('full');
    if (await page.locator('#panel').isVisible()) problems.push('全螢幕時清單還在');
    await page.click('#full');
    if (!(await page.locator('#panel').isVisible())) problems.push('離開全螢幕後清單沒有回來');
    // 步行：電腦用鍵盤、手機用搖桿往前走，拖曳轉向，點小地圖換位置，最後離開
    await page.click('#walk');
    await page.waitForSelector('body.walking', { timeout: 15000 });
    const from = await me();
    if (kind === 'd') { await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW'); } else {
      const r = await page.locator('#stick').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 30); await page.waitForTimeout(2500); await page.mouse.up();
    }
    const ahead = await me();
    if (Math.hypot(ahead[0] - from[0], ahead[2] - from[2]) < 0.5) problems.push('步行沒有前進');
    const v = page.viewportSize(), cx = v.width * 0.4, cy = v.height * 0.45;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 90, cy, { steps: 4 }); await page.mouse.up();
    if (!((await me())[3] < ahead[3] - 0.2)) problems.push('拖曳沒有轉向');
    await shot('walk');
    await page.click('#map button');
    await page.waitForTimeout(400);
    await shot('map');
    const plan = await page.locator('#map .sheet').boundingBox();
    await page.mouse.click(plan.x + plan.width * 0.5, plan.y + plan.height * 0.42);
    await page.waitForTimeout(600);
    const jump = await me();
    if (Math.hypot(jump[0] - ahead[0], jump[2] - ahead[2]) < 3) problems.push('點小地圖沒有換位置');
    await page.click('#walk');
    if (await page.evaluate(() => document.body.classList.contains('walking') || document.body.classList.contains('full'))) problems.push('沒有離開步行');
    }
    if (part !== 'base') {
    // 巡禮：開始後可換站、暫停；路線：先看全程，再走一段，最後結束
    const pick = (n) => page.locator('#tours button', { hasText: n }).click(), text = (id) => page.textContent(`#${id}`);
    await pick('自動巡禮');
    if ((await text('stopName')) !== '校門') problems.push('巡禮沒有從校門開始');
    await page.click('#next');
    if ((await text('stopName')) !== '綜合大樓') problems.push('巡禮沒有換站');
    await page.click('#play');
    if ((await text('play')) !== '繼續') problems.push('巡禮沒有暫停');
    await page.waitForTimeout(3500);
    await shot('tour');
    await page.click('#end');
    await pick('新生報到');
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 15000 });
    await page.waitForTimeout(2500);
    await shot('route');
    await page.click('#play');
    await page.waitForFunction(() => document.getElementById('stopName').textContent.startsWith('前往'), null, { timeout: 25000 });
    const a = await me();
    await page.waitForTimeout(2500);
    const b = await me();
    if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 1) problems.push('帶路沒有前進');
    await shot('lead');
    await page.click('#end');
    if (await page.evaluate(() => /guiding|walking|full/.test(document.body.className) || !document.getElementById('guide').hidden)) problems.push('沒有離開導覽');
    }
    await page.click('#todo');
    await shot('pending');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) problems.push(`橫向溢出 ${over}px`);
    console.log(kind, '未壓縮載入', (bytes / 1e6).toFixed(2), 'MB', problems.length ? problems : '沒有錯誤');
  } finally { await browser.close(); }
  return problems.length;
}
(async () => {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    // 先等伺服器就緒再開網頁
    for (let i = 0; i < 40; i++) { if (await fetch(`http://localhost:${port}/`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 200)); }
    const bad = await Promise.all((only ? [only] : ['d', 'm']).map(run));
    process.exitCode = bad.some(Boolean) ? 1 : 0;
  } finally { server.kill(); }
})();
