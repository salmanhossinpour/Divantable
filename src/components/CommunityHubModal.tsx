import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Crown,
  Gift,
  LogIn,
  LogOut,
  ShoppingBag,
  Sparkles,
  Trophy,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AVATAR_OPTIONS,
  SHOP_ITEMS,
  type LeaderboardEntry,
  type ShopCategory,
  type ShopItem,
  type UserProfile,
} from '../game/profileStore.ts';

export type HubTab = 'shop' | 'leaderboard' | 'account';

interface CommunityHubModalProps {
  isOpen: boolean;
  initialTab: HubTab;
  profile: UserProfile;
  leaderboard: LeaderboardEntry[];
  loading: boolean;
  feedback: { type: 'success' | 'error'; text: string } | null;
  onClose: () => void;
  onClearFeedback: () => void;
  onRefreshLeaderboard: (sortBy: 'rating' | 'wins' | 'coins') => void;
  onRegister: (username: string, password: string, displayName: string, avatarId: number) => Promise<boolean>;
  onLogin: (username: string, password: string) => Promise<boolean>;
  onLogout: () => void;
  onUpdateProfile: (displayName: string, avatarId: number) => Promise<void>;
  onBuyItem: (itemId: string) => Promise<boolean>;
  onEquipItem: (itemId: string) => Promise<void>;
  onClaimDailyReward: () => Promise<boolean>;
  onClaimFreeBundle: (amount?: number) => Promise<void>;
}

const RARITY_STYLES: Record<ShopItem['rarity'], { label: string; badgeClass: string; borderClass: string }> = {
  common: {
    label: 'کلاسیک',
    badgeClass: 'bg-[#2e2620] text-[#d9cebf] border-white/15',
    borderClass: 'border-white/10',
  },
  rare: {
    label: 'کمیاب',
    badgeClass: 'bg-[#17363a] text-[#5ce1c6] border-[#47d1b6]/40',
    borderClass: 'border-[#47d1b6]/35',
  },
  epic: {
    label: 'حماسی',
    badgeClass: 'bg-[#321e3d] text-[#d896ff] border-[#c97ef2]/40',
    borderClass: 'border-[#c97ef2]/35',
  },
  legendary: {
    label: 'افسانه‌ای',
    badgeClass: 'bg-[#3d2b12] text-[#ffd166] border-[#f6d07a]/50',
    borderClass: 'border-[#d4a84f]/55',
  },
};

const CATEGORY_TABS: { id: ShopCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'همه آیتم‌ها' },
  { id: 'table_skin', label: 'پوسته میز ۳بعدی' },
  { id: 'piece_skin', label: 'مهره‌های ۳بعدی' },
  { id: 'dice_skin', label: 'پوسته تاس' },
  { id: 'title_badge', label: 'القاب سلطنتی' },
];

