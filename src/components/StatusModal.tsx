import React from 'react';
import { BookOpen, Coins, Crown, Home, Play, RotateCcw, ShoppingBag, Trophy } from 'lucide-react';
import type { GameType, UnifiedGameState } from '../game/types.ts';

interface StatusModalProps {
  mode: 'paused' | 'gameover';
  gameState: UnifiedGameState;
  isOnline: boolean;
  mySeatIndex?: number | null;
  onResume: () => void;
  onRestart: () => void;
  onSwitchGame: (game: GameType) => void;
  onOpenGuide: () => void;
  onOpenShop?: () => void;
  onOpenLeaderboard?: () => void;
  onReturnToTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  mode,
  gameState,
  isOnline,
  mySeatIndex = 0,
  onResume,
  onRestart,
  onSwitchGame,
  onOpenGuide,
  onOpenShop,
  onOpenLeaderboard,
  onReturnToTitle,
}) => {
  const winnerSeat =
    gameState.winnerIndex !== null ? gameState.players[gameState.winnerIndex] : null;
  const activeSeatIdx = isOnline ? (mySeatIndex ?? 0) : 0;
  const didPlayerWin = gameState.winnerIndex === activeSeatIdx;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#1a1411] border border-[#d4a84f]/45 shadow-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3 border-b border-white/10 pb-4">
          {mode === 'gameover' ? (
            <div className="w-11 h-11 rounded-xl bg-[#d4a84f]/20 border border-[#d4a84f]/50 flex items-center justify-center text-[#f6d07a]">
              <Trophy className="w-6 h-6" />
            </div>
          ) : null}
          <div>
            <h2 className="text-xl font-black text-[#f8f1e4]">
              {mode === 'gameover'
                ? winnerSeat
                  ? `برنده: ${winnerSeat.name}`
                  : 'پایان بازی'
                : 'توقف بازی'}
            </h2>
            <p className="text-xs text-[#cbbca8] mt-0.5">
              {mode === 'gameover'
                ? gameState.lastEvent
                : 'می‌توانید بازی را ادامه دهید یا بازی دیگری انتخاب کنید.'}
            </p>
          </div>
        </div>

        {/* Match Reward Banner on GameOver */}
        {mode === 'gameover' && (
          <div className="rounded-xl bg-[#241c16] border border-[#d4a84f]/40 p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Coins className="w-5 h-5 text-[#f6d07a] shrink-0" />
              <div>
                <div className="text-xs font-black text-[#f8f1e4]">
                  {didPlayerWin ? 'پاداش پیروزی در میدان!' : 'پاداش تکمیل مسابقه'}
                </div>
                <div className="text-[11px] text-[#cbbca8]">
                  به کیف پول و رتبه حساب شما اضافه شد
                </div>
              </div>
            </div>
            <div className="text-left font-mono-num">
              <div className="text-xs font-black text-[#f6d07a]">
                +{didPlayerWin ? 85 : 25} سکه
              </div>
              <div className="text-[11px] font-bold text-[#6ee7b7]">
                {didPlayerWin ? '+24 رتبه ELO' : '+20 XP'}
              </div>
            </div>
          </div>
        )}

        {/* Tabular stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#231b16] border border-white/10 p-3">
            <div className="text-[11px] text-[#a89680]">نوع بازی</div>
            <div className="text-sm font-bold text-[#f8f1e4] mt-0.5">
              {gameState.gameType === 'ludo'
                ? 'منچ سه‌بعدی'
                : gameState.gameType === 'snakes'
                ? 'مار و پله سه‌بعدی'
                : gameState.gameType === 'backgammon'
                ? 'تخته نرد سه‌بعدی'
                : gameState.gameType === 'chess'
                ? 'شطرنج سه‌بعدی'
                : gameState.gameType === 'othello'
                ? 'اتللو سه‌بعدی'
                : gameState.gameType === 'connect4'
                ? '۴ در ردیف سه‌بعدی'
                : gameState.gameType === 'checkers'
                ? 'چکرز سه‌بعدی'
                : gameState.gameType === 'morris'
                ? 'دوز ۹ تایی سه‌بعدی'
                : gameState.gameType === 'mancala'
                ? 'منقله سه‌بعدی'
                : gameState.gameType === 'dots'
                ? 'نقطه‌بازی سه‌بعدی'
                : gameState.gameType === 'gomoku'
                ? 'پنج در ردیف سه‌بعدی'
                : gameState.gameType === 'quoridor'
                ? 'دیوار و دالان سه‌بعدی'
                : 'فکروبکر سه‌بعدی'}
            </div>
          </div>
          <div className="rounded-xl bg-[#231b16] border border-white/10 p-3">
            <div className="text-[11px] text-[#a89680]">تعداد نوبت‌ها</div>
            <div className="text-sm font-black font-mono-num text-[#f6d07a] mt-0.5">
              {gameState.turnCount}
            </div>
          </div>
        </div>

        {mode === 'paused' && !isOnline && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-[#d4a84f]">تغییر سریع بازی</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(['ludo', 'snakes', 'backgammon', 'chess', 'othello', 'connect4', 'checkers', 'morris', 'mancala', 'mastermind', 'dots', 'gomoku', 'quoridor'] as GameType[]).map((gt) => (
                <button
                  key={gt}
                  type="button"
                  onClick={() => onSwitchGame(gt)}
                  className={`min-h-[36px] rounded-xl border text-xs font-bold ${
                    gameState.gameType === gt
                      ? 'bg-[#d4a84f] text-[#181310] border-[#d4a84f]'
                      : 'bg-[#251d17] text-[#e6d7c3] border-white/10 hover:border-[#d4a84f]/40'
                  }`}
                >
                  {gt === 'ludo'
                    ? 'منچ'
                    : gt === 'snakes'
                    ? 'مار و پله'
                    : gt === 'backgammon'
                    ? 'تخته نرد'
                    : gt === 'chess'
                    ? 'شطرنج'
                    : gt === 'othello'
                    ? 'اتللو'
                    : gt === 'connect4'
                    ? '۴ در ردیف'
                    : gt === 'checkers'
                    ? 'چکرز'
                    : gt === 'morris'
                    ? 'دوز ۹ تایی'
                    : gt === 'mancala'
                    ? 'منقله'
                    : gt === 'dots'
                    ? 'نقطه‌بازی'
                    : gt === 'gomoku'
                    ? 'پنج در ردیف'
                    : gt === 'quoridor'
                    ? 'دیوار و دالان'
                    : 'فکروبکر'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] rounded-xl bg-[#d4a84f] hover:bg-[#e1b862] text-[#181310] font-black text-sm flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>ادامه بازی</span>
            </button>
          ) : (
            !isOnline && (
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full min-h-[46px] rounded-xl bg-[#d4a84f] hover:bg-[#e1b862] text-[#181310] font-black text-sm flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>بازی مجدد</span>
              </button>
            )
          )}

          {mode === 'paused' && !isOnline && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full min-h-[42px] rounded-xl bg-[#271e19] hover:bg-[#332720] border border-white/10 text-[#f5efe6] font-bold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>شروع از اول</span>
            </button>
          )}

          {(onOpenShop || onOpenLeaderboard) && (
            <div className="grid grid-cols-2 gap-2">
              {onOpenShop && (
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="min-h-[42px] rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-[#d4a84f]/35 text-[#f6d07a] font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>فروشگاه آیتم</span>
                </button>
              )}
              {onOpenLeaderboard && (
                <button
                  type="button"
                  onClick={onOpenLeaderboard}
                  className="min-h-[42px] rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-[#d4a84f]/35 text-[#f2dfba] font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Crown className="w-4 h-4 text-[#d4a84f]" />
                  <span>لیدربورد</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenGuide}
            className="w-full min-h-[42px] rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-[#d4a84f]/30 text-[#f2dfba] font-bold text-sm flex items-center justify-center gap-2"
          >
            <BookOpen className="w-4 h-4 text-[#d4a84f]" />
            <span>آموزش این بازی</span>
          </button>

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full min-h-[42px] rounded-xl bg-[#221a15] hover:bg-[#2d221c] border border-white/10 text-[#cbbca8] font-bold text-sm flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4" />
            <span>بازگشت به صفحه اصلی</span>
          </button>
        </div>
      </div>
    </div>
  );
};
