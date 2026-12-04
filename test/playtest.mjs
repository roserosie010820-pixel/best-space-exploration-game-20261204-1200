// test/playtest.mjs — 真机端到端清单（Playwright + 本地服务器）：
// 标题 → Enter 出发 → 键盘飞 10 秒 → 扫描有脉冲 → autopilot 一局 → R 重开。
// 用法：node test/playtest.mjs（需 /tmp/shot-tools 的 playwright-core）。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/shot-tools/package.json');
const { chromium } = require('playwright-core');
import { startServer } from './server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8329;
const EXE = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';

let failures = [];
function check(name, cond, extra = '') {
  if (cond) console.log('ok -', name, extra ? `(${extra})` : '');
  else {
    failures.push(name);
    console.log('FAIL -', name, extra ? `(${extra})` : '');
  }
}

const { base, close } = await startServer(PORT);
console.log('server on', PORT);
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const pageErrors = [];
const consoleErrors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => pageErrors.push(String(err)));

try {
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 10000 });
  check('页面加载，__game 就绪', true);

  // 标题屏。
  let st = await page.evaluate(() => window.__game.state());
  check('开局在标题屏', st.scene === 'title', st.scene);

  // Enter 出发，10 秒内已在飞。
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__game.state());
  check('Enter 后进入游玩', st.scene === 'play', st.scene);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(2000);
  await page.keyboard.up('ArrowUp');
  st = await page.evaluate(() => window.__game.state());
  check('10 秒内已在飞', st.speed > 20 && st.fuel < 100, `speed ${st.speed} fuel ${st.fuel}`);

  // 空格扫描：脉冲出现。
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__game.state());
  check('空格放出扫描脉冲', st.pulses > 0, `pulses ${st.pulses}`);

  // 鼠标点一下也是扫描。
  await page.waitForTimeout(4500);
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__game.state());
  check('鼠标点击也能扫描', st.pulses > 0, `pulses ${st.pulses}`);

  // autopilot 跑一整局：应完成远航（180 秒内，drive 是同步快进，很快）。
  const drive = await page.evaluate(() => window.__game.autopilot.drive(180));
  st = await page.evaluate(() => window.__game.state());
  console.log(`   autopilot 180s：${st.scene}/${st.outcome ?? '-'} 已存 ${st.banked} 发现 ${st.discoveries}`);
  check('autopilot 一局有发现', st.discoveries > 0, `${st.discoveries}`);
  check('autopilot 一局存入矿石', st.banked > 0, `${st.banked}`);
  check('autopilot 一局完成远航', st.scene === 'over' && st.outcome === 'complete', `${st.scene}/${st.outcome}`);
  void drive;

  // R 重开。
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__game.state());
  check('R 重开一局', st.scene === 'play' && st.banked === 0 && st.fuel === 100, `${st.scene} banked ${st.banked} fuel ${st.fuel}`);

  // demo 模式：开局即 autopilot。
  await page.goto(`${base}/index.html?demo=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 10000 });
  await page.waitForTimeout(3000);
  st = await page.evaluate(() => window.__game.state());
  check('?demo=1 开局即飞', st.scene === 'play' && st.pilotOn && st.flown > 0, `pilotOn ${st.pilotOn} flown ${st.flown}`);

  // 截图尺寸检查：封面摆拍帧。
  await page.goto(`${base}/index.html?shot=cover`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 10000 });
  await page.waitForTimeout(500);
  const shot = path.join(__dirname, 'screenshots', 'tmp-cover-check.png');
  fs.mkdirSync(path.join(__dirname, 'screenshots'), { recursive: true });
  await page.screenshot({ path: shot });
  const size = fs.statSync(shot).size;
  check('摆拍帧能截图', size > 10000, `${(size / 1024).toFixed(0)} KiB`);
  fs.unlinkSync(shot);
} finally {
  check('无页面报错', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  check('无控制台报错', consoleErrors.length === 0, consoleErrors.join(' | ') || 'none');
  await browser.close();
  await close();
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nPLAYTEST PASSED.');