export const CommunityHubModal: React.FC<CommunityHubModalProps> = ({
  isOpen,
  initialTab,
  profile,
  leaderboard,
  loading,
  feedback,
  onClose,
  onClearFeedback,
  onRefreshLeaderboard,
  onRegister,
  onLogin,
  onLogout,
  onUpdateProfile,
  onBuyItem,
  onEquipItem,
  onClaimDailyReward,
  onClaimFreeBundle,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [shopCategory, setShopCategory] = useState<ShopCategory | 'all'>('all');
  const [lbSort, setLbSort] = useState<'rating' | 'wins' | 'coins'>('rating');

  // Auth / Profile form state
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [selectedAvatar, setSelectedAvatar] = useState(profile.avatarId);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setDisplayName(profile.displayName);
      setSelectedAvatar(profile.avatarId);
      onClearFeedback();
      onRefreshLeaderboard(lbSort);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen && activeTab === 'leaderboard') {
      onRefreshLeaderboard(lbSort);
    }
  }, [isOpen, activeTab, lbSort, onRefreshLeaderboard]);

  if (!isOpen) return null;

  const isItemEquipped = (item: ShopItem): boolean => {
    if (item.category === 'table_skin') return profile.equipped.tableSkin === item.id;
    if (item.category === 'piece_skin') return profile.equipped.pieceSkin === item.id;
    if (item.category === 'dice_skin') return profile.equipped.diceSkin === item.id;
    if (item.category === 'title_badge') return profile.equipped.titleBadge === item.badgeText;
    return false;
  };

  const filteredItems =
    shopCategory === 'all' ? SHOP_ITEMS : SHOP_ITEMS.filter((it) => it.category === shopCategory);

  const currentAvatar = AVATAR_OPTIONS[profile.avatarId] ?? AVATAR_OPTIONS[0];
  const winRate =
    profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authMode === 'register') {
      const ok = await onRegister(username, password, displayName, selectedAvatar);
      if (ok) {
        setPassword('');
      }
    } else {
      const ok = await onLogin(username, password);
      if (ok) {
        setPassword('');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2.5 sm:p-5">
      <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-[#181310] border border-[#d4a84f]/45 shadow-2xl p-3.5 sm:p-6 flex flex-col gap-3 sm:gap-4">
        {/* Top Header + Wallet Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-xl font-black border-2 shrink-0"
              style={{
                backgroundColor: currentAvatar.bg,
                borderColor: currentAvatar.ring,
                color: '#fff8ec',
              }}
            >
              {currentAvatar.symbol}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-[#f8f1e4]">
                  {profile.displayName}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-[#2c221a] border border-[#d4a84f]/40 text-[10px] font-bold text-[#f6d07a]">
                  {profile.equipped.titleBadge}
                </span>
              </div>
              <p className="text-[11px] text-[#b5a48e] font-mono-num">
                سطح {profile.level} · امتیاز رتبه: {profile.rating} ·{' '}
                {profile.isRegistered ? `@${profile.username}` : 'حساب مهمان'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Coin Wallet Pill */}
            <div className="min-h-[40px] px-3 rounded-xl bg-[#251d17] border border-[#d4a84f]/45 flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#f6d07a]" />
              <span className="text-sm font-black font-mono-num text-[#f6d07a]">
                {profile.coins.toLocaleString('fa-IR')}
              </span>
              <span className="text-[11px] text-[#cbbca8]">سکه</span>
            </div>

            <button
              type="button"
              aria-label="بستن پنجره"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#271e19] hover:bg-[#352922] text-[#e8dccb] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main 3-Tab Navigation Bar */}
        <div className="grid grid-cols-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClearFeedback();
              setActiveTab('shop');
            }}
            className={`min-h-[42px] px-2 rounded-xl border text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'shop'
                ? 'bg-[#d4a84f] text-[#181310] border-[#d4a84f]'
                : 'bg-[#221a15] text-[#e6d7c3] border-white/10 hover:border-[#d4a84f]/45'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>فروشگاه آیتم‌ها</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearFeedback();
              setActiveTab('leaderboard');
            }}
            className={`min-h-[42px] px-2 rounded-xl border text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'leaderboard'
                ? 'bg-[#d4a84f] text-[#181310] border-[#d4a84f]'
                : 'bg-[#221a15] text-[#e6d7c3] border-white/10 hover:border-[#d4a84f]/45'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>لیدربورد سراسری</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearFeedback();
              setActiveTab('account');
            }}
            className={`min-h-[42px] px-2 rounded-xl border text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'account'
                ? 'bg-[#d4a84f] text-[#181310] border-[#d4a84f]'
                : 'bg-[#221a15] text-[#e6d7c3] border-white/10 hover:border-[#d4a84f]/45'
            }`}
          >
            <User className="w-4 h-4" />
            <span>{profile.isRegistered ? 'پروفایل من' : 'ثبت‌نام / ورود'}</span>
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`rounded-xl px-3.5 py-2 text-xs font-bold flex items-center justify-between shrink-0 border ${
              feedback.type === 'success'
                ? 'bg-[#193827] border-[#42b874] text-[#d8f8e3]'
                : 'bg-[#4c1e1a] border-[#c94a3c] text-[#ffd7d2]'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={onClearFeedback} className="text-xs underline mr-2">
              بستن
            </button>
          </div>
        )}

        {/* Scrollable Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3.5 pl-0.5">
          {/* ================= TAB 1: SHOP & 3D ITEMS ================= */}
          {activeTab === 'shop' && (
            <>
              {/* Daily Reward & Coin Top-up Banner */}
              <div className="rounded-xl bg-[#231b15] border border-[#d4a84f]/35 p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <Gift className="w-5 h-5 text-[#f6d07a] shrink-0" />
                  <div>
                    <div className="text-xs sm:text-sm font-black text-[#f8f1e4]">
                      خزانه سکه و پاداش روزانه دیوان
                    </div>
                    <p className="text-[11px] text-[#b5a48e]">
                      با بردن هر بازی (+۸۵ سکه) یا دریافت هدیه روزانه، میز و مهره‌های سه‌بعدی خود را سفارشی کنید.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClaimDailyReward}
                    className="min-h-[38px] px-3 rounded-xl bg-[#2d7a4f] hover:bg-[#35915e] text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    <span>پاداش روزانه (+۲۵۰)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onClaimFreeBundle(350)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#34281f] hover:bg-[#453529] border border-[#d4a84f]/40 text-[#f6d07a] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>بسته سکه رایگان (+۳۵۰)</span>
                  </button>
                </div>
              </div>

              {/* Category Filter */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setShopCategory(cat.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border transition-colors ${
                      shopCategory === cat.id
                        ? 'bg-[#2e231a] border-[#d4a84f] text-[#f6d07a]'
                        : 'bg-[#201914] border-white/10 text-[#cbbca8] hover:border-[#d4a84f]/40'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Shop Items Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredItems.map((item) => {
                  const owned = profile.ownedItemIds.includes(item.id);
                  const equipped = isItemEquipped(item);
                  const rarity = RARITY_STYLES[item.rarity];
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl bg-[#211a15] border ${
                        equipped ? 'border-[#d4a84f]' : rarity.borderClass
                      } p-3.5 flex flex-col justify-between gap-3`}
                    >
                      <div className="flex items-start gap-3">
                        {/* 3D Material Dual-Swatch Preview */}
                        <div
                          className="w-12 h-12 rounded-xl border border-white/25 shrink-0 relative overflow-hidden shadow-inner"
                          style={{
                            background: `linear-gradient(135deg, ${item.previewColors[0]} 0%, ${item.previewColors[0]} 52%, ${item.previewColors[1]} 52%, ${item.previewColors[1]} 100%)`,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <h3 className="text-xs sm:text-sm font-black text-[#f8f1e4] truncate">
                              {item.nameFa}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${rarity.badgeClass}`}
                            >
                              {rarity.label}
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold text-[#d4a84f] mt-0.5">
                            {item.subtitleFa}
                          </div>
                          <p className="text-[11px] text-[#b5a48e] mt-1 leading-relaxed">
                            {item.descriptionFa}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/5">
                        <div className="flex items-center gap-1.5 text-xs font-mono-num">
                          {item.priceCoins === 0 ? (
                            <span className="text-[#63e28a] font-bold">پیش‌فرض (رایگان)</span>
                          ) : (
                            <>
                              <Coins className="w-3.5 h-3.5 text-[#f6d07a]" />
                              <span className="font-black text-[#f6d07a]">
                                {item.priceCoins.toLocaleString('fa-IR')}
                              </span>
                              <span className="text-[#b5a48e]">سکه</span>
                            </>
                          )}
                        </div>

                        {equipped ? (
                          <span className="min-h-[36px] px-3 rounded-xl bg-[#2b221b] border border-[#d4a84f]/50 text-[#f6d07a] text-xs font-bold flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>فعال روی میز</span>
                          </span>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => onEquipItem(item.id)}
                            className="min-h-[36px] px-3.5 rounded-xl bg-[#2e231a] hover:bg-[#3b2d22] border border-[#d4a84f] text-[#fff8ec] text-xs font-bold"
                          >
                            فعال‌سازی
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onBuyItem(item.id)}
                            className="min-h-[36px] px-3.5 rounded-xl bg-[#d4a84f] hover:bg-[#e1b862] text-[#181310] text-xs font-black flex items-center gap-1.5"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>خرید و نصب</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ================= TAB 2: GLOBAL LEADERBOARD ================= */}
          {activeTab === 'leaderboard' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#221a15] border border-white/10 rounded-xl p-3">
                <div className="text-xs font-bold text-[#e6d7c3]">
                  مرتب‌سازی برترین بازیکنان دیوان بر اساس:
                </div>
                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'rating' as const, label: 'امتیاز رتبه (ELO)' },
                    { id: 'wins' as const, label: 'تعداد پیروزی' },
                    { id: 'coins' as const, label: 'ثروت سکه' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setLbSort(s.id)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition-colors ${
                        lbSort === s.id
                          ? 'bg-[#d4a84f] text-[#181310]'
                          : 'bg-[#2c221b] text-[#cbbca8] hover:text-[#fff8ec]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {leaderboard.map((entry, idx) => {
                  const av = AVATAR_OPTIONS[entry.avatarId] ?? AVATAR_OPTIONS[0];
                  const isMe = entry.id === profile.id || entry.isCurrentUser;
                  const rankMedal =
                    idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`;
                  const wr =
                    entry.gamesPlayed > 0
                      ? Math.round((entry.wins / entry.gamesPlayed) * 100)
                      : 0;

                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 ${
                        isMe
                          ? 'bg-[#2d2219] border-[#d4a84f]'
                          : idx < 3
                          ? 'bg-[#231b15] border-[#d4a84f]/30'
                          : 'bg-[#1f1813] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-center font-black font-mono-num text-sm text-[#f6d07a] shrink-0">
                          {rankMedal}
                        </span>
                        <div
                          className="w-9 h-9 rounded-xl border flex items-center justify-center text-base font-bold shrink-0"
                          style={{
                            backgroundColor: av.bg,
                            borderColor: av.ring,
                            color: '#fff8ec',
                          }}
                        >
                          {av.symbol}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-black text-[#f8f1e4] truncate">
                              {entry.displayName}
                            </span>
                            {isMe && (
                              <span className="px-1.5 py-0.5 rounded bg-[#d4a84f] text-[#181310] text-[10px] font-black">
                                شما
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-[#2a211b] border border-white/10 text-[10px] text-[#f6d07a]">
                              {entry.titleBadge}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#b5a48e] font-mono-num">
                            سطح {entry.level} · {entry.wins} برد از {entry.gamesPlayed} بازی ({wr}٪)
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 font-mono-num text-right">
                        <div>
                          <div className="text-[10px] text-[#a89680]">امتیاز</div>
                          <div className="text-sm font-black text-[#f6d07a]">{entry.rating}</div>
                        </div>
                        <div className="hidden sm:block">
                          <div className="text-[10px] text-[#a89680]">سکه</div>
                          <div className="text-xs font-bold text-[#e6d7c3]">
                            {entry.coins.toLocaleString('fa-IR')}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ================= TAB 3: ACCOUNT & REGISTRATION ================= */}
          {activeTab === 'account' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left Column: Auth Form or Profile Editor */}
              <div className="rounded-xl bg-[#221a15] border border-white/10 p-4 flex flex-col gap-3.5">
                {!profile.isRegistered ? (
                  <>
                    <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-[#d4a84f]" />
                        <h3 className="text-sm font-black text-[#f8f1e4]">
                          {authMode === 'register'
                            ? 'ثبت‌نام حساب رسمی (+۳۰۰ سکه هدیه)'
                            : 'ورود به حساب کاربری'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClearFeedback();
                          setAuthMode((m) => (m === 'register' ? 'login' : 'register'));
                        }}
                        className="text-xs font-bold text-[#f6d07a] underline"
                      >
                        {authMode === 'register' ? 'حساب دارید؟ ورود' : 'ثبت‌نام حساب جدید'}
                      </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
                      {authMode === 'register' && (
                        <>
                          <div className="flex flex-col gap-1">
                            <label className="text-xs font-bold text-[#cbbca8]">
                              نام نمایشی شما در لیدربورد و اتاق‌ها
                            </label>
                            <input
                              type="text"
                              value={displayName}
                              onChange={(e) => setDisplayName(e.target.value)}
                              maxLength={24}
                              placeholder="مثلاً آرش کمانگیر"
                              className="min-h-[42px] rounded-xl bg-[#181310] border border-white/15 px-3 text-xs sm:text-sm text-[#f8f1e4] focus:outline-none focus:border-[#d4a84f]"
                            />
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <span className="text-xs font-bold text-[#cbbca8]">انتخاب نشان آواتار</span>
                            <div className="grid grid-cols-4 gap-2">
                              {AVATAR_OPTIONS.map((av) => (
                                <button
                                  key={av.id}
                                  type="button"
                                  onClick={() => setSelectedAvatar(av.id)}
                                  className={`min-h-[42px] rounded-xl border flex items-center justify-center gap-1.5 text-sm font-bold transition-transform ${
                                    selectedAvatar === av.id
                                      ? 'border-[#d4a84f] scale-105 bg-[#2e231a]'
                                      : 'border-white/10 bg-[#181310]'
                                  }`}
                                >
                                  <span>{av.symbol}</span>
                                  <span className="text-[10px] text-[#cbbca8]">{av.label.split(' ')[0]}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-bold text-[#cbbca8]">
                          نام کاربری (انگلیسی)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          maxLength={24}
                          placeholder="arash_player"
                          className="min-h-[42px] rounded-xl bg-[#181310] border border-white/15 px-3 text-xs sm:text-sm font-mono-num text-[#f8f1e4] focus:outline-none focus:border-[#d4a84f]"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-bold text-[#cbbca8]">رمز عبور</label>
                        <input
                          type="password"
                          dir="ltr"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          maxLength={32}
                          placeholder="••••••"
                          className="min-h-[42px] rounded-xl bg-[#181310] border border-white/15 px-3 text-xs sm:text-sm font-mono-num text-[#f8f1e4] focus:outline-none focus:border-[#d4a84f]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="min-h-[44px] rounded-xl bg-[#d4a84f] hover:bg-[#e1b862] text-[#181310] font-black text-sm flex items-center justify-center gap-2 mt-1"
                      >
                        {authMode === 'register' ? (
                          <>
                            <UserPlus className="w-4 h-4" />
                            <span>ثبت‌نام و دریافت ۳۰۰ سکه هدیه</span>
                          </>
                        ) : (
                          <>
                            <LogIn className="w-4 h-4" />
                            <span>ورود به حساب کاربری</span>
                          </>
                        )}
                      </button>
                    </form>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                      <h3 className="text-sm font-black text-[#f8f1e4]">
                        ویرایش پروفایل رسمی (@{profile.username})
                      </h3>
                      <button
                        type="button"
                        onClick={onLogout}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#3a201d] hover:bg-[#4f2b27] text-[#ffd7d2] text-xs font-bold flex items-center gap-1"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>خروج</span>
                      </button>
                    </div>

                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-bold text-[#cbbca8]">نام نمایشی</label>
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          maxLength={24}
                          className="min-h-[42px] rounded-xl bg-[#181310] border border-white/15 px-3 text-sm text-[#f8f1e4] focus:outline-none focus:border-[#d4a84f]"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-bold text-[#cbbca8]">نشان آواتار</span>
                        <div className="grid grid-cols-4 gap-2">
                          {AVATAR_OPTIONS.map((av) => (
                            <button
                              key={av.id}
                              type="button"
                              onClick={() => setSelectedAvatar(av.id)}
                              className={`min-h-[42px] rounded-xl border flex items-center justify-center gap-1.5 text-sm font-bold ${
                                selectedAvatar === av.id
                                  ? 'border-[#d4a84f] bg-[#2e231a]'
                                  : 'border-white/10 bg-[#181310]'
                              }`}
                            >
                              <span>{av.symbol}</span>
                              <span className="text-[10px] text-[#cbbca8]">{av.label.split(' ')[0]}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onUpdateProfile(displayName, selectedAvatar)}
                        className="min-h-[44px] rounded-xl bg-[#d4a84f] hover:bg-[#e1b862] text-[#181310] font-black text-sm"
                      >
                        ذخیره تغییرات پروفایل
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Right Column: Player Career Statistics & Active Cosmetics */}
              <div className="rounded-xl bg-[#221a15] border border-white/10 p-4 flex flex-col gap-3.5">
                <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
                  <Award className="w-4 h-4 text-[#d4a84f]" />
                  <h3 className="text-sm font-black text-[#f8f1e4]">کارنامه و آمار کلی شما</h3>
                </div>

                <div className="grid grid-cols-2 gap-2.5 font-mono-num">
                  <div className="rounded-xl bg-[#181310] border border-white/10 p-3">
                    <div className="text-[11px] text-[#a89680]">امتیاز رتبه‌بندی (ELO)</div>
                    <div className="text-lg font-black text-[#f6d07a] mt-0.5">{profile.rating}</div>
                  </div>
                  <div className="rounded-xl bg-[#181310] border border-white/10 p-3">
                    <div className="text-[11px] text-[#a89680]">سطح و تجربه (XP)</div>
                    <div className="text-lg font-black text-[#47d1b6] mt-0.5">
                      سطح {profile.level} ({profile.xp} XP)
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#181310] border border-white/10 p-3">
                    <div className="text-[11px] text-[#a89680]">تعداد کل بردها</div>
                    <div className="text-lg font-black text-[#63e28a] mt-0.5">
                      {profile.wins} از {profile.gamesPlayed} ({winRate}٪)
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#181310] border border-white/10 p-3">
                    <div className="text-[11px] text-[#a89680]">آیتم‌های بازشده</div>
                    <div className="text-lg font-black text-[#f8f1e4] mt-0.5">
                      {profile.ownedItemIds.length} از {SHOP_ITEMS.length}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#181310] border border-[#d4a84f]/25 p-3 flex flex-col gap-1.5 text-xs">
                  <span className="font-bold text-[#d4a84f]">چیدمان سه‌بعدی فعال روی میز شما:</span>
                  <div className="flex items-center justify-between text-[#e6d7c3]">
                    <span>پوسته میز:</span>
                    <span className="font-bold text-[#f6d07a]">
                      {SHOP_ITEMS.find((i) => i.id === profile.equipped.tableSkin)?.nameFa}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#e6d7c3]">
                    <span>ست مهره‌ها:</span>
                    <span className="font-bold text-[#f6d07a]">
                      {SHOP_ITEMS.find((i) => i.id === profile.equipped.pieceSkin)?.nameFa}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#e6d7c3]">
                    <span>پوسته تاس:</span>
                    <span className="font-bold text-[#f6d07a]">
                      {SHOP_ITEMS.find((i) => i.id === profile.equipped.diceSkin)?.nameFa}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
