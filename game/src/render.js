// render.js — 全部画面都用 Canvas 2D 手绘：星空、星球剪影、飞船、脉冲、HUD。
// 字体只用系统粗无衬线，不引任何外部字体文件。

import { CONFIG, HOME } from './config.js';
import { formatClock, shipSpeed, distHome } from './world.js';

const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = CONFIG.viewWidth;
  const H = CONFIG.viewHeight;
  canvas.width = W;
  canvas.height = H;

  function text(str, x, y, size, weight = 700, align = 'left', color = '#ffffff') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = Math.max(2, size / 11);
    ctx.strokeStyle = 'rgba(2, 6, 18, 0.92)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function render(world) {
    const ship = world.ship;
    const zoom = 0.62;
    const toX = (x) => W / 2 + (x - ship.x) * zoom;
    const toY = (y) => H / 2 + (y - ship.y) * zoom;

    // 深空底色
    ctx.fillStyle = '#04081a';
    ctx.fillRect(0, 0, W, H);

    // 星空（两层：远星淡、近星亮，闪烁只跟时间走）
    for (const s of world.stars) {
      const sx = toX(s.x);
      const sy = toY(s.y);
      if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(world.time * 1.7 + s.tw);
      ctx.globalAlpha = (s.layer === 0 ? 0.55 : 0.95) * tw;
      ctx.fillStyle = '#cfe4ff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 家周围的距离圈：500 / 1000 / 1500 里，航程的尺子
    ctx.strokeStyle = 'rgba(140, 170, 220, 0.16)';
    ctx.lineWidth = 1;
    for (const r of [500, 1000, 1500]) {
      ctx.beginPath();
      ctx.arc(toX(HOME.x), toY(HOME.y), r * zoom, 0, Math.PI * 2);
      ctx.stroke();
      text(`${r}`, toX(HOME.x) + 4, toY(HOME.y) - r * zoom - 4, 12, 600, 'left', 'rgba(160, 190, 235, 0.55)');
    }

    drawHome(world, toX, toY, zoom);
    for (const p of world.planets) drawPlanet(world, p, toX, toY, zoom);
    for (const r of world.relics) if (r.found) drawRelic(world, r, toX, toY, zoom);
    for (const pulse of world.pulses) drawPulse(pulse, toX, toY, zoom);
    drawShip(world, toX, toY, zoom);
    drawMarkers(world, toX, toY, zoom);

    if (world.scene === 'title') drawTitle(world);
    else if (world.scene === 'over') drawOver(world);
    else drawHud(world);
  }

  function drawHome(world, toX, toY, zoom) {
    const x = toX(HOME.x);
    const y = toY(HOME.y);
    const r = HOME.radius * zoom;
    // 灯塔站：环形站 + 转动的光标
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffdf9e';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    const a = world.time * 0.8;
    ctx.strokeStyle = 'rgba(255, 217, 138, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r + 4), y + Math.sin(a) * (r + 4));
    ctx.lineTo(x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14));
    ctx.stroke();
    text('灯塔站', x, y - r - 10, 15, 700, 'center');
    text('HOME', x, y + r + 18, 11, 600, 'center', 'rgba(220, 230, 255, 0.75)');
  }

  function drawPlanet(world, p, toX, toY, zoom) {
    const x = toX(p.x);
    const y = toY(p.y);
    const r = p.radius * zoom;
    if (x < -r - 90 || x > W + r + 90 || y < -r - 90 || y > H + r + 90) return;
    ctx.save();
    if (p.kind === 'ringed') {
      // 环带气态巨行星：横纹 + 斜环
      const g = ctx.createLinearGradient(x, y - r, x, y + r);
      g.addColorStop(0, '#f2cd7a');
      g.addColorStop(0.35, '#c98f3d');
      g.addColorStop(0.6, '#e8b64c');
      g.addColorStop(1, '#8a6a24');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 60, 20, 0.55)';
      ctx.lineWidth = 2;
      for (const off of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.ellipse(x, y + r * off, r * 0.96, r * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(240, 205, 122, 0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 0.42, -0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(140, 100, 40, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.45, r * 0.34, -0.28, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'desert') {
      // 红色荒漠：锈红底 + 陨石坑
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
      g.addColorStop(0, '#e8794f');
      g.addColorStop(1, '#7e2f1a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(60, 18, 8, 0.5)';
      for (const [cx, cy, cr] of [[-0.35, -0.2, 0.22], [0.3, 0.25, 0.16], [0.05, -0.45, 0.12]]) {
        ctx.beginPath();
        ctx.arc(x + r * cx, y + r * cy, r * cr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(232, 150, 100, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, 0.4, 2.2);
      ctx.stroke();
    } else {
      // 冰蓝卫星：冰面 + 冰裂纹
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
      g.addColorStop(0, '#c8f0fa');
      g.addColorStop(1, '#2c6d84');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.7, y - r * 0.1);
      ctx.lineTo(x - r * 0.1, y + r * 0.3);
      ctx.lineTo(x + r * 0.4, y - r * 0.2);
      ctx.moveTo(x + r * 0.1, y - r * 0.6);
      ctx.lineTo(x + r * 0.5, y + r * 0.1);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.35, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 名字 + 距离标记（离家多少里），矿快采完时标“已采空”。
    // 船贴在星球边上采时，标签往上让一让，别压住船和采掘光。
    const nearShip = Math.hypot(world.ship.x - p.x, world.ship.y - p.y) < p.radius + 90;
    const lift = nearShip ? -42 : 0;
    const d = Math.round(Math.hypot(p.x - HOME.x, p.y - HOME.y));
    text(p.name, x, y - r - 26 + lift, 15, 800, 'center');
    const sub = p.oreLeft > 0 ? `${d} 里 · 矿 ${Math.ceil(p.oreLeft)}` : `${d} 里 · 已采空`;
    text(sub, x, y - r - 10 + lift, 12, 600, 'center', 'rgba(220, 230, 255, 0.85)');
    if (p.surveyed) {
      text('已勘测', x, y + r + (nearShip ? 38 : 18), 11, 600, 'center', '#8affc1');
    }
  }

  function drawRelic(world, r, toX, toY, zoom) {
    const x = toX(r.x);
    const y = toY(r.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.5);
    ctx.fillStyle = '#b8c4d8';
    ctx.fillRect(-9, -5, 18, 10);
    ctx.fillStyle = '#5d6b84';
    ctx.fillRect(-4, -9, 8, 4);
    ctx.restore();
    text(r.name, x, y - 18, 12, 700, 'center', '#ffd98a');
  }

  function drawPulse(pulse, toX, toY, zoom) {
    const x = toX(pulse.x);
    const y = toY(pulse.y);
    const r = pulse.r * zoom;
    const fade = 1 - pulse.r / CONFIG.scanRange;
    ctx.strokeStyle = `rgba(127, 212, 232, ${0.85 * fade})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(127, 212, 232, ${0.35 * fade})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawShip(world, toX, toY, zoom) {
    const s = world.ship;
    const x = toX(s.x);
    const y = toY(s.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle);
    // 尾焰：推力时才有，长度随时间抖
    if (s.thrusting) {
      const fl = 16 + 7 * Math.sin(world.time * 42) + 4 * Math.sin(world.time * 61);
      const g = ctx.createLinearGradient(-10, 0, -10 - fl, 0);
      g.addColorStop(0, 'rgba(255, 220, 130, 0.95)');
      g.addColorStop(0.6, 'rgba(255, 140, 60, 0.8)');
      g.addColorStop(1, 'rgba(255, 80, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-10 - fl, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
    }
    // 船体：箭形穿梭机剪影，认得出的轮廓
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(6, -4);
    ctx.lineTo(6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7fd4e8';
    ctx.beginPath();
    ctx.arc(6, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 采集进行中：船边转一圈采掘光
    const near = world.planets.find(
      (p) => Math.hypot(s.x - p.x, s.y - p.y) < p.radius + CONFIG.harvestRadius && shipSpeed(world) < CONFIG.harvestSpeed && p.oreLeft > 0,
    );
    if (near) {
      ctx.strokeStyle = 'rgba(138, 255, 193, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 26 + 4 * Math.sin(world.time * 6), world.time * 2, world.time * 2 + 4.2);
      ctx.stroke();
      text('采集中…', x, y + 38, 13, 700, 'center', '#8affc1');
    }
  }

  // 屏外的星球：边缘箭头 + 名字 + 距离，永远找得到路。
  function drawMarkers(world, toX, toY, zoom) {
    const ship = world.ship;
    for (const p of world.planets) {
      const x = toX(p.x);
      const y = toY(p.y);
      if (x > -40 && x < W + 40 && y > -40 && y < H + 40) continue;
      const dx = p.x - ship.x;
      const dy = p.y - ship.y;
      const ang = Math.atan2(dy, dx);
      const mx = Math.max(60, Math.min(W - 60, W / 2 + Math.cos(ang) * 480));
      const my = Math.max(46, Math.min(H - 46, H / 2 + Math.sin(ang) * 300));
      const d = Math.round(Math.hypot(dx, dy));
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = p.tint;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      text(`${p.name} ${d} 里`, mx, my - 16, 13, 700, 'center', p.tint);
    }
  }

  function drawHud(world) {
    const ship = world.ship;
    const fuelColor = ship.fuel <= CONFIG.fuelLowWarn ? '#ff6b57' : '#ffffff';
    // 左上：燃料大字 + 矿石/已存小字 + 距家距离
    text(`燃料 ${Math.ceil(ship.fuel)}`, 24, 52, 36, 800, 'left', fuelColor);
    text(`矿石 ${Math.floor(world.cargo)}  ·  已存 ${world.banked} / ${CONFIG.oreTarget}`, 24, 82, 17, 700);
    text(`距灯塔站 ${Math.round(distHome(world))} 里`, 24, 106, 14, 600, 'left', 'rgba(220, 230, 255, 0.8)');
    const scanText = world.scanCooldown > 0 ? `扫描冷却 ${world.scanCooldown.toFixed(1)}s` : '扫描就绪 [空格]';
    text(scanText, 24, 128, 13, 600, 'left', 'rgba(160, 200, 240, 0.85)');
    if (ship.fuel <= CONFIG.fuelLowWarn && world.scene === 'play') {
      text('燃料告急：回灯塔站加油！', 24, 154, 14, 800, 'left', '#ff6b57');
    }

    // 右下：发现日志，带时间
    const shown = world.log.slice(-CONFIG.logShow);
    const baseY = H - 24;
    shown.forEach((entry, i) => {
      const y = baseY - (shown.length - 1 - i) * 24;
      text(`[${formatClock(entry.t)}] ${entry.text}`, W - 24, y, 15, 600, 'right');
    });
  }

  function dim() {
    ctx.fillStyle = 'rgba(3, 6, 18, 0.72)';
    ctx.fillRect(0, 0, W, H);
  }

  function drawTitle(world) {
    dim();
    text('星图远航', W / 2, 250, 64, 800, 'center');
    text('FAR CHART · 一张星图，一艘船，一箱燃料', W / 2, 292, 18, 600, 'center', 'rgba(220, 230, 255, 0.85)');
    text('燃料决定你敢飞多远。', W / 2, 330, 22, 700, 'center', '#ffd98a');
    text('← → 转向 · ↑ 推力 · 空格/鼠标 扫描 · 靠近星球慢下来采集', W / 2, 392, 16, 600, 'center');
    text('采满 150 矿石，活着回到灯塔站。', W / 2, 422, 16, 600, 'center');
    const blink = 0.6 + 0.4 * Math.sin(world.time * 4);
    ctx.globalAlpha = blink;
    text('按 Enter 出发', W / 2, 490, 24, 800, 'center', '#8affc1');
    ctx.globalAlpha = 1;
  }

  function drawOver(world) {
    dim();
    if (world.outcome === 'complete') {
      text('远航完成', W / 2, 250, 56, 800, 'center', '#8affc1');
      text(`已存入 ${world.banked} 矿石，飞船平安回到灯塔站。`, W / 2, 300, 18, 600, 'center');
    } else {
      text('燃料耗尽', W / 2, 250, 56, 800, 'center', '#ff6b57');
      text('飞船漂流在深空。燃料决定你敢飞多远，下次早点回头。', W / 2, 300, 18, 600, 'center');
    }
    text(`飞行 ${Math.round(world.stats.flown)} 里 · 发现 ${world.stats.discoveries} 处 · 扫描 ${world.stats.scans} 次`, W / 2, 348, 16, 600, 'center', 'rgba(220, 230, 255, 0.85)');
    text(`矿石：船上 ${Math.floor(world.cargo)} · 已存 ${world.banked}`, W / 2, 378, 16, 600, 'center');
    const blink = 0.6 + 0.4 * Math.sin(world.time * 4);
    ctx.globalAlpha = blink;
    text('按 R 再飞一次', W / 2, 450, 22, 800, 'center', '#8affc1');
    ctx.globalAlpha = 1;
  }

  return { render, canvas };
}
