/** Core tuning values for the idle economy and the combat lane. */
export const BALANCE = {
  // Hero base combat stats (before upgrades, style, weapon and mastery).
  baseDamage: 10,
  /** Multiplier applied to attack interval per Attack Speed level (0.94^n). */
  speedUpgradeMult: 0.94,
  /** Fastest possible auto-attack interval in seconds. */
  minInterval: 0.04,
  baseCritChance: 0.05,
  maxCritChance: 0.75,
  baseCritDamage: 1.5,

  // Enemy scaling per wave.
  baseEnemyHp: 25,
  enemyHpGrowth: 1.15,
  baseGold: 6,
  goldGrowth: 1.12,

  // Combat lane. Distances are in world px (spec reach/knockback px). The
  // renderer maps world px to CSS px from the canvas height.
  heroAnchorX: 0.3,
  /** World px between the primary target and each enemy queued behind it.
   *  Kept under splashRange so the enemy directly behind takes Taekwondo splash. */
  queueSpacing: 38,
  /** Enemies within this many px behind the primary take Taekwondo splash. */
  splashRange: 40,
  knockbackPx: 25,
  spawnDistance: 360,
  offscreenDistance: 640,
  scrollSpeed: 240,
  enemyApproachSpeed: 150,
  enemyApproachPerWave: 2.5,
  maxApproachSpeed: 300,

  // Game feel and persistence.
  hitStopSeconds: 0.03,
  waveBannerSeconds: 1.6,
  saveIntervalSeconds: 10,
  offlineMinSeconds: 15,
  /** Longest absence that earns offline gold; older/corrupt timestamps are capped here. */
  maxOfflineSeconds: 12 * 60 * 60,
  startWave: 1,
} as const;
