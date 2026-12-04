// random.js — 确定性随机数。同一颗种子，同一串结果。
// 游戏里所有随机（星空、矿藏抖动、尾焰闪烁）都走这里，不碰 Math.random。

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 从一个随机函数派生出独立子流：同一局里各系统互不干扰。
export function fork(rng, salt) {
  const s = Math.floor(rng() * 0xffffffff) ^ (salt >>> 0);
  return mulberry32(s);
}

export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
