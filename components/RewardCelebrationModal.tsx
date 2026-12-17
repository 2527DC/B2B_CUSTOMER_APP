import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gift, Sparkles, Ticket, Wallet } from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { formatINR } from '@/lib/rewards';

export interface RewardCelebration {
  /** Coupon code applied/earned, when known. */
  couponCode?: string | null;
  /** Discount saved on the order. */
  discountAmount?: number | null;
  /** Wallet credit earned (lands in wallet after delivery for wallet-credit coupons). */
  walletCreditAmount?: number | null;
  /** Already-in-wallet variant: money has been credited. */
  walletCredited?: boolean;
  orderNumber?: string | null;
}

interface Props {
  visible: boolean;
  reward: RewardCelebration | null;
  onClose: () => void;
  onViewRewards: () => void;
}

const CONFETTI_COLORS = [
  Colors.primary,
  Colors.warning,
  Colors.primaryLight,
  Colors.success,
  Colors.primaryDark,
];

/** Deterministic decorative confetti pieces (no random layout jitter). */
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 53) % 92}%` as const,
  top: `${(i * 29) % 55}%` as const,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  size: 5 + (i % 3) * 2,
  rotate: `${(i * 47) % 180}deg`,
  round: i % 3 === 0,
}));

/**
 * Celebration popup shown when a reward is earned (coupon applied at
 * checkout) or a wallet-credit reward lands after delivery. Spring-in
 * card, floating confetti, ticket-style coupon code, and a clear
 * View Rewards / Done choice — themed entirely from Colors tokens.
 */
export default function RewardCelebrationModal({
  visible,
  reward,
  onClose,
  onViewRewards,
}: Props) {
  const [scale] = useState(() => new Animated.Value(0.85));
  const [opacity] = useState(() => new Animated.Value(0));
  const [giftScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!visible) return;
    scale.setValue(0.85);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        friction: 6,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(giftScale, {
          toValue: 1.12,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(giftScale, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [visible, scale, opacity, giftScale]);

  const headline = useMemo(() => {
    if (!reward) return 'Reward unlocked!';
    if (reward.walletCredited && reward.walletCreditAmount) {
      return `${formatINR(reward.walletCreditAmount)} added to your wallet`;
    }
    if (reward.discountAmount && reward.discountAmount > 0) {
      return `You saved ${formatINR(reward.discountAmount)}`;
    }
    if (reward.walletCreditAmount && reward.walletCreditAmount > 0) {
      return `${formatINR(reward.walletCreditAmount)} wallet credit earned`;
    }
    return 'Reward unlocked!';
  }, [reward]);

  if (!reward) return null;

  const hasDiscount = !!reward.discountAmount && reward.discountAmount > 0;
  const hasWalletCredit = !!reward.walletCreditAmount && reward.walletCreditAmount > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Dismiss reward celebration"
      >
        <Animated.View style={[styles.cardWrap, { opacity, transform: [{ scale }] }]}>
          <Pressable style={styles.card} onPress={() => {}}>
            {/* Confetti layer */}
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              {CONFETTI.map((piece, i) => (
                <View
                  key={i}
                  style={[
                    styles.confetti,
                    {
                      left: piece.left,
                      top: piece.top,
                      width: piece.size,
                      height: piece.size,
                      backgroundColor: piece.color,
                      borderRadius: piece.round ? piece.size / 2 : 2,
                      transform: [{ rotate: piece.rotate }],
                    },
                  ]}
                />
              ))}
            </View>

            {/* Gift medallion */}
            <Animated.View style={{ transform: [{ scale: giftScale }] }}>
              <LinearGradient
                colors={[Colors.primary, Colors.primaryDark]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.giftBadge}
              >
                <Gift size={34} color={Colors.textWhite} strokeWidth={2} />
              </LinearGradient>
            </Animated.View>

            <View style={styles.celebrationTag}>
              <Sparkles size={13} color={Colors.primary} />
              <Text style={styles.celebrationTagText}>
                {reward.walletCredited ? 'REWARD CREDITED' : 'REWARD UNLOCKED'}
              </Text>
            </View>

            <Text style={styles.headline}>{headline}</Text>

            {reward.orderNumber ? (
              <Text style={styles.subtext}>on order #{reward.orderNumber}</Text>
            ) : null}

            <View style={styles.benefitRows}>
              {hasDiscount && (
                <View style={styles.benefitRow}>
                  <Ticket size={16} color={Colors.primaryDark} />
                  <Text style={styles.benefitText}>
                    Discount applied with coupon{' '}
                    <Text style={styles.benefitStrong}>{reward.couponCode || ''}</Text>
                  </Text>
                  <Text style={styles.benefitAmount}>
                    −{formatINR(reward.discountAmount)}
                  </Text>
                </View>
              )}
              {hasWalletCredit && (
                <View style={styles.benefitRow}>
                  <Wallet size={16} color={Colors.primaryDark} />
                  <Text style={styles.benefitText}>
                    {reward.walletCredited
                      ? 'Added to your Dhatri wallet'
                      : 'Wallet credit after delivery'}
                  </Text>
                  <Text style={styles.benefitAmount}>
                    +{formatINR(reward.walletCreditAmount)}
                  </Text>
                </View>
              )}
            </View>

            {!!reward.couponCode && (
              <View style={styles.ticket}>
                <Text style={styles.ticketLabel}>COUPON CODE</Text>
                <Text style={styles.ticketCode}>{reward.couponCode}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              onPress={onViewRewards}
              accessibilityRole="button"
            >
              <LinearGradient
                colors={[Colors.primary, Colors.primaryDark]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtnGradient}
              >
                <Gift size={17} color={Colors.textWhite} />
                <Text style={styles.primaryBtnText}>View my rewards</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryBtn}
              activeOpacity={0.8}
              onPress={onClose}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryBtnText}>Done</Text>
            </TouchableOpacity>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 380,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 28,
    paddingTop: 28,
    paddingHorizontal: 24,
    paddingBottom: 22,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: Colors.text,
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.28,
    shadowRadius: 32,
    elevation: 14,
  },
  confetti: {
    position: 'absolute',
    opacity: 0.75,
  },
  giftBadge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  celebrationTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 16,
    backgroundColor: Colors.primary10,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  celebrationTagText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: Colors.primaryDark,
  },
  headline: {
    marginTop: 12,
    fontSize: 23,
    fontWeight: '800',
    lineHeight: 29,
    textAlign: 'center',
    color: Colors.text,
  },
  subtext: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  benefitRows: {
    alignSelf: 'stretch',
    marginTop: 18,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  benefitText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  benefitStrong: {
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  benefitAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
  },
  ticket: {
    alignSelf: 'stretch',
    marginTop: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primary30,
    backgroundColor: Colors.primary10,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ticketLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: Colors.primaryDark,
  },
  ticketCode: {
    marginTop: 2,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: Colors.text,
  },
  primaryBtn: {
    alignSelf: 'stretch',
    marginTop: 20,
    borderRadius: 14,
    overflow: 'hidden',
  },
  primaryBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textWhite,
  },
  secondaryBtn: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
});
