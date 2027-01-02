/** Core tuning values for the idle economy and the combat lane. */
export const BALANCE = {
  // Hero base combat stats (before upgrades, style, weapon and mastery).
  baseDamage: 10,
  /** Multiplier applied to attack interval per Attack Speed level (0.95^n). */
  speedUpgradeMult: 0.95,
  /** Fastest possible auto-attack interval in seconds. */
  minInterval: 0.04,
  baseCritChance: 0.05,
  maxCritChance: 0.75,
  baseCritDamage: 1.5,

  // Hero health and enemy attacks. Enemy hit damage is a share of hero max HP,
  // scaled by the strike's own damage data, heavy strikes and Panantukan weaken.
  baseHeroHp: 100,
  /** Fraction of hero max HP restored after clearing a wave. */
  heroWaveHealFraction: 0.15,
  /** Fraction of hero max HP regenerated per second while walking between waves. */
  heroRunRegenPerSecond: 0.02,
  /** Base enemy hit damage as a fraction of hero max HP. */
  enemyHitFraction: 0.09,
  /** Extra hit-damage multiplier for heavy enemy strikes. */
  enemyHeavyHitMult: 1.6,
  /** Stage Boss telegraphed heavy hit as a fraction of hero max HP (40 HP). */
  bossHeavyHitFraction: 0.4,

  // Enemy scaling per wave.
  baseEnemyHp: 25,
  enemyHpGrowth: 1.18,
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

  // Impact hitstop: pose interpolation freezes while the render loop keeps running.
  /** Standard landed hit freeze frame (0.035-0.055s range). */
  hitStopSeconds: 0.045,
  /** Heavy strike hit freeze frame (0.07-0.09s range). */
  hitStopHeavySeconds: 0.075,
  /** Counter hit freeze frame (0.07-0.09s range). */
  hitStopCounterSeconds: 0.085,
  waveBannerSeconds: 1.6,
  saveIntervalSeconds: 10,
  offlineMinSeconds: 15,
  /** Longest absence that earns offline gold; older/corrupt timestamps are capped here. */
  maxOfflineSeconds: 12 * 60 * 60,
  startWave: 1,
} as const;
