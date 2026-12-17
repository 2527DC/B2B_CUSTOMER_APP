import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  BadgeCheck,
  ChevronDown,
  Clock,
  Copy,
  Gift,
  Check,
  History,
  Hourglass,
  Tag,
  Wallet,
} from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { goBack } from '@/lib/navigation';
import { Colors, Fonts } from '@/constants/theme';
import {
  fetchRewards,
  formatINR,
  formatRewardDate,
  generatedTerms,
  humanRemaining,
  rewardHeadline,
  rewardScopeSummary,
  type Reward,
} from '@/lib/rewards';

type FilterTab = 'ALL' | 'AVAILABLE' | 'USED' | 'PAST';

const STATUS_META: Record<
  Reward['status'],
  { label: string; color: string; bg: string; muted?: boolean }
> = {
  AVAILABLE: { label: 'Available', color: Colors.primaryDark, bg: Colors.primary10 },
  UPCOMING: { label: 'Upcoming', color: Colors.warning, bg: Colors.background },
  USED: { label: 'Used by you', color: Colors.textMuted, bg: Colors.background, muted: true },
  FULLY_REDEEMED: {
    label: 'Fully redeemed',
    color: Colors.textMuted,
    bg: Colors.background,
    muted: true,
  },
  EXPIRED: { label: 'Expired', color: Colors.danger, bg: Colors.background, muted: true },
};

const TABS: { key: FilterTab; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'AVAILABLE', label: 'Available' },
  { key: 'USED', label: 'Used' },
  { key: 'PAST', label: 'Past' },
];

function matchesTab(reward: Reward, tab: FilterTab): boolean {
  if (tab === 'ALL') return true;
  if (tab === 'AVAILABLE') return reward.status === 'AVAILABLE' || reward.status === 'UPCOMING';
  if (tab === 'USED') return reward.myUsedCount > 0;
  return reward.status === 'EXPIRED' || reward.status === 'FULLY_REDEEMED';
}

