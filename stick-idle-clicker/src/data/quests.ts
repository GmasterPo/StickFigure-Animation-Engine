/**
 * Daily Quests & Tiered Achievements configuration (pure data + deterministic
 * date-seeded rotation helpers). No React, no DOM and no engine imports.
 *
 * Daily quests are picked from the pool by the local calendar date (YYYY-MM-DD)
 * so every player gets 3 varied, non-duplicate quests per day and the rotation
 * refreshes offline without a backend server.
 */

// ------------------------------------------------------------ daily quests

/** Counters that daily quests can advance. */
export type QuestMetric =
  | 'kills'
  | 'advantageKills'
  | 'perfectCounters'
  | 'synergyHits'
  | 'beltLevels'
  | 'taps'
  | 'wavesCleared'
  | 'bossKills'
  | 'unarmedKills'
  | 'prestiges';

/** One quest is picked from each bucket per day, so the daily set is always varied. */
export type QuestBucket = 'strikes' | 'mastery' | 'challenge';

export const QUEST_BUCKETS: QuestBucket[] = ['strikes', 'mastery', 'challenge'];

export interface DailyQuestDef {
  id: string;
  bucket: QuestBucket;
  metric: QuestMetric;
  title: string;
  description: string;
  target: number;
  /** Dojo Gems granted when the quest is claimed. */
  gemReward: number;
}

/** Number of daily quests generated for each calendar date. */
export const DAILY_QUEST_COUNT = 3;
/** Stackable boost added by each claimed daily quest. */
export const DAILY_BOOST_SECONDS = 15 * 60;
/** Gold and Style XP multiplier while the daily boost is active. */
export const DAILY_BOOST_MULT = 2;
/** Bonus reward for claiming all daily quests and opening the chest. */
export const DAILY_CHEST_GEMS = 75;
export const DAILY_CHEST_NAME = 'Daily Dojo Chest';

/** Pool of 10 varied daily quests (3 are selected each day). */
export const DAILY_QUEST_POOL: DailyQuestDef[] = [
  // Strikes bucket: kills, advantage kills, synergy hits and unarmed kills.
  {
    id: 'synergy-hits',
    bucket: 'strikes',
    metric: 'synergyHits',
    title: 'Perfect Form',
    description: 'Land 50 Synergy hits',
    target: 50,
    gemReward: 12,
  },
  {
    id: 'advantage-kills',
    bucket: 'strikes',
    metric: 'advantageKills',
    title: 'Know Your Enemy',
    description: 'Defeat 30 enemies with Style Advantage',
    target: 30,
    gemReward: 15,
  },
  {
    id: 'unarmed-kills',
    bucket: 'strikes',
    metric: 'unarmedKills',
    title: 'Bare Knuckle',
    description: 'Defeat 40 enemies with Bare Fists',
    target: 40,
    gemReward: 12,
  },
  {
    id: 'defeat-enemies',
    bucket: 'strikes',
    metric: 'kills',
    title: 'Lane Sweeper',
    description: 'Defeat 100 enemies',
    target: 100,
    gemReward: 12,
  },
  // Mastery bucket: belt levels, manual taps and Dan Promotions.
  {
    id: 'belt-levels',
    bucket: 'mastery',
    metric: 'beltLevels',
    title: 'Earn Your Stripes',
    description: 'Gain 5 Belt levels',
    target: 5,
    gemReward: 12,
  },
  {
    id: 'tap-assist',
    bucket: 'mastery',
    metric: 'taps',
    title: 'Hands On',
    description: 'Tap-to-Assist 100 times',
    target: 100,
    gemReward: 10,
  },
  {
    id: 'dan-promotion',
    bucket: 'mastery',
    metric: 'prestiges',
    title: 'New Beginning',
    description: 'Complete 1 Dan Promotion',
    target: 1,
    gemReward: 25,
  },
  // Challenge bucket: wave clears, Perfect Counters and Stage Boss kills.
  {
    id: 'clear-waves',
    bucket: 'challenge',
    metric: 'wavesCleared',
    title: 'Zone Runner',
    description: 'Clear 15 waves',
    target: 15,
    gemReward: 12,
  },
  {
    id: 'perfect-counters',
    bucket: 'challenge',
    metric: 'perfectCounters',
    title: 'Untouchable',
    description: 'Land 3 Boss Perfect Counters',
    target: 3,
    gemReward: 20,
  },
  {
    id: 'boss-defeat',
    bucket: 'challenge',
    metric: 'bossKills',
    title: 'Giant Slayer',
    description: 'Defeat 1 Stage Boss',
    target: 1,
    gemReward: 20,
  },
];

export const DAILY_QUEST_BY_ID: Record<string, DailyQuestDef> = Object.fromEntries(
  DAILY_QUEST_POOL.map((quest) => [quest.id, quest]),
);

// ------------------------------------------------- date-seeded rotation

