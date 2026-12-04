// test/shoot.mjs — 四张截图：?shot= 摆拍定格，JPEG 降画质阶梯保 <=256 KiB。
// 顺序即文件名顺序：1-cover（封面）→ 2-scan → 3-harvest → 4-return。
// 用法：node test/shoot.mjs（需 /tmp/shot-tools 的 playwright-core）。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/shot-tools/package.json');
const { chromium } = require('playwright-core');
import { startServer } from './server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(__dirname, '..', 'screenshots');
const PORT = 8331;
const EXE = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const MAX_BYTES = 256 * 1024;
const PLAN = [
  { shot: 'cover', file: '1-cover.jpg' },
  { shot: 'scan', file: '2-scan.jpg' },
  { shot: 'harvest', file: '3-harvest.jpg' },
  { shot: 'return', file: '4-return.jpg' },
];

let failures = [];
function check(name, cond, extra = '') {
  if (cond) console.log('ok -', name, extra ? `(${extra})` : '');
  else {
    failures.push(name);
    console.log('FAIL -', name, extra ? `(${extra})` : '');
  }
}

fs.mkdirSync(SHOTS, { recursive: true });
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
  for (const { shot, file } of PLAN) {
    await page.goto(`${base}/index.html?shot=${shot}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 10000 });
    await page.waitForTimeout(600);
    const st = await page.evaluate(() => window.__game.state());
    console.log(`   ${shot}：scene=${st.scene} fuel=${st.fuel} cargo=${st.cargo} banked=${st.banked} discoveries=${st.discoveries} pulses=${st.pulses} log=${JSON.stringify(st.log)}`);
    check(`${shot}：摆拍帧场景正确`, shot === 'return' ? st.scene === 'over' : st.scene === 'play', st.scene);
    check(`${shot}：日志非空`, st.log.length > 0, `${st.log.length} 条`);
    if (shot === 'scan') check('scan：脉冲在画面上', st.pulses > 0, `pulses ${st.pulses}`);
    if (shot === 'harvest') check('harvest：燃料见底边缘', st.fuel < 25, `fuel ${st.fuel}`);
    if (shot === 'return') check('return：结算已完成', st.scene === 'over' || st.banked >= 150, `banked ${st.banked} scene ${st.scene}`);

    const out = path.join(SHOTS, file);
    let quality = 90;
    let size = 0;
    for (;;) {
      await page.screenshot({ path: out, type: 'jpeg', quality });
      size = fs.statSync(out).size;
      if (size <= MAX_BYTES || quality <= 40) break;
      quality -= 6;
    }
    console.log(`   ${file} ${(size / 1024).toFixed(1)} KiB（quality=${quality}）`);
    check(`${file} <=256 KiB`, size <= MAX_BYTES, `${(size / 1024).toFixed(1)} KiB @q${quality}`);
  }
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
console.log('\nSHOOT PASSED.');