export default function RewardsScreen() {
  const router = useRouter();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<number | null>(null);

  const loadRewards = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await fetchRewards();
      setRewards(data.rewards);
      setError(null);
    } catch (err: any) {
      console.error('Failed to load rewards:', err);
      setError('Unable to load your rewards. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRewards();
  }, [loadRewards]);

  // Copy the coupon code to the clipboard (expo-clipboard; env-safe, no .env read).
  const copyCouponCode = useCallback(async (reward: Reward) => {
    try {
      await Clipboard.setStringAsync(reward.code);
      setCopiedCodeId(reward.id);
    } catch (err) {
      console.error('Failed to copy coupon code:', err);
    }
  }, []);

  const filtered = useMemo(
    () => rewards.filter((r) => matchesTab(r, activeTab)),
    [rewards, activeTab]
  );

  const renderReward = (reward: Reward) => {
    const meta = STATUS_META[reward.status];
    const expanded = expandedId === reward.id;
    const scopes = rewardScopeSummary(reward);
    const isWalletCredit = reward.rewardType === 'WALLET_CREDIT';
    const last = reward.lastRedemption;
    const isActiveStatus = reward.status === 'AVAILABLE' || reward.status === 'UPCOMING';
    const isExpiringSoon =
      reward.status === 'AVAILABLE' &&
      reward.msUntilEnd !== null &&
      reward.msUntilEnd >= 0 &&
      reward.msUntilEnd <= 48 * 60 * 60 * 1000;
    // Only active (available/upcoming) rewards show a countdown; expired /
    // used / fully-redeemed rewards must not also display "Expired".
    const remaining =
      reward.status === 'UPCOMING'
        ? reward.msUntilStart !== null
          ? `Starts in ${humanRemaining(reward.msUntilStart).replace(' left', '')}`
          : ''
        : isActiveStatus && reward.msUntilEnd !== null
          ? humanRemaining(reward.msUntilEnd)
          : '';

    return (
      <View key={reward.id} style={styles.rewardCard}>
        {/* Status accent line */}
        <View
          style={[
            styles.accentLine,
            { backgroundColor: meta.muted ? Colors.border : meta.color },
          ]}
        />

        <View style={styles.cardContent}>
          {/* Status + time remaining on one aligned row */}
          <View style={styles.topRow}>
            <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
              <Text style={[styles.statusBadgeText, { color: meta.color }]}>{meta.label}</Text>
            </View>
            {!!remaining && (
              <View style={styles.remainingWrap}>
                {isExpiringSoon ? (
                  <Hourglass size={13} color={Colors.warning} />
                ) : (
                  <Clock size={13} color={Colors.textMuted} />
                )}
                <Text
                  style={[
                    styles.remainingText,
                    isExpiringSoon && styles.remainingTextUrgent,
                  ]}
                >
                  {remaining}
                </Text>
              </View>
            )}
          </View>

          {/* Headline */}
          <View style={styles.headlineRow}>
            {isWalletCredit && (
              <View style={styles.walletChip}>
                <Wallet size={15} color={Colors.primaryDark} />
              </View>
            )}
            <Text style={[styles.rewardHeadline, meta.muted && styles.headlineMuted]}>
              {rewardHeadline(reward)}
            </Text>
          </View>
          {!!reward.description && (
            <Text style={styles.rewardDescription} numberOfLines={1}>
              {reward.description}
            </Text>
          )}

          {/* Coupon code chip + copy-to-clipboard button */}
          <View style={styles.codeRow}>
            <View style={styles.codeRowChip}>
              <Tag
                size={15}
                color={meta.muted ? Colors.textMuted : Colors.primaryDark}
              />
              <Text style={[styles.codeText, meta.muted && styles.codeTextMuted]}>
                {reward.code}
              </Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.copyBtn, pressed && styles.pressed]}
              onPress={() => copyCouponCode(reward)}
              accessibilityRole="button"
              accessibilityLabel={`Copy coupon code ${reward.code}`}
              android_ripple={{ color: Colors.primary10 }}
              hitSlop={{ top: 4, bottom: 4 }}
            >
              {copiedCodeId === reward.id ? (
                <Check size={14} color={Colors.primaryDark} />
              ) : (
                <Copy size={14} color={Colors.primaryDark} />
              )}
            </Pressable>
          </View>

          {/* Meta */}
          <View style={styles.metaRows}>
            {isActiveStatus && (
              <View style={styles.metaRow}>
                <Clock size={14} color={Colors.textMuted} style={styles.metaIcon} />
                <Text style={styles.metaText}>
                  {reward.startsAt || reward.endsAt
                    ? `Valid ${formatRewardDate(reward.startsAt)} – ${formatRewardDate(reward.endsAt)}`
                    : 'No expiry date'}
                </Text>
              </View>
            )}
            {scopes.length > 0 && (
              <View style={styles.metaRow}>
                <BadgeCheck size={14} color={Colors.textMuted} style={styles.metaIcon} />
                <Text style={styles.metaText}>{scopes.join(' · ')}</Text>
              </View>
            )}
            {reward.myUsedCount > 0 && (
              <View style={styles.metaRow}>
                <History size={14} color={Colors.textMuted} style={styles.metaIcon} />
                <Text style={styles.metaText}>
                  Used {reward.myUsedCount}×
                  {reward.perCustomerRemaining !== null
                    ? ` · ${reward.perCustomerRemaining} left for you`
                    : ''}
                  {' · '}You saved {formatINR(reward.myTotalDiscount)}
                  {reward.myTotalWalletCredit > 0
                    ? ` · Wallet credited ${formatINR(reward.myTotalWalletCredit)}`
                    : ''}
                </Text>
              </View>
            )}
            {!!last && (
              <Text style={styles.lastRedemption}>
                Last used on order #{last.orderNumber || last.orderId} · saved{' '}
                {formatINR(last.discountAmount)}
                {last.walletCreditAmount > 0
                  ? ` · ${
                      last.walletCreditedAt
                        ? `${formatINR(last.walletCreditAmount)} credited to wallet`
                        : `${formatINR(last.walletCreditAmount)} wallet credit after delivery`
                    }`
                  : ''}
              </Text>
            )}
          </View>

          {/* Terms toggle */}
          <Pressable
            style={({ pressed }) => [styles.termsToggle, pressed && styles.pressed]}
            android_ripple={{ color: Colors.primary10 }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => setExpandedId(expanded ? null : reward.id)}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
          >
            <Text style={styles.termsToggleText}>
              {expanded ? 'Hide terms' : 'Terms & conditions'}
            </Text>
            <View style={styles.chevCircle}>
              <ChevronDown
                size={15}
                color={Colors.primary}
                style={expanded ? styles.chevUp : undefined}
              />
            </View>
          </Pressable>

          {expanded && (
            <View style={styles.termsBox}>
              {reward.terms ? <Text style={styles.termsText}>{reward.terms}</Text> : null}
              {generatedTerms(reward).map((line) => (
                <Text key={line} style={styles.termsText}>
                  • {line}
                </Text>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => goBack()}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          android_ripple={{ color: Colors.primary10 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
        >
          <ArrowLeft size={21} color={Colors.text} strokeWidth={2.4} />
        </Pressable>
        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle}>Rewards</Text>
          <Text style={styles.headerSubtitle}>Coupons & wallet credits for your store</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading your rewards…</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Gift size={44} color={Colors.textMuted} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>Couldn't load rewards</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <Pressable
            style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
            android_ripple={{ color: Colors.primaryDark }}
            onPress={() => loadRewards()}
            accessibilityRole="button"
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadRewards(true)}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Segmented filter */}
          <View style={styles.tabRow}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  style={({ pressed }) => [
                    styles.tabBtn,
                    isActive && styles.tabBtnActive,
                    pressed && styles.pressed,
                  ]}
                  android_ripple={{ color: isActive ? Colors.primaryDark : Colors.primary10 }}
                  onPress={() => setActiveTab(tab.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                >
                  <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {filtered.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIcon}>
                <Gift size={38} color={Colors.primary} strokeWidth={1.5} />
              </View>
              <Text style={styles.emptyTitle}>No rewards here yet</Text>
              <Text style={styles.emptyText}>
                {activeTab === 'AVAILABLE'
                  ? 'New coupons for your store will appear here as soon as they launch.'
                  : activeTab === 'USED'
                    ? 'Coupons you redeem at checkout will show up here with your savings.'
                    : 'Expired and fully redeemed coupons will be listed here.'}
              </Text>
              <Pressable
                style={({ pressed }) => [styles.shopBtn, pressed && styles.pressed]}
                android_ripple={{ color: Colors.primaryDark }}
                onPress={() => router.push('/(tabs)' as any)}
                accessibilityRole="button"
              >
                <Text style={styles.shopBtnText}>Browse wholesale catalogue</Text>
              </Pressable>
            </View>
          ) : (
            filtered.map(renderReward)
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  pressed: { opacity: 0.75 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitles: { flex: 1 },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    fontFamily: Fonts.bold,
    color: Colors.text,
    lineHeight: 23,
  },
  headerSubtitle: { fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: { marginTop: 12, fontSize: 14, color: Colors.textSecondary },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 },

  // Segmented filter
  tabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: 999,
    padding: 4,
    gap: 4,
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingHorizontal: 8,
  },
  tabBtnActive: { backgroundColor: Colors.primary },
  tabText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  tabTextActive: { fontWeight: '800', color: Colors.textWhite },

  // Ticket-style reward card
  rewardCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: 20,
    marginBottom: 10,
    overflow: 'hidden',
    shadowColor: Colors.text,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  accentLine: { height: 4 },
  cardContent: { padding: 12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  statusBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusBadgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  remainingWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  remainingText: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  remainingTextUrgent: { color: Colors.warning, fontWeight: '800' },
  headlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.primary10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rewardHeadline: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Fonts.bold,
    color: Colors.text,
    lineHeight: 21,
  },
  headlineMuted: { color: Colors.textSecondary },
  rewardDescription: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  codeRowChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.primary10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primary30,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  codeText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: Colors.primaryDark,
  },
  codeTextMuted: { color: Colors.textMuted },
  copyBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primary10,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 2,
  },
  metaRows: { marginTop: 8, gap: 5 },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metaIcon: { marginTop: 2 },
  metaText: { flex: 1, fontSize: 13, lineHeight: 18, color: Colors.textSecondary },
  lastRedemption: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textMuted,
    fontStyle: 'italic',
  },
  termsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginTop: 4,
    paddingTop: 4,
  },
  termsToggleText: { fontSize: 13.5, fontWeight: '700', color: Colors.primary },
  chevCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primary10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chevUp: { transform: [{ rotate: '180deg' }] },
  termsBox: {
    marginTop: 4,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: 14,
    padding: 12,
    gap: 5,
  },
  termsText: { fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
  emptyContainer: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24 },
  emptyIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: Colors.primary10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    fontFamily: Fonts.bold,
    color: Colors.text,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 16,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 11,
    minHeight: 44,
    justifyContent: 'center',
  },
  retryBtnText: { color: Colors.textWhite, fontWeight: '800', fontSize: 14 },
  shopBtn: {
    marginTop: 18,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    minHeight: 44,
    justifyContent: 'center',
  },
  shopBtnText: { color: Colors.textWhite, fontWeight: '800', fontSize: 14 },
});
