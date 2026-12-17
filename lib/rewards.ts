import apiClient from '@/config/api';
import { URLs } from '@/config/urls';

export type RewardStatus = 'AVAILABLE' | 'UPCOMING' | 'USED' | 'FULLY_REDEEMED' | 'EXPIRED';

export interface RewardScope {
  categories?: { id: number; name: string }[];
  warehouses?: { id: number; name: string; code?: string | null }[];
  products?: { id: string; name: string }[];
  sellers?: { id: number; name: string }[];
}

export interface Reward {
  id: number;
  code: string;
  description: string | null;
  terms: string | null;
  rewardType: string;
  discountType: string;
  value: number;
  maxDiscount: number | null;
  minOrderAmount: number;
  paymentMethod: string | null;
  customerSegment: string;
  includeSellerProducts: boolean;
  startsAt: string | null;
  endsAt: string | null;
  msUntilStart: number | null;
  msUntilEnd: number | null;
  status: RewardStatus;
  isActive: boolean;
  usageLimit: number | null;
  usedCount: number;
  perCustomerLimit: number | null;
  myUsedCount: number;
  perCustomerRemaining: number | null;
  myTotalDiscount: number;
  myTotalWalletCredit: number;
  lastRedemption: {
    orderId: string;
    orderNumber: string | null;
    discountAmount: number;
    walletCreditAmount: number;
    walletCreditedAt: string | null;
    usedAt: string;
  } | null;
  scopes: RewardScope;
}

export interface RewardsSummary {
  available: number;
  upcoming: number;
  used: number;
  expired: number;
  expiringSoon: number;
  totalSaved: number;
  totalWalletCredited: number;
}

export interface RewardsResult {
  rewards: Reward[];
  summary: RewardsSummary;
}

/** Fetches the signed-in customer's reward centre (coupons + personal status). */
export async function fetchRewards(): Promise<RewardsResult> {
  const res = await apiClient.get(URLs.REWARDS);
  const data = res.data || {};
  return {
    rewards: Array.isArray(data.rewards) ? data.rewards : [],
    summary: data.summary || {
      available: 0,
      upcoming: 0,
      used: 0,
      expired: 0,
      expiringSoon: 0,
      totalSaved: 0,
      totalWalletCredited: 0,
    },
  };
}

export function formatINR(value: number | null | undefined): string {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

export function formatRewardDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** "2d 4h left" / "Expired" from a millisecond diff (mirrors the web store). */
export function humanRemaining(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '';
  if (ms <= 0) return 'Expired';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days >= 1) return `${days}d ${hours}h left`;
  if (hours >= 1) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export function rewardHeadline(r: Reward): string {
  const cap =
    r.discountType === 'PERCENT' && r.maxDiscount ? ` up to ${formatINR(r.maxDiscount)}` : '';
  const amount = r.discountType === 'PERCENT' ? `${r.value}%` : formatINR(r.value);
  return r.rewardType === 'WALLET_CREDIT'
    ? `${amount}${cap} wallet credit after delivery`
    : `${amount}${cap} OFF`;
}

export function rewardScopeSummary(r: Reward): string[] {
  const parts: string[] = [];
  if (r.scopes?.warehouses?.length) {
    parts.push(`Only at ${r.scopes.warehouses.map((w) => w.code || w.name).join(', ')}`);
  }
  if (r.scopes?.categories?.length) {
    parts.push(r.scopes.categories.map((c) => c.name).slice(0, 3).join(', '));
  }
  if (r.scopes?.products?.length) {
    const names = r.scopes.products.map((p) => p.name);
    parts.push(
      names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2} more` : names.join(', ')
    );
  }
  if (r.scopes?.sellers?.length) {
    parts.push(`Seller: ${r.scopes.sellers.map((s) => s.name).slice(0, 2).join(', ')}`);
  }
  if (r.minOrderAmount > 0) parts.push(`Min order ${formatINR(r.minOrderAmount)}`);
  if (r.paymentMethod === 'COD') parts.push('COD payments only');
  else if (r.paymentMethod === 'RAZORPAY') parts.push('Online payments only');
  else if (r.paymentMethod === 'WALLET') parts.push('Wallet payments only');
  else if (r.paymentMethod === 'BANK') parts.push('Bank Transfer / UPI only');
  if (r.customerSegment === 'FIRST_ORDER') parts.push('First order only');
  if (!r.includeSellerProducts) parts.push('Excludes seller products');
  return parts;
}

/** Mirrors the web store's generated terms lines. */
export function generatedTerms(r: Reward): string[] {
  const lines: string[] = [];
  lines.push(
    r.startsAt || r.endsAt
      ? `Valid from ${formatRewardDate(r.startsAt)}${r.endsAt ? ` to ${formatRewardDate(r.endsAt)}` : ''}.`
      : 'This coupon has no expiry date.'
  );
  const conditions = rewardScopeSummary(r);
  lines.push(
    conditions.length
      ? `Applies only to eligible items: ${conditions.join(', ')}.`
      : 'Applies to all products in your order.'
  );
  if (r.minOrderAmount > 0) {
    lines.push(`Minimum eligible order amount: ${formatINR(r.minOrderAmount)}.`);
  }
  lines.push(
    'Discount is calculated only on eligible items; other items in the cart are charged at full price.'
  );
  lines.push(
    r.perCustomerLimit !== null
      ? `Maximum ${r.perCustomerLimit} use${r.perCustomerLimit === 1 ? '' : 's'} per customer.`
      : 'No per-customer usage limit.'
  );
  if (r.usageLimit !== null) {
    lines.push(`Limited to ${r.usageLimit} redemptions in total.`);
  }
  lines.push('Only one coupon can be applied per order.');
  if (r.rewardType === 'WALLET_CREDIT') {
    lines.push('Wallet credit is added to your wallet after your order is delivered.');
  }
  return lines;
}
