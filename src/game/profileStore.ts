import type { GameType } from './types.ts';

export type ShopCategory = 'table_skin' | 'piece_skin' | 'dice_skin' | 'title_badge';

export type TableSkinId =
  | 'walnut_classic'
  | 'royal_emerald'
  | 'persian_turquoise'
  | 'crimson_palace'
  | 'obsidian_gold';

export type PieceSkinId =
  | 'ivory_ebony'
  | 'jade_amber'
  | 'royal_gold_silver'
  | 'ruby_sapphire';

export type DiceSkinId =
  | 'bone_classic'
  | 'golden_dice'
  | 'obsidian_dice';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  nameFa: string;
  subtitleFa: string;
  descriptionFa: string;
  priceCoins: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  previewColors: [string, string];
  badgeText?: string;
}

export interface EquippedCosmetics {
  tableSkin: TableSkinId;
  pieceSkin: PieceSkinId;
  diceSkin: DiceSkinId;
  titleBadge: string;
}

export interface UserStatsByGame {
  played: number;
  wins: number;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  avatarId: number;
  isRegistered: boolean;
  coins: number;
  gems: number;
  xp: number;
  level: number;
  rating: number;
  wins: number;
  losses: number;
  gamesPlayed: number;
  winStreak: number;
  ownedItemIds: string[];
  equipped: EquippedCosmetics;
  gameStats: Partial<Record<GameType, UserStatsByGame>>;
  lastDailyClaimAt: number | null;
  createdAt: number;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  displayName: string;
  avatarId: number;
  titleBadge: string;
  level: number;
  rating: number;
  wins: number;
  gamesPlayed: number;
  coins: number;
  favoriteGame: GameType;
  isCurrentUser?: boolean;
}

export const AVATAR_OPTIONS: { id: number; label: string; bg: string; ring: string; symbol: string }[] = [
  { id: 0, label: 'شیر طلایی', bg: '#3a2818', ring: '#d4a84f', symbol: '♛' },
  { id: 1, label: 'فرزین فیروزه‌ای', bg: '#16353a', ring: '#47d1b6', symbol: '♕' },
  { id: 2, label: 'رخ یاقوتی', bg: '#421b1b', ring: '#e05347', symbol: '♜' },
  { id: 3, label: 'اسپ زمردین', bg: '#193827', ring: '#42b874', symbol: '♞' },
  { id: 4, label: 'فیل لاجوردی', bg: '#1b2845', ring: '#5b8ef0', symbol: '♝' },
  { id: 5, label: 'ستاره پارسی', bg: '#33223b', ring: '#c97ef2', symbol: '✦' },
  { id: 6, label: 'تاج خورشید', bg: '#3d2f14', ring: '#f6d07a', symbol: '☼' },
  { id: 7, label: 'نگین شاهانه', bg: '#262220', ring: '#e8dccb', symbol: '❖' },
];

