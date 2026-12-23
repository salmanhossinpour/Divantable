import React from 'react';
import { BookOpen, Coins, Download, Globe, Play, ShoppingBag, Trophy, User, Users, Bot } from 'lucide-react';
import type { GameType, PlayMode } from '../game/types.ts';
import { AVATAR_OPTIONS, type UserProfile } from '../game/profileStore.ts';
import type { HubTab } from './CommunityHubModal.tsx';

interface TitleScreenProps {
  selectedGame: GameType;
  selectedMode: PlayMode;
  playerCount: number;
  profile: UserProfile;
  isPWAInstallable: boolean;
  onSelectGame: (game: GameType) => void;
  onSelectMode: (mode: PlayMode) => void;
  onSelectPlayerCount: (count: number) => void;
  onStartLocalOrAI: () => void;
  onOpenOnlineLobby: () => void;
  onOpenGuide: () => void;
  onOpenHub: (tab: HubTab) => void;
  onInstallPWA: () => void;
}

const GAME_OPTIONS: { id: GameType; title: string; subtitle: string }[] = [
  { id: 'ludo', title: 'منچ سه‌بعدی', subtitle: '۲ تا ۴ نفره' },
  { id: 'snakes', title: 'مار و پله', subtitle: 'تخته ۱۰۰ خانه' },
  { id: 'backgammon', title: 'تخته نرد', subtitle: '۲ نفره اصیل' },
  { id: 'chess', title: 'شطرنج ۳بعدی', subtitle: 'استراتژیک' },
  { id: 'othello', title: 'اتللو ۳بعدی', subtitle: 'مهره برگردان' },
  { id: 'connect4', title: '۴ در ردیف', subtitle: 'مهره ستونی' },
  { id: 'checkers', title: 'چکرز ۳بعدی', subtitle: 'پرش و شاه' },
  { id: 'morris', title: 'دوز ۹ تایی', subtitle: '۳ ردیف و حذف' },
  { id: 'mancala', title: 'منقله ۳بعدی', subtitle: 'سنگ و انبار' },
  { id: 'mastermind', title: 'فکروبکر ۳بعدی', subtitle: 'حدس رمز ۴ رنگی' },
  { id: 'dots', title: 'نقطه‌بازی ۳بعدی', subtitle: 'ساخت خانه و خط' },
  { id: 'gomoku', title: 'پنج در ردیف', subtitle: 'گوموکو استراتژیک' },
  { id: 'quoridor', title: 'دیوار و دالان', subtitle: 'کریدور ۳بعدی' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedGame,
  selectedMode,
  playerCount,
  profile,
  isPWAInstallable,
  onSelectGame,
  onSelectMode,
  onSelectPlayerCount,
  onStartLocalOrAI,
  onOpenOnlineLobby,
  onOpenGuide,
  onOpenHub,
  onInstallPWA,
}) => {
  const supportsMultiCount = selectedGame === 'ludo' || selectedGame === 'snakes';
  const effectivePlayers = supportsMultiCount ? playerCount : 2;
  const currentAvatar = AVATAR_OPTIONS[profile.avatarId] ?? AVATAR_OPTIONS[0];

  const handlePrimaryClick = () => {
    if (selectedMode === 'online') {
      onOpenOnlineLobby();
    } else {
      onStartLocalOrAI();
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-6">
      {/* Asymmetric panel positioned on calm side so center 3D board remains visible */}
      <div className="flex-1 flex items-center justify-center lg:justify-start min-h-0">
        <div
          className="pointer-events-auto w-full max-w-[445px] max-h-[91vh] overflow-y-auto rounded-2xl bg-[#181310]/94 border border-[#d4a84f]/30 shadow-2xl p-3.5 sm:p-4.5 flex flex-col gap-2.5"
          style={{ boxShadow: '0 24px 60px rgba(0,0,0,0.65)' }}
        >
          {/* Bespoke inline SVG emblem + Title lockup */}
          <div className="flex items-center justify-between gap-2 border-b border-[#d4a84f]/20 pb-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <svg
                viewBox="0 0 64 64"
                className="w-10 h-10 shrink-0"
                aria-hidden="true"
              >
                <polygon
                  points="32,4 58,19 58,45 32,60 6,45 6,19"
                  fill="#241c17"
                  stroke="#d4a84f"
                  strokeWidth="2.5"
                />
                <polygon
                  points="32,12 50,22.5 50,41.5 32,52 14,41.5 14,22.5"
                  fill="none"
                  stroke="#d4a84f"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
                <circle cx="32" cy="32" r="9" fill="#d4a84f" />
                <circle cx="32" cy="32" r="4" fill="#181310" />
              </svg>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#f8f1e4]">
                  دیوان تخته و مهره
                </h1>
                <p className="text-[11px] text-[#c7b8a3] truncate">
                  مجموعه ۱۳ بازی رومیزی سه‌بعدی آنلاین و آفلاین
                </p>
              </div>
            </div>

            {/* Quick Account / Coin Pill */}
            <button
              type="button"
              onClick={() => onOpenHub('account')}
              className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-[#d4a84f]/40 flex items-center gap-2 shrink-0 transition-colors"
            >
              <span
                className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold border"
                style={{
                  backgroundColor: currentAvatar.bg,
                  borderColor: currentAvatar.ring,
                  color: '#fff8ec',
                }}
              >
                {currentAvatar.symbol}
              </span>
              <div className="text-right">
                <div className="text-[11px] font-bold text-[#f8f1e4] max-w-[85px] truncate">
                  {profile.displayName}
                </div>
                <div className="text-[10px] font-mono-num text-[#f6d07a] flex items-center gap-1">
                  <Coins className="w-3 h-3" />
                  <span>{profile.coins.toLocaleString('fa-IR')}</span>
                </div>
              </div>
            </button>
          </div>

          {/* Game Type Selector */}
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#d4a84f]">انتخاب بازی</span>
            <div className="grid grid-cols-2 gap-1.5">
              {GAME_OPTIONS.map((g, idx) => {
                const active = selectedGame === g.id;
                const isLastOdd = GAME_OPTIONS.length % 2 === 1 && idx === GAME_OPTIONS.length - 1;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGame(g.id)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl flex flex-col justify-center border transition-colors ${
                      isLastOdd ? 'col-span-2 items-center text-center' : 'text-right'
                    } ${
                      active
                        ? 'bg-[#2e231a] border-[#d4a84f] text-[#fff8ec]'
                        : 'bg-[#201914] border-white/10 text-[#cfc2b0] hover:border-[#d4a84f]/50'
                    }`}
                  >
                    <span className="font-bold text-xs whitespace-nowrap">{g.title}</span>
                    <span className="text-[10px] text-[#b5a48e] whitespace-nowrap">{g.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode & Player Count */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[#d4a84f]">حالت بازی</span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onSelectMode('ai')}
                className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  selectedMode === 'ai'
                    ? 'bg-[#d4a84f] text-[#181310] border-[#d4a84f]'
                    : 'bg-[#201914] text-[#d9cebf] border-white/10 hover:border-[#d4a84f]/50'
                }`}
              >
                <Bot className="w-4 h-4" />
                <span className="whitespace-nowrap">با ربات</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('local')}
                className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  selectedMode === 'local'
                    ? 'bg-[#d4a84f] text-[#181310] border-[#d4a84f]'
                    : 'bg-[#201914] text-[#d9cebf] border-white/10 hover:border-[#d4a84f]/50'
                }`}
              >
                <Users className="w-4 h-4" />
                <span className="whitespace-nowrap">محلی</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('online')}
                className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  selectedMode === 'online'
                    ? 'bg-[#d4a84f] text-[#181310] border-[#d4a84f]'
                    : 'bg-[#201914] text-[#d9cebf] border-white/10 hover:border-[#d4a84f]/50'
                }`}
              >
                <Globe className="w-4 h-4" />
                <span className="whitespace-nowrap">آنلاین</span>
              </button>
            </div>

            {supportsMultiCount && selectedMode !== 'online' && (
              <div className="flex items-center justify-between bg-[#201914] border border-white/10 rounded-xl px-3 py-1.5">
                <span className="text-xs font-semibold text-[#cbbca8]">تعداد بازیکنان</span>
                <div className="flex items-center gap-1.5">
                  {[2, 3, 4].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => onSelectPlayerCount(cnt)}
                      className={`min-w-[36px] min-h-[32px] rounded-lg text-xs font-bold tabular-nums transition-colors ${
                        effectivePlayers === cnt
                          ? 'bg-[#d4a84f] text-[#181310]'
                          : 'bg-[#2c221b] text-[#d9cebf] hover:bg-[#3a2d24]'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Primary Start CTA + Shop / Leaderboard / Account / Guide Row */}
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              data-start="true"
              onClick={handlePrimaryClick}
              className="w-full min-h-[46px] rounded-xl bg-[#d4a84f] hover:bg-[#e1b862] active:scale-[0.99] text-[#181310] font-black text-base flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              {selectedMode === 'online' ? <Globe className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              <span>{selectedMode === 'online' ? 'ورود به لابی آنلاین' : 'شروع بازی'}</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenHub('shop')}
                className="min-h-[38px] px-2 rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-[#d4a84f]/35 text-[#f6d07a] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">فروشگاه</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenHub('leaderboard')}
                className="min-h-[38px] px-2 rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-[#d4a84f]/35 text-[#f2dfba] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trophy className="w-3.5 h-3.5 text-[#d4a84f] shrink-0" />
                <span className="truncate">لیدربورد</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenHub('account')}
                className="min-h-[38px] px-2 rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-[#d4a84f]/35 text-[#f2dfba] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <User className="w-3.5 h-3.5 text-[#47d1b6] shrink-0" />
                <span className="truncate">{profile.isRegistered ? 'پروفایل' : 'ثبت‌نام'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenGuide}
              className="w-full min-h-[36px] rounded-xl bg-[#201914] hover:bg-[#2b221b] border border-white/15 text-[#e6d7c3] font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#d4a84f]" />
              <span>آموزش و قوانین بازی‌ها</span>
            </button>

            {isPWAInstallable && (
              <button
                type="button"
                onClick={onInstallPWA}
                className="w-full min-h-[36px] rounded-xl bg-[#241c17] hover:bg-[#2f251e] border border-[#d4a84f]/40 text-[#f2dfba] font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>نصب نسخه اپلیکیشن (اندروید / دسکتاپ)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="text-center text-xs text-[#cbbca8]/90 tracking-wide">
        لمس یا کلیک روی مهره برای حرکت · چرخش دوربین با کشیدن صفحه · Space ریختن تاس · Esc توقف
      </div>
    </div>
  );
};
