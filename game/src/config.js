// config.js — 《星图远航》全部可调数值。调平衡只改这里。
// 世界单位是“里”，时间单位是秒；固定步进 1/60 秒。

export const CONFIG = {
  // 画布（逻辑分辨率，渲染时等比缩放）
  viewWidth: 1280,
  viewHeight: 720,

  // 飞船
  shipAccel: 76, // 全推力加速度（里/秒²）
  shipDrag: 0.38, // 漂移阻尼（/秒）：终端速度约 accel/drag ≈ 200 里/秒
  shipTurn: 3.4, // 转向角速度（弧度/秒）
  fuelMax: 100,
  fuelBurn: 5.4, // 全推力每秒烧多少燃料：满油航程约 3700 里，半油约 1900 里
  fuelLowWarn: 20, // 燃料低于此值变红字提醒

  // 任务
  oreTarget: 150, // 存入这么多矿石即完成远航
  dockRadius: 78, // 靠港判定半径（家里）
  dockSpeed: 55, // 靠港允许的最大速度
  harvestRadius: 34, // 贴近星球表面多少里内可采
  harvestSpeed: 65, // 采集允许的最大速度
  harvestRate: 6, // 每秒采多少矿石

  // 扫描
  scanSpeed: 720, // 脉冲扩散速度（里/秒）
  scanRange: 1050, // 脉冲最远到多远
  scanCooldown: 4, // 两次扫描间隔（秒）

  // 发现
  surveyRadius: 260, // 靠近到这个距离自动勘测星球
  relicBonus: 15, // 扫描到遗迹一次得多少矿石
  sampleBonus: 5, // 首次勘测星球得多少矿石样品

  // 结算
  strandedSpeed: 6, // 燃料耗尽后速度低于此值且离家远即漂流
  strandedDist: 220, // 离家多远算“回不来”
  logKeep: 4, // 日志最多留几条
  logShow: 3, // 画面上显示几条
};

// 星图上的三个地点。外圈越值钱：矿藏量逐级加。
// angle 是从家里看过去的方向（弧度），dist 是离家的距离（里）。
export const PLANETS = [
  {
    id: 'aurelia',
    name: 'AURELIA',
    kind: 'ringed',
    label: '环带气态巨行星',
    angle: 0.7,
    dist: 520,
    radius: 48,
    ore: 40,
    tint: '#e8b64c',
    dark: '#8a6a24',
  },
  {
    id: 'ember',
    name: 'EMBER',
    kind: 'desert',
    label: '红色荒漠',
    angle: 3.5,
    dist: 880,
    radius: 38,
    ore: 70,
    tint: '#d95f3b',
    dark: '#7e2f1a',
  },
  {
    id: 'halcyon',
    name: 'HALCYON',
    kind: 'ice',
    label: '冰蓝卫星',
    angle: 5.4,
    dist: 1350,
    radius: 30,
    ore: 110,
    tint: '#7fd4e8',
    dark: '#2c6d84',
  },
];

// 只有扫描能找到的遗迹。飞到附近也看不见，脉冲扫过才现形。
export const RELICS = [
  {
    id: 'wreck',
    name: '漂流残骸',
    angle: 2.1,
    dist: 700,
    radius: 16,
  },
  {
    id: 'beacon',
    name: '远古信标',
    angle: 4.6,
    dist: 1150,
    radius: 14,
  },
];

export const HOME = { name: '灯塔站', x: 0, y: 0, radius: 26 };