export const SHOP_ITEMS: ShopItem[] = [
  // 1. Table Skins (3D Table & Rim Materials)
  {
    id: 'walnut_classic',
    category: 'table_skin',
    nameFa: 'میز گردوی کلاسیک دیوان',
    subtitleFa: 'چوب گردوی تیره با زهوار برنجی',
    descriptionFa: 'میز اصیل چوب گردو با جلای مخملی و حاشیه برنجی دست‌ساز.',
    priceCoins: 0,
    rarity: 'common',
    previewColors: ['#3f2718', '#c89d47'],
  },
  {
    id: 'royal_emerald',
    category: 'table_skin',
    nameFa: 'میز زمرد سلطنتی',
    subtitleFa: 'ماهوت سبز درباری و یراق طلایی',
    descriptionFa: 'سطح سبز زمردی مخصوص تالارهای اشرافی با قاب چوب ماهون و طلای براق.',
    priceCoins: 280,
    rarity: 'rare',
    previewColors: ['#13422b', '#e3b857'],
  },
  {
    id: 'persian_turquoise',
    category: 'table_skin',
    nameFa: 'میز فیروزه نیشابور',
    subtitleFa: 'لاجورد و فیروزه با رکاب نقره‌فام',
    descriptionFa: 'الهام‌گرفته از کاشی‌کاری ایرانی با تناژ لاجوردی و فیروزه‌ای عمیق در صحنه سه‌بعدی.',
    priceCoins: 420,
    rarity: 'epic',
    previewColors: ['#123c4a', '#47d1b6'],
  },
  {
    id: 'crimson_palace',
    category: 'table_skin',
    nameFa: 'میز یاقوت سرخ کاخ',
    subtitleFa: 'زرشکی شاهانه و چوب آبنوس',
    descriptionFa: 'میز تشریفاتی با روکش زرشکی تیره و زهوار طلایی برجسته.',
    priceCoins: 550,
    rarity: 'epic',
    previewColors: ['#4a151b', '#f0c05a'],
  },
  {
    id: 'obsidian_gold',
    category: 'table_skin',
    nameFa: 'میز ابسیدین و طلای ۲۴ عیار',
    subtitleFa: 'مرمر سیاه آینه‌ای و طلای خالص',
    descriptionFa: 'کمیاب‌ترین میز دیوان با سطح سنگ ابسیدین صیقلی و بازتاب نور طلایی در محیط سه‌بعدی.',
    priceCoins: 850,
    rarity: 'legendary',
    previewColors: ['#141418', '#ffd166'],
  },

  // 2. 3D Piece Skins (Ivory/Ebony & 3D Checkers/Chess/Gomoku/Othello/Morris pieces)
  {
    id: 'ivory_ebony',
    category: 'piece_skin',
    nameFa: 'مهره‌های عاج و آبنوس اصیل',
    subtitleFa: 'ست کلاسیک استخوانی و چوب سیاه',
    descriptionFa: 'مهره‌های تراش‌خورده سنتی با کنتراست بالا برای تمام بازی‌های دو نفره.',
    priceCoins: 0,
    rarity: 'common',
    previewColors: ['#f1e5cf', '#2b221c'],
  },
  {
    id: 'jade_amber',
    category: 'piece_skin',
    nameFa: 'مهره‌های یشم و کهربا',
    subtitleFa: 'سنگ یشم سلطنتی و کهربای عسلی',
    descriptionFa: 'مهره‌های سه‌بعدی از جنس کهربای روشن و یشم سبز تیره با جلای سنگی.',
    priceCoins: 340,
    rarity: 'rare',
    previewColors: ['#f6c863', '#154734'],
  },
  {
    id: 'royal_gold_silver',
    category: 'piece_skin',
    nameFa: 'مهره‌های طلا و نقره سلطنتی',
    subtitleFa: 'آلیاژ فلزی تمام‌صیقلی درخشان',
    descriptionFa: 'مهره‌های شمش طلا و نقره سیاه‌قلم با بازتاب نور متالیک در صحنه سه‌بعدی.',
    priceCoins: 620,
    rarity: 'epic',
    previewColors: ['#ffe082', '#374151'],
  },
  {
    id: 'ruby_sapphire',
    category: 'piece_skin',
    nameFa: 'مهره‌های یاقوت و لاجورد',
    subtitleFa: 'بلورهای جواهرنشان سرخ و کبود',
    descriptionFa: 'ست افسانه‌ای مهره‌های جواهرنشان با درخشش کریستالی روی تخته سه‌بعدی.',
    priceCoins: 900,
    rarity: 'legendary',
    previewColors: ['#ffccd5', '#1d3557'],
  },

  // 3. 3D Dice Skins
  {
    id: 'bone_classic',
    category: 'dice_skin',
    nameFa: 'تاس استخوانی کلاسیک',
    subtitleFa: 'تاس عاجی با خال‌های مشکی',
    descriptionFa: 'تاس استاندارد و خوش‌دست برای منچ، مار و پله و تخته نرد.',
    priceCoins: 0,
    rarity: 'common',
    previewColors: ['#f7efe2', '#231b15'],
  },
  {
    id: 'golden_dice',
    category: 'dice_skin',
    nameFa: 'تاس زرین هخامنشی',
    subtitleFa: 'بدنه طلایی با خال‌های لاجوردی',
    descriptionFa: 'تاس سه‌بعدی ساخته‌شده از طلای صیقلی که هنگام چرخش درخشش ویژه‌ای دارد.',
    priceCoins: 300,
    rarity: 'rare',
    previewColors: ['#f2c14e', '#1a1410'],
  },
  {
    id: 'obsidian_dice',
    category: 'dice_skin',
    nameFa: 'تاس شهاب‌سنگ ابسیدین',
    subtitleFa: 'بدنه مشکی متالیک با خال‌های طلایی',
    descriptionFa: 'تاس سنگین و لوکس ابسیدین با نقاط طلایی برجسته.',
    priceCoins: 480,
    rarity: 'epic',
    previewColors: ['#222026', '#f6d07a'],
  },

  // 4. Player Titles / Badges (shown on HUD, Online Rooms & Leaderboard)
  {
    id: 'title_novice',
    category: 'title_badge',
    nameFa: 'لقب: هموند دیوان',
    subtitleFa: 'نشان آغازین بازیکنان دیوان',
    descriptionFa: 'لقب پیش‌فرض تمام اعضای تالار دیوان تخته و مهره.',
    priceCoins: 0,
    rarity: 'common',
    previewColors: ['#cbbca8', '#2a211b'],
    badgeText: 'هموند دیوان',
  },
  {
    id: 'title_strategist',
    category: 'title_badge',
    nameFa: 'لقب: معمار استراتژی',
    subtitleFa: 'نشان ویژه اساتید بازی‌های فکری',
    descriptionFa: 'این لقب در کنار نام شما در جدول رده‌بندی سراسری و اتاق‌های آنلاین نمایش داده می‌شود.',
    priceCoins: 220,
    rarity: 'rare',
    previewColors: ['#47d1b6', '#16353a'],
    badgeText: 'معمار استراتژی',
  },
  {
    id: 'title_grandmaster',
    category: 'title_badge',
    nameFa: 'لقب: استاد بزرگ تخته و مهره',
    subtitleFa: 'نشان طلایی قهرمانان تالار',
    descriptionFa: 'لقب افتخاری استاد بزرگ که با رنگ طلایی ویژه در صدر جدول رده‌بندی می‌درخشد.',
    priceCoins: 500,
    rarity: 'epic',
    previewColors: ['#f6d07a', '#3d2f14'],
    badgeText: 'استاد بزرگ',
  },
  {
    id: 'title_emperor',
    category: 'title_badge',
    nameFa: 'لقب: فرمانروای دیوان',
    subtitleFa: 'بالاترین نشان سلطنتی مجموعه',
    descriptionFa: 'نشان افسانه‌ای فرمانروای دیوان برای کلکسیونرهای برتر.',
    priceCoins: 1000,
    rarity: 'legendary',
    previewColors: ['#ff758f', '#4a151b'],
    badgeText: 'فرمانروای دیوان',
  },
];

