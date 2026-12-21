import { useCallback, useEffect, useState } from 'react';
import {
  calculateLevelFromXp,
  createDefaultUserProfile,
  INITIAL_LEADERBOARD_SEED,
  SHOP_ITEMS,
  type DiceSkinId,
  type LeaderboardEntry,
  type PieceSkinId,
  type TableSkinId,
  type UserProfile,
} from '../game/profileStore.ts';
import type { GameType } from '../game/types.ts';

const STORAGE_KEY = 'divan_user_profile_v1';
const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/$/, '');

function loadStoredProfile(): UserProfile {
  if (typeof window === 'undefined') {
    return createDefaultUserProfile('guest_local');
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile;
      if (parsed && typeof parsed.id === 'string') {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  const randomId = `u_${Math.random().toString(36).slice(2, 10)}`;
  const initial = createDefaultUserProfile(randomId);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function saveStoredProfile(profile: UserProfile) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function useUserAccount() {
  const [profile, setProfile] = useState<UserProfile>(() => loadStoredProfile());
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD_SEED);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const updateAndPersist = useCallback((next: UserProfile) => {
    setProfile(next);
    saveStoredProfile(next);
  }, []);

  const clearFeedback = useCallback(() => setFeedback(null), []);

  // Sync with backend on mount (skip on static hosts unless VITE_API_URL is set)
  useEffect(() => {
    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const isStaticWithoutApi =
      !API_BASE &&
      (host.endsWith('.github.io') || host.endsWith('.pages.dev') || host.endsWith('.netlify.app'));
    if (isStaticWithoutApi) return;

    let active = true;
    fetch(`${API_BASE}/api/profile/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: profile.id, displayName: profile.displayName }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.profile) {
          // Keep higher coins/XP if user played offline
          const serverProf = data.profile as UserProfile;
          const merged: UserProfile =
            serverProf.isRegistered || serverProf.gamesPlayed >= profile.gamesPlayed
              ? serverProf
              : profile;
          updateAndPersist(merged);
        }
      })
      .catch(() => {
        // Offline PWA fallback
      });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const fetchLeaderboard = useCallback(
    async (sortBy: 'rating' | 'wins' | 'coins' = 'rating') => {
      try {
        const res = await fetch(`${API_BASE}/api/leaderboard?sortBy=${sortBy}&userId=${encodeURIComponent(profile.id)}`);
        if (res.ok) {
          const data = (await res.json()) as { leaderboard: LeaderboardEntry[] };
          if (Array.isArray(data.leaderboard)) {
            setLeaderboard(data.leaderboard);
            return;
          }
        }
      } catch {
        // Offline fallback leaderboard
      }
      const fallback = [...INITIAL_LEADERBOARD_SEED];
      if (!fallback.some((e) => e.id === profile.id)) {
        fallback.push({
          id: profile.id,
          username: profile.username,
          displayName: profile.displayName,
          avatarId: profile.avatarId,
          titleBadge: profile.equipped.titleBadge,
          level: profile.level,
          rating: profile.rating,
          wins: profile.wins,
          gamesPlayed: profile.gamesPlayed,
          coins: profile.coins,
          favoriteGame: 'ludo',
          isCurrentUser: true,
        });
      }
      fallback.sort((a, b) => {
        if (sortBy === 'wins') return b.wins - a.wins || b.rating - a.rating;
        if (sortBy === 'coins') return b.coins - a.coins || b.rating - a.rating;
        return b.rating - a.rating || b.wins - a.wins;
      });
      setLeaderboard(fallback);
    },
    [profile]
  );

  const registerAccount = useCallback(
    async (username: string, password: string, displayName: string, avatarId: number) => {
      setLoading(true);
      setFeedback(null);
      try {
        const res = await fetch(`${API_BASE}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: profile.id,
            username,
            password,
            displayName,
            avatarId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({ type: 'error', text: data.error || 'خطا در ثبت‌نام.' });
          setLoading(false);
          return false;
        }
        updateAndPersist(data.profile as UserProfile);
        setFeedback({
          type: 'success',
          text:
            data.bonusCoins > 0
              ? `حساب شما با موفقیت ثبت شد و ${data.bonusCoins} سکه هدیه عضویت دریافت کردید!`
              : 'حساب کاربری شما با موفقیت به‌روزرسانی شد.',
        });
        setLoading(false);
        return true;
      } catch {
        const cleanUsername = username.trim().toLowerCase();
        const cleanDisplay = displayName.trim();
        if (cleanUsername.length < 3 || !/^[a-z0-9_]+$/.test(cleanUsername)) {
          setFeedback({ type: 'error', text: 'نام کاربری باید بین ۳ تا ۲۴ کاراکتر انگلیسی/عدد باشد.' });
          setLoading(false);
          return false;
        }
        if (password.length < 4 || cleanDisplay.length < 2) {
          setFeedback({ type: 'error', text: 'نام نمایشی و رمز عبور معتبر وارد کنید.' });
          setLoading(false);
          return false;
        }
        const bonus = profile.isRegistered ? 0 : 300;
        const localReg: UserProfile = {
          ...profile,
          username: cleanUsername,
          displayName: cleanDisplay.slice(0, 24),
          avatarId: Math.max(0, Math.min(7, avatarId)),
          isRegistered: true,
          coins: profile.coins + bonus,
        };
        updateAndPersist(localReg);
        setFeedback({
          type: 'success',
          text: bonus > 0
            ? `حساب شما به‌صورت محلی ثبت شد و ${bonus} سکه هدیه دریافت کردید!`
            : 'حساب محلی شما به‌روزرسانی شد.',
        });
        setLoading(false);
        return true;
      }
    },
    [profile, updateAndPersist]
  );

  const loginAccount = useCallback(
    async (username: string, password: string) => {
      setLoading(true);
      setFeedback(null);
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({ type: 'error', text: data.error || 'خطا در ورود به حساب.' });
          setLoading(false);
          return false;
        }
        updateAndPersist(data.profile as UserProfile);
        setFeedback({ type: 'success', text: `خوش آمدید، ${data.profile.displayName}!` });
        setLoading(false);
        return true;
      } catch {
        setFeedback({ type: 'error', text: 'ارتباط با سرور برقرار نشد.' });
        setLoading(false);
        return false;
      }
    },
    [updateAndPersist]
  );

  const logoutToGuest = useCallback(() => {
    const newId = `u_${Math.random().toString(36).slice(2, 10)}`;
    const guest = createDefaultUserProfile(newId);
    updateAndPersist(guest);
    setFeedback({ type: 'success', text: 'از حساب خارج شدید و وارد حالت مهمان شدید.' });
  }, [updateAndPersist]);

  const updateProfileInfo = useCallback(
    async (displayName: string, avatarId: number) => {
      const nextLocal: UserProfile = {
        ...profile,
        displayName: displayName.trim() || profile.displayName,
        avatarId,
      };
      updateAndPersist(nextLocal);
      try {
        const res = await fetch(`${API_BASE}/api/profile/update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: profile.id, displayName, avatarId }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.profile) updateAndPersist(data.profile as UserProfile);
        }
      } catch {
        // local update already applied
      }
      setFeedback({ type: 'success', text: 'مشخصات پروفایل ذخیره شد.' });
    },
    [profile, updateAndPersist]
  );

  const buyShopItem = useCallback(
    async (itemId: string) => {
      const item = SHOP_ITEMS.find((it) => it.id === itemId);
      if (!item) return false;
      if (profile.ownedItemIds.includes(itemId)) {
        setFeedback({ type: 'error', text: 'شما قبلاً این آیتم را دارید.' });
        return false;
      }
      if (profile.coins < item.priceCoins) {
        setFeedback({
          type: 'error',
          text: `سکه کافی ندارید! به ${item.priceCoins - profile.coins} سکه دیگر نیاز دارید.`,
        });
        return false;
      }

      try {
        const res = await fetch(`${API_BASE}/api/shop/buy`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: profile.id, itemId }),
        });
        const data = await res.json();
        if (res.ok && data.profile) {
          updateAndPersist(data.profile as UserProfile);
          setFeedback({ type: 'success', text: `«${item.nameFa}» خریداری و فعال شد!` });
          return true;
        }
      } catch {
        // Offline purchase fallback
      }

      const nextEquipped = { ...profile.equipped };
      if (item.category === 'table_skin') nextEquipped.tableSkin = item.id as TableSkinId;
      else if (item.category === 'piece_skin') nextEquipped.pieceSkin = item.id as PieceSkinId;
      else if (item.category === 'dice_skin') nextEquipped.diceSkin = item.id as DiceSkinId;
      else if (item.category === 'title_badge' && item.badgeText) nextEquipped.titleBadge = item.badgeText;

      const updated: UserProfile = {
        ...profile,
        coins: profile.coins - item.priceCoins,
        ownedItemIds: [...profile.ownedItemIds, item.id],
        equipped: nextEquipped,
      };
      updateAndPersist(updated);
      setFeedback({ type: 'success', text: `«${item.nameFa}» خریداری و فعال شد!` });
      return true;
    },
    [profile, updateAndPersist]
  );

  const equipShopItem = useCallback(
    async (itemId: string) => {
      const item = SHOP_ITEMS.find((it) => it.id === itemId);
      if (!item || !profile.ownedItemIds.includes(itemId)) return;

      const nextEquipped = { ...profile.equipped };
      if (item.category === 'table_skin') nextEquipped.tableSkin = item.id as TableSkinId;
      else if (item.category === 'piece_skin') nextEquipped.pieceSkin = item.id as PieceSkinId;
      else if (item.category === 'dice_skin') nextEquipped.diceSkin = item.id as DiceSkinId;
      else if (item.category === 'title_badge' && item.badgeText) nextEquipped.titleBadge = item.badgeText;

      const updated: UserProfile = {
        ...profile,
        equipped: nextEquipped,
      };
      updateAndPersist(updated);
      setFeedback({ type: 'success', text: `«${item.nameFa}» روی میز بازی فعال شد.` });

      fetch(`${API_BASE}/api/shop/equip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: profile.id, itemId }),
      }).catch(() => {});
    },
    [profile, updateAndPersist]
  );

  const claimDailyReward = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/shop/daily-reward`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: profile.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'پاداش روزانه قبلاً دریافت شده است.' });
        return false;
      }
      updateAndPersist(data.profile as UserProfile);
      setFeedback({ type: 'success', text: `۲۵۰ سکه پاداش روزانه به کیف پول شما اضافه شد!` });
      return true;
    } catch {
      const now = Date.now();
      if (profile.lastDailyClaimAt && now - profile.lastDailyClaimAt < 12 * 3600 * 1000) {
        setFeedback({ type: 'error', text: 'پاداش روزانه قبلاً دریافت شده است.' });
        return false;
      }
      const updated: UserProfile = {
        ...profile,
        coins: profile.coins + 250,
        lastDailyClaimAt: now,
      };
      updateAndPersist(updated);
      setFeedback({ type: 'success', text: '۲۵۰ سکه پاداش روزانه دریافت شد!' });
      return true;
    }
  }, [profile, updateAndPersist]);

  const claimFreeCoinBundle = useCallback(
    async (amount = 350) => {
      try {
        const res = await fetch(`${API_BASE}/api/shop/free-bundle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: profile.id, amount }),
        });
        const data = await res.json();
        if (res.ok && data.profile) {
          updateAndPersist(data.profile as UserProfile);
          setFeedback({ type: 'success', text: `${data.grantedCoins} سکه به حساب شما افزوده شد!` });
          return;
        }
      } catch {
        // fallback
      }
      updateAndPersist({
        ...profile,
        coins: profile.coins + amount,
      });
      setFeedback({ type: 'success', text: `${amount} سکه به حساب شما افزوده شد!` });
    },
    [profile, updateAndPersist]
  );

  const recordMatchOutcome = useCallback(
    async (gameType: GameType, won: boolean) => {
      try {
        const res = await fetch(`${API_BASE}/api/match/record`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: profile.id, gameType, won }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.profile) {
            updateAndPersist(data.profile as UserProfile);
            return;
          }
        }
      } catch {
        // Offline fallback
      }

      const nextStreak = won ? profile.winStreak + 1 : 0;
      const nextXp = profile.xp + (won ? 65 : 20);
      const prevStat = profile.gameStats[gameType] ?? { played: 0, wins: 0 };
      const updated: UserProfile = {
        ...profile,
        gamesPlayed: profile.gamesPlayed + 1,
        wins: profile.wins + (won ? 1 : 0),
        losses: profile.losses + (won ? 0 : 1),
        winStreak: nextStreak,
        coins: profile.coins + (won ? 85 + Math.min(45, nextStreak * 5) : 25),
        xp: nextXp,
        level: calculateLevelFromXp(nextXp),
        rating: won ? profile.rating + 24 : Math.max(800, profile.rating - 10),
        gameStats: {
          ...profile.gameStats,
          [gameType]: {
            played: prevStat.played + 1,
            wins: prevStat.wins + (won ? 1 : 0),
          },
        },
      };
      updateAndPersist(updated);
    },
    [profile, updateAndPersist]
  );

  return {
    profile,
    leaderboard,
    loading,
    feedback,
    clearFeedback,
    fetchLeaderboard,
    registerAccount,
    loginAccount,
    logoutToGuest,
    updateProfileInfo,
    buyShopItem,
    equipShopItem,
    claimDailyReward,
    claimFreeCoinBundle,
    recordMatchOutcome,
  };
}
