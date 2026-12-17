import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { fetchRewards, type Reward } from '@/lib/rewards';
import RewardCelebrationModal, {
  type RewardCelebration,
} from '@/components/RewardCelebrationModal';

const SEEN_PREFIX = 'reward_seen_';
const RECENT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Watches for wallet-credit rewards that have landed (settled after
 * delivery) and haven't been celebrated yet, then shows the celebration
 * popup once. Each reward is marked seen in AsyncStorage when dismissed
 * or when the customer opens the Rewards screen entry, so it never
 * nags twice. Skips auth/checkout routes (checkout shows its own popup).
 */
export default function RewardCelebrationHost() {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, user } = useAuth();
  const [celebration, setCelebration] = useState<RewardCelebration | null>(null);
  const pendingReward = useRef<Reward | null>(null);
  const checkingRef = useRef(false);

  const checkForNewRewards = useCallback(async () => {
    if (checkingRef.current || !isAuthenticated) return;
    if (
      pathname.includes('checkout') ||
      pathname.includes('login') ||
      pathname.includes('onboarding') ||
      pathname.includes('register')
    ) {
      return;
    }
    checkingRef.current = true;
    try {
      const { rewards } = await fetchRewards();
      const now = Date.now();
      const candidates = rewards
        .filter((r) => {
          const last = r.lastRedemption;
          if (!last?.walletCreditedAt || !(last.walletCreditAmount > 0)) return false;
          const creditedAt = new Date(last.walletCreditedAt).getTime();
          return !Number.isNaN(creditedAt) && now - creditedAt <= RECENT_WINDOW_MS;
        })
        .sort(
          (a, b) =>
            new Date(b.lastRedemption!.walletCreditedAt!).getTime() -
            new Date(a.lastRedemption!.walletCreditedAt!).getTime()
        );

      for (const reward of candidates) {
        const key = `${SEEN_PREFIX}${reward.id}_${reward.lastRedemption!.orderId}`;
        const seen = await AsyncStorage.getItem(key);
        if (!seen) {
          pendingReward.current = reward;
          setCelebration({
            couponCode: reward.code,
            walletCreditAmount: reward.lastRedemption!.walletCreditAmount,
            walletCredited: true,
            orderNumber: reward.lastRedemption!.orderNumber,
          });
          break;
        }
      }
    } catch {
      // Silent: rewards check must never interrupt the app.
    } finally {
      checkingRef.current = false;
    }
  }, [isAuthenticated, pathname]);

  useEffect(() => {
    checkForNewRewards();
  }, [checkForNewRewards]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkForNewRewards();
    });
    return () => sub.remove();
  }, [checkForNewRewards]);

  const markSeen = useCallback(async () => {
    const reward = pendingReward.current;
    if (reward?.lastRedemption) {
      await AsyncStorage.setItem(
        `${SEEN_PREFIX}${reward.id}_${reward.lastRedemption.orderId}`,
        '1'
      ).catch(() => {});
    }
    pendingReward.current = null;
    setCelebration(null);
  }, []);

  if (!celebration) return null;

  return (
    <RewardCelebrationModal
      visible
      reward={celebration}
      onClose={markSeen}
      onViewRewards={async () => {
        await markSeen();
        if (user) router.push('/rewards' as any);
      }}
    />
  );
}