export const DEFAULT_EQUIPPED: EquippedCosmetics = {
  tableSkin: 'walnut_classic',
  pieceSkin: 'ivory_ebony',
  diceSkin: 'bone_classic',
  titleBadge: 'هموند دیوان',
};

export const INITIAL_LEADERBOARD_SEED: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    username: 'rostam_grandmaster',
    displayName: 'رستم دستان',
    avatarId: 0,
    titleBadge: 'فرمانروای دیوان',
    level: 18,
    rating: 1640,
    wins: 64,
    gamesPlayed: 78,
    coins: 3420,
    favoriteGame: 'chess',
  },
  {
    id: 'seed-2',
    username: 'pantea_nard',
    displayName: 'پانته‌آ آرتمیس',
    avatarId: 1,
    titleBadge: 'استاد بزرگ',
    level: 16,
    rating: 1585,
    wins: 55,
    gamesPlayed: 69,
    coins: 2890,
    favoriteGame: 'backgammon',
  },
  {
    id: 'seed-3',
    username: 'sohrab_3d',
    displayName: 'سهراب سپهری‌فر',
    avatarId: 6,
    titleBadge: 'استاد بزرگ',
    level: 14,
    rating: 1510,
    wins: 47,
    gamesPlayed: 62,
    coins: 2310,
    favoriteGame: 'ludo',
  },
  {
    id: 'seed-4',
    username: 'anahita_mind',
    displayName: 'آناهیتا رادمهر',
    avatarId: 5,
    titleBadge: 'معمار استراتژی',
    level: 13,
    rating: 1465,
    wins: 41,
    gamesPlayed: 54,
    coins: 1940,
    favoriteGame: 'mastermind',
  },
  {
    id: 'seed-5',
    username: 'kaveh_morris',
    displayName: 'کاوه آهنگر',
    avatarId: 2,
    titleBadge: 'معمار استراتژی',
    level: 11,
    rating: 1390,
    wins: 34,
    gamesPlayed: 48,
    coins: 1580,
    favoriteGame: 'morris',
  },
  {
    id: 'seed-6',
    username: 'siavash_gomoku',
    displayName: 'سیاوش کیانی',
    avatarId: 4,
    titleBadge: 'معمار استراتژی',
    level: 10,
    rating: 1345,
    wins: 29,
    gamesPlayed: 42,
    coins: 1290,
    favoriteGame: 'gomoku',
  },
  {
    id: 'seed-7',
    username: 'mitra_othello',
    displayName: 'میترا مهرآیین',
    avatarId: 3,
    titleBadge: 'هموند دیوان',
    level: 8,
    rating: 1280,
    wins: 22,
    gamesPlayed: 35,
    coins: 980,
    favoriteGame: 'othello',
  },
  {
    id: 'seed-8',
    username: 'bardia_dots',
    displayName: 'بردیا نیک‌پور',
    avatarId: 7,
    titleBadge: 'هموند دیوان',
    level: 7,
    rating: 1235,
    wins: 18,
    gamesPlayed: 30,
    coins: 840,
    favoriteGame: 'dots',
  },
];

export function calculateLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / 150) + 1);
}

export function createDefaultUserProfile(id: string, displayName = 'مهمان دیوان'): UserProfile {
  return {
    id,
    username: `guest_${id.slice(0, 6).toLowerCase()}`,
    displayName,
    avatarId: 0,
    isRegistered: false,
    coins: 500,
    gems: 25,
    xp: 0,
    level: 1,
    rating: 1200,
    wins: 0,
    losses: 0,
    gamesPlayed: 0,
    winStreak: 0,
    ownedItemIds: ['walnut_classic', 'ivory_ebony', 'bone_classic', 'title_novice'],
    equipped: { ...DEFAULT_EQUIPPED },
    gameStats: {},
    lastDailyClaimAt: null,
    createdAt: Date.now(),
  };
}