/** Local calendar date key in `YYYY-MM-DD` form. */
export function localDateKey(now: number | Date = Date.now()): string {
  const date = now instanceof Date ? now : new Date(now);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** FNV-1a 32-bit hash of a string (stable seed for the daily rotation). */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic mulberry32 PRNG: the same date always yields the same sequence. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The 3 quest ids for a calendar date (`YYYY-MM-DD`). One quest is drawn from
 * each bucket with a seeded PRNG, so the ids are deterministic, non-duplicate
 * and always varied. No backend or stored rotation is needed.
 */
export function dailyQuestIdsForDate(dateKey: string): string[] {
  const rng = seededRandom(hashString(`shadow-stick-daily:${dateKey}`));
  const ids: string[] = [];
  for (const bucket of QUEST_BUCKETS) {
    const bucketQuests = DAILY_QUEST_POOL.filter((quest) => quest.bucket === bucket);
    const index = Math.floor(rng() * bucketQuests.length) % bucketQuests.length;
    ids.push(bucketQuests[index].id);
  }
  return ids.slice(0, DAILY_QUEST_COUNT);
}

/** Resolved daily quest definitions for a calendar date. */
export function getDailyQuestDefs(dateKey: string): DailyQuestDef[] {
  return dailyQuestIdsForDate(dateKey)
    .map((id) => DAILY_QUEST_BY_ID[id])
    .filter((def): def is DailyQuestDef => Boolean(def));
}

// ------------------------------------------------------------ achievements

export type AchievementId = 'collector' | 'conqueror' | 'untouchable' | 'virtuoso' | 'disciple';

/** Lifetime counters that achievements read. */
export type AchievementMetric =
  | 'blackBelts'
  | 'highestStage'
  | 'perfectCounters'
  | 'synergyHits'
  | 'prestiges';

export const ACHIEVEMENT_RANKS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Grandmaster'] as const;
export type AchievementRank = (typeof ACHIEVEMENT_RANKS)[number];

/** Tier pip colours, Bronze -> Grandmaster. */
export const ACHIEVEMENT_RANK_COLORS: Record<AchievementRank, string> = {
  Bronze: '#d08a4e',
  Silver: '#cbd5e1',
  Gold: '#f5c451',
  Platinum: '#7dd3fc',
  Grandmaster: '#c084fc',
};

export interface AchievementDef {
  id: AchievementId;
  name: string;
  metric: AchievementMetric;
  description: string;
  /** Milestone thresholds per tier, as strings so break_infinity.js can parse huge values. */
  thresholds: [string, string, string, string, string];
  /** Short labels shown under the tier pips. */
  labels: [string, string, string, string, string];
  /** Bonus granted per achieved tier. */
  rewardSummary: string;
  rewardPerTier: string;
}

/** The 5 multi-tier lifetime Achievement tracks (Bronze -> Grandmaster). */
export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'collector',
    name: 'Grandmaster Collector',
    metric: 'blackBelts',
    description: 'Total Black Belts achieved',
    thresholds: ['1', '3', '5', '8', '12'],
    labels: ['1', '3', '5', '8', '12'],
    rewardSummary: '+15% multiplicative Attack Power per tier',
    rewardPerTier: '+15% Attack Power',
  },
  {
    id: 'conqueror',
    name: 'Zone Conqueror',
    metric: 'highestStage',
    description: 'Highest Stage reached',
    thresholds: ['10', '25', '50', '100', '250'],
    labels: ['10', '25', '50', '100', '250'],
    rewardSummary: '+20% multiplicative Gold gain per tier',
    rewardPerTier: '+20% Gold gain',
  },
  {
    id: 'untouchable',
    name: 'Untouchable Counter',
    metric: 'perfectCounters',
    description: 'Lifetime Boss Perfect Counters',
    thresholds: ['5', '25', '100', '250', '1000'],
    labels: ['5', '25', '100', '250', '1,000'],
    rewardSummary: '+15% Critical Damage per tier',
    rewardPerTier: '+15% Critical Damage',
  },
  {
    id: 'virtuoso',
    name: 'Weapon Virtuoso',
    metric: 'synergyHits',
    description: 'Lifetime Synergy strikes',
    thresholds: ['100', '1000', '10000', '100000', '1000000'],
    labels: ['100', '1K', '10K', '100K', '1M'],
    rewardSummary: '+10% Weapon stat boost per tier',
    rewardPerTier: '+10% Weapon stats',
  },
  {
    id: 'disciple',
    name: 'Eternal Disciple',
    metric: 'prestiges',
    description: 'Lifetime Dojo Prestige resets',
    thresholds: ['1', '3', '5', '10', '25'],
    labels: ['1', '3', '5', '10', '25'],
    rewardSummary: '+25% Style XP gain per tier',
    rewardPerTier: '+25% Style XP gain',
  },
];

export const ACHIEVEMENT_BY_ID: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]),
) as Record<AchievementId, AchievementDef>;

export const ACHIEVEMENT_TIER_COUNT = ACHIEVEMENT_RANKS.length;
