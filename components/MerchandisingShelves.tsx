import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  type ViewStyle,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { ChevronRight, Package, Plus, Check, Sparkles, Tag, RotateCcw, Calendar, Zap, Clock } from 'lucide-react-native';
import apiClient from '@/config/api';
import { URLs } from '@/config/urls';
import { Colors } from '@/constants/theme';
import { useCart } from '@/context/CartContext';
import { formatRate, pricePerKg } from '@/lib/perKg';

const MERCHANDISING_CACHE_KEY = '@dhatri_cached_merchandising_home_v1';

export interface MerchandisingBulkTier {
  minQty: number;
  unitPrice: number;
}

export interface MerchandisingProduct {
  productId: number;
  skuId: number;
  name: string;
  sellingPrice: number;
  mrp?: number;
  imageUrl?: string;
  unitName?: string;
  packSize?: string;
  packKg?: number;
  minOrderQty?: number;
  sellerId?: number;
  bulkTier?: MerchandisingBulkTier;
  bulkTiers?: MerchandisingBulkTier[];
  available?: boolean;
  emphasis?: 'STANDARD' | 'SPOTLIGHT' | 'FEATURED';
  badgeLabel?: string;
}

export interface MerchandisingSection {
  id: string | number;
  slug: string;
  heading: string;
  subtitle?: string;
  type?: string;
  warehouseCode?: string;
  themePreset?: string;
  headerBgColor?: string;
  headerTextColor?: string;
  sectionBgColor?: string;
  spotlightBgColor?: string;
  spotlightBorderColor?: string;
  spotlightBadgeColor?: string;
  headerImageUrl?: string;
  headerImageMode?: 'ICON' | 'BANNER';
  endsAt?: string;
  sortOrder?: number;
  totalEligibleProducts?: number;
  products: MerchandisingProduct[];
}

interface MerchandisingProductCardProps {
  item: MerchandisingProduct;
  style?: ViewStyle;
  cartQty?: number;
  sectionType?: string;
  warehouseCode?: string;
  spotlightColors?: {
    bg?: string;
    border?: string;
    badge?: string;
  };
  isAdding: boolean;
  isAdded: boolean;
  onAdd: (item: MerchandisingProduct) => void;
  onPress: (item: MerchandisingProduct) => void;
}

function formatUnitLabel(rawUnit?: string): string {
  const u = (rawUnit || '').trim();
  if (!u) return 'Bag';
  const lower = u.toLowerCase();
  if (lower === 'kg') return 'Kg';
  if (lower === 'gm' || lower === 'g') return 'Gm';
  if (lower === 'pcs' || lower === 'piece' || lower === 'pieces') return 'Pcs';
  if (lower === 'box') return 'Box';
  if (lower === 'bag') return 'Bag';
  if (lower === 'litre' || lower === 'ltr' || lower === 'l') return 'Litre';
  return u.charAt(0).toUpperCase() + u.slice(1);
}

export function MerchandisingProductCard({
  item,
  style,
  cartQty = 0,
  sectionType,
  warehouseCode,
  spotlightColors,
  isAdding,
  isAdded,
  onAdd,
  onPress,
}: MerchandisingProductCardProps) {
  const [imgError, setImgError] = useState(false);

  const isHighlighted = item.emphasis === 'SPOTLIGHT' || item.emphasis === 'FEATURED';
  const hasMrpDiscount =
    typeof item.mrp === 'number' &&
    item.mrp > item.sellingPrice &&
    item.sellingPrice > 0;
  const discountPct = hasMrpDiscount
    ? Math.round(((item.mrp! - item.sellingPrice) / item.mrp!) * 100)
    : 0;
  const savingsAmt = hasMrpDiscount ? Math.round(item.mrp! - item.sellingPrice) : 0;
  const ratePerKg = pricePerKg(item.sellingPrice, item.packKg);
  const packLabel =
    item.packSize && item.packSize !== 'Default'
      ? item.packSize
      : item.packKg
        ? `${item.packKg} kg ${formatUnitLabel(item.unitName)}`
        : item.unitName || '';
  const unitSuffix = formatUnitLabel(item.unitName);
  const resolvedImg = item.imageUrl ? URLs.assetUrl(item.imageUrl) : '';
  const showImage = Boolean(resolvedImg) && !imgError;
  const isUnavailable = item.available === false;
  const primaryTier = item.bulkTier || item.bulkTiers?.[0];
  const secondaryTier = item.bulkTiers?.[1];

  return (
    <TouchableOpacity
      style={[
        styles.card,
        isHighlighted
          ? [
              styles.featuredCard,
              spotlightColors?.bg ? { backgroundColor: spotlightColors.bg } : undefined,
              spotlightColors?.border ? { borderColor: spotlightColors.border } : undefined,
            ]
          : styles.standardCard,
        style,
      ]}
      onPress={() => onPress(item)}
      activeOpacity={0.85}
    >
      {/* Top Badge Row ABOVE Image */}
      <View style={styles.cardTopMetaRow}>
        {isHighlighted ? (
          <View
            style={[
              styles.featuredBadgeInline,
              spotlightColors?.badge ? { backgroundColor: spotlightColors.badge } : undefined,
            ]}
          >
            <Sparkles size={9} color={Colors.textWhite} strokeWidth={2.5} />
            <Text style={styles.featuredBadgeText} numberOfLines={1}>
              {item.badgeLabel || 'SPOTLIGHT'}
            </Text>
          </View>
        ) : sectionType === 'NEW_ARRIVALS' ? (
          <View style={styles.newArrivalBadgeInline}>
            <Text style={styles.featuredBadgeText}>JUST LISTED</Text>
          </View>
        ) : discountPct > 0 ? (
          <View style={styles.discountBadgeInline}>
            <Text style={styles.discountBadgeInlineText}>{discountPct}% OFF</Text>
          </View>
        ) : (
          <View />
        )}

        {isHighlighted && savingsAmt > 0 ? (
          <View style={styles.savingsPill}>
            <Text style={styles.savingsPillText}>Save ₹{savingsAmt.toLocaleString('en-IN')}</Text>
          </View>
        ) : warehouseCode ? (
          <View style={styles.warehousePill}>
            <View style={styles.warehouseDot} />
            <Text style={styles.warehousePillText}>{warehouseCode}</Text>
          </View>
        ) : null}
      </View>

      {/* Clean Product Image */}
      <View style={styles.imageWrapper}>
        {showImage ? (
          <Image
            source={{ uri: resolvedImg }}
            style={styles.productImage}
            resizeMode="contain"
            onError={() => setImgError(true)}
          />
        ) : (
          <View style={styles.imageFallback}>
            <Package size={30} color={Colors.textMuted} strokeWidth={1.6} />
          </View>
        )}
      </View>

      {/* Details */}
      <View style={styles.cardBody}>
        <Text style={styles.productName} numberOfLines={2}>
          {item.name}
        </Text>

        <Text style={styles.packSize} numberOfLines={1}>
          {[packLabel, `MOQ: ${item.minOrderQty || 1}`].filter(Boolean).join(' • ')}
        </Text>

        {/* Price Row + Right-Aligned ₹/kg Pill */}
        <View style={styles.priceRowSplit}>
          <View style={styles.priceRowLeft}>
            <Text style={[styles.sellingPrice, isHighlighted && styles.sellingPriceSpotlight]}>
              ₹{item.sellingPrice.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </Text>
            {hasMrpDiscount && (
              <Text style={styles.mrpPrice}>
                ₹{item.mrp!.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </Text>
            )}
          </View>
          {ratePerKg !== null && (
            <View style={styles.perKgPill}>
              <Text style={styles.perKgText}>{formatRate(ratePerKg)}/kg</Text>
            </View>
          )}
        </View>

        {/* Full-Width Wholesale Tier / Margin Strip */}
        {primaryTier ? (
          <View style={[styles.tierStrip, isHighlighted ? styles.tierStripHighlight : styles.tierStripStandard]}>
            {isHighlighted ? (
              <>
                <Text style={styles.tierLeftText} numberOfLines={1}>
                  Buy {primaryTier.minQty}+ {unitSuffix.toLowerCase()}s
                </Text>
                <Text style={styles.tierRightText} numberOfLines={1}>
                  @ ₹{primaryTier.unitPrice.toLocaleString('en-IN')}/{unitSuffix.toLowerCase()}
                </Text>
              </>
            ) : (
              <Text style={styles.tierCenterText} numberOfLines={1}>
                {secondaryTier
                  ? `Tier 2: ₹${secondaryTier.unitPrice.toLocaleString('en-IN')} (${secondaryTier.minQty}+)`
                  : `Tier 1: ₹${primaryTier.unitPrice.toLocaleString('en-IN')} (${primaryTier.minQty}+)`}
              </Text>
            )}
          </View>
        ) : sectionType === 'BULK_VALUE' ? (
          <View style={[styles.tierStrip, styles.tierStripHighlight]}>
            <Text style={styles.tierCenterText} numberOfLines={1}>
              {savingsAmt > 0 ? `Save ₹${savingsAmt.toLocaleString('en-IN')}/${unitSuffix}` : 'Wholesale Margin Deal'}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[
            styles.addBtn,
            !isHighlighted && styles.addBtnStandard,
            (isAdded || cartQty > 0) && styles.addBtnInCart,
            isUnavailable && styles.addBtnDisabled,
          ]}
          onPress={(e) => {
            e.stopPropagation();
            if (!isUnavailable && !isAdding) {
              onAdd(item);
            }
          }}
          disabled={isUnavailable || isAdding}
          activeOpacity={0.8}
        >
          {isAdding ? (
            <ActivityIndicator size="small" color={isHighlighted ? Colors.textWhite : Colors.primary} />
          ) : isAdded ? (
            <>
              <Check size={14} color={Colors.textWhite} strokeWidth={2.5} />
              <Text style={styles.addBtnText}>Added</Text>
            </>
          ) : cartQty > 0 ? (
            <>
              <Check size={13} color={Colors.textWhite} strokeWidth={2.5} />
              <Text style={styles.addBtnText}>In Cart ({cartQty})</Text>
            </>
          ) : (
            <>
              {!isUnavailable && (
                <Plus
                  size={14}
                  color={isHighlighted ? Colors.textWhite : Colors.text}
                  strokeWidth={2.5}
                />
              )}
              <Text style={[styles.addBtnText, !isHighlighted && styles.addBtnTextStandard]}>
                {isUnavailable ? 'Unavailable' : isHighlighted ? 'Add to Lot' : 'Add'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

function formatEndsIn(endsAt?: string): string | null {
  if (!endsAt) return null;
  const diffMs = new Date(endsAt).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return null;
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `Ends in ${days}d ${hours}h`;
  if (totalHours > 0) return `Ends in ${totalHours}h`;
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return `Ends in ${mins}m`;
}

function RestockQuickCard({
  item,
  cartQty = 0,
  spotlightColors,
  isAdding,
  isAdded,
  onAdd,
  onPress,
}: MerchandisingProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const isHighlighted = item.emphasis === 'SPOTLIGHT' || item.emphasis === 'FEATURED';
  const resolvedImg = item.imageUrl ? URLs.assetUrl(item.imageUrl) : '';
  const showImage = Boolean(resolvedImg) && !imgError;
  const unitSuffix = formatUnitLabel(item.unitName);
  const isUnavailable = item.available === false;

  return (
    <TouchableOpacity
      style={[
        styles.restockCard,
        isHighlighted
          ? [
              styles.featuredCard,
              spotlightColors?.bg ? { backgroundColor: spotlightColors.bg } : undefined,
              spotlightColors?.border ? { borderColor: spotlightColors.border } : undefined,
            ]
          : styles.standardCard,
      ]}
      onPress={() => onPress(item)}
      activeOpacity={0.85}
    >
      <View style={styles.restockTopRow}>
        <View style={styles.restockThumbWrap}>
          {showImage ? (
            <Image
              source={{ uri: resolvedImg }}
              style={styles.restockThumb}
              resizeMode="contain"
              onError={() => setImgError(true)}
            />
          ) : (
            <Package size={20} color={Colors.textMuted} />
          )}
        </View>
        <View style={styles.restockInfo}>
          {isHighlighted && (
            <View
              style={[
                styles.restockBadge,
                spotlightColors?.badge ? { backgroundColor: spotlightColors.badge } : undefined,
              ]}
            >
              <Text style={styles.restockBadgeText} numberOfLines={1}>
                {item.badgeLabel || 'Back in Stock'}
              </Text>
            </View>
          )}
          <Text style={styles.restockTitle} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.restockPrice}>
            ₹{item.sellingPrice.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            <Text style={styles.priceUnit}>/{unitSuffix}</Text>
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[
          styles.restockAddBtn,
          (isAdded || cartQty > 0) && styles.addBtnInCart,
          isUnavailable && styles.addBtnDisabled,
        ]}
        onPress={(e) => {
          e.stopPropagation();
          if (!isUnavailable && !isAdding) onAdd(item);
        }}
        disabled={isUnavailable || isAdding}
        activeOpacity={0.8}
      >
        {isAdding ? (
          <ActivityIndicator size="small" color={Colors.textWhite} />
        ) : isAdded ? (
          <>
            <Check size={13} color={Colors.textWhite} strokeWidth={2.5} />
            <Text style={styles.addBtnText}>Added</Text>
          </>
        ) : cartQty > 0 ? (
          <>
            <Check size={13} color={Colors.textWhite} strokeWidth={2.5} />
            <Text style={styles.addBtnText}>In Cart ({cartQty})</Text>
          </>
        ) : (
          <>
            {!isUnavailable && <Plus size={13} color={Colors.textWhite} strokeWidth={2.5} />}
            <Text style={styles.addBtnText}>{isUnavailable ? 'Unavailable' : 'Quick Add'}</Text>
          </>
        )}
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

interface MerchandisingShelvesProps {
  refreshKey?: number;
}

function normalizeSections(payload: unknown): MerchandisingSection[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as Record<string, any>;
  const raw = Array.isArray(payload)
    ? payload
    : Array.isArray(data.sections)
      ? data.sections
      : Array.isArray(data.data?.sections)
        ? data.data.sections
        : Array.isArray(data.data)
          ? data.data
          : [];

  return raw
    .filter(
      (s: any) =>
        s &&
        typeof s === 'object' &&
        typeof s.slug === 'string' &&
        Array.isArray(s.products) &&
        s.products.length > 0
    )
    .sort((a: MerchandisingSection, b: MerchandisingSection) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export function MerchandisingShelves({ refreshKey = 0 }: MerchandisingShelvesProps) {
  const router = useRouter();
  const { addToCart, cartItems } = useCart();
  const [sections, setSections] = useState<MerchandisingSection[]>([]);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [addedKey, setAddedKey] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const loadCached = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(MERCHANDISING_CACHE_KEY);
      if (!raw || !mountedRef.current) return;
      const parsed = JSON.parse(raw);
      const valid = normalizeSections(parsed);
      if (valid.length > 0 && mountedRef.current) {
        setSections(valid);
      }
    } catch {
      // Ignore cache read errors
    }
  }, []);

  const fetchSections = useCallback(async () => {
    try {
      const res = await apiClient.get(`${URLs.MERCHANDISING_HOME}?target=APP`);
      const valid = normalizeSections(res.data);
      if (!mountedRef.current) return;
      setSections(valid);
      AsyncStorage.setItem(MERCHANDISING_CACHE_KEY, JSON.stringify(valid)).catch(() => {});
    } catch {
      // Fail silently without blocking Home or showing an error banner
    }
  }, []);

  useEffect(() => {
    loadCached();
  }, [loadCached]);

  useEffect(() => {
    fetchSections();
  }, [fetchSections, refreshKey]);

  const handleAddToCart = async (item: MerchandisingProduct) => {
    const key = `${item.productId}-${item.skuId}`;
    if (addingKey === key) return;
    try {
      setAddingKey(key);
      const ok = await addToCart(
        Number(item.productId),
        Number(item.skuId || item.productId),
        item.minOrderQty || 1,
        item.sellingPrice,
        item.sellerId || 1
      );
      if (ok && mountedRef.current) {
        setAddedKey(key);
        if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
        addedTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setAddedKey(null);
        }, 1200);
      }
    } catch {
      // CartContext handles errors/alerts
    } finally {
      if (mountedRef.current) {
        setAddingKey(null);
      }
    }
  };

  const handleOpenProduct = (item: MerchandisingProduct) => {
    router.push(`/product/${item.productId}` as any);
  };

  if (sections.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      {sections.map((section) => {
        if (!section.products || section.products.length === 0) return null;

        const headerTextCol = section.headerTextColor || Colors.textWhite;
        const countdownLabel =
          section.type === 'SEASONAL' ? formatEndsIn(section.endsAt) || 'Limited Window' : null;
        const renderHeaderIcon = () => {
          switch (section.type) {
            case 'BULK_VALUE':
              return <Tag size={15} color={headerTextCol} strokeWidth={2.5} />;
            case 'NEW_ARRIVALS':
              return <Zap size={15} color={headerTextCol} strokeWidth={2.5} />;
            case 'RESTOCK':
              return <RotateCcw size={15} color={headerTextCol} strokeWidth={2.5} />;
            case 'SEASONAL':
              return <Calendar size={15} color={headerTextCol} strokeWidth={2.5} />;
            default:
              return <Sparkles size={15} color={headerTextCol} strokeWidth={2.5} />;
          }
        };
        const spotlightColors = {
          bg: section.spotlightBgColor,
          border: section.spotlightBorderColor,
          badge: section.spotlightBadgeColor,
        };
        const headerImgUri = section.headerImageUrl ? URLs.assetUrl(section.headerImageUrl) : '';
        const isBannerHeader = Boolean(headerImgUri) && section.headerImageMode === 'BANNER';
        const isIconHeader = Boolean(headerImgUri) && section.headerImageMode !== 'BANNER';
        return (
          <View
            key={String(section.id ?? section.slug)}
            style={[
              styles.campaignContainer,
              section.sectionBgColor ? { backgroundColor: section.sectionBgColor } : undefined,
            ]}
          >
            {/* Distinct Campaign Banner Header */}
            <View
              style={[
                styles.campaignHeader,
                section.headerBgColor ? { backgroundColor: section.headerBgColor } : undefined,
                isBannerHeader && styles.campaignHeaderBanner,
              ]}
            >
              {isBannerHeader && (
                <>
                  <Image
                    source={{ uri: headerImgUri }}
                    style={styles.headerBannerImg}
                    resizeMode="cover"
                  />
                  <View style={styles.headerBannerScrim} />
                </>
              )}

              <View style={styles.headerLeft}>
                <View style={styles.titleBadgeRow}>
                  {isIconHeader ? (
                    <Image
                      source={{ uri: headerImgUri }}
                      style={styles.headerIconImg}
                      resizeMode="cover"
                    />
                  ) : (
                    renderHeaderIcon()
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.title, { color: headerTextCol }]} numberOfLines={1}>
                      {section.heading}
                    </Text>
                    {countdownLabel ? (
                      <View style={styles.countdownRowInline}>
                        <Clock size={11} color={headerTextCol} />
                        <Text style={[styles.countdownText, { color: headerTextCol }]}>
                          {countdownLabel}
                        </Text>
                      </View>
                    ) : section.subtitle ? (
                      <Text style={[styles.subtitleInline, { color: headerTextCol }]} numberOfLines={1}>
                        {section.subtitle}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={styles.viewAllBtn}
                onPress={() =>
                  router.push(
                    `/merchandising/${section.slug}?title=${encodeURIComponent(section.heading)}` as any
                  )
                }
                activeOpacity={0.75}
              >
                <Text style={styles.viewAllText}>View All</Text>
                <ChevronRight size={14} color={Colors.primaryDark} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>

            {/* Body Layout varies by Purpose Preset */}
            {section.type === 'NEW_ARRIVALS' ? (
              <View style={styles.newArrivalsGrid}>
                {section.products.slice(0, 4).map((item, idx) => {
                  const key = `${item.productId}-${item.skuId}`;
                  const cartQty = cartItems
                    .filter((ci) => ci.product_id === Number(item.productId))
                    .reduce((sum, ci) => sum + ci.qty, 0);
                  return (
                    <MerchandisingProductCard
                      key={`${section.slug}-${key}-${idx}`}
                      item={item}
                      style={styles.gridCard}
                      cartQty={cartQty}
                      sectionType={section.type}
                      warehouseCode={section.warehouseCode}
                      spotlightColors={spotlightColors}
                      isAdding={addingKey === key}
                      isAdded={addedKey === key}
                      onAdd={handleAddToCart}
                      onPress={handleOpenProduct}
                    />
                  );
                })}
              </View>
            ) : section.type === 'RESTOCK' ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shelfScrollContent}
              >
                {section.products.map((item, idx) => {
                  const key = `${item.productId}-${item.skuId}`;
                  const cartQty = cartItems
                    .filter((ci) => ci.product_id === Number(item.productId))
                    .reduce((sum, ci) => sum + ci.qty, 0);
                  return (
                    <RestockQuickCard
                      key={`${section.slug}-${key}-${idx}`}
                      item={item}
                      cartQty={cartQty}
                      spotlightColors={spotlightColors}
                      isAdding={addingKey === key}
                      isAdded={addedKey === key}
                      onAdd={handleAddToCart}
                      onPress={handleOpenProduct}
                    />
                  );
                })}
              </ScrollView>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shelfScrollContent}
              >
                {section.products.map((item, idx) => {
                  const key = `${item.productId}-${item.skuId}`;
                  const cartQty = cartItems
                    .filter((ci) => ci.product_id === Number(item.productId))
                    .reduce((sum, ci) => sum + ci.qty, 0);
                  return (
                    <MerchandisingProductCard
                      key={`${section.slug}-${key}-${idx}`}
                      item={item}
                      style={styles.shelfCard}
                      cartQty={cartQty}
                      sectionType={section.type}
                      warehouseCode={section.warehouseCode}
                      spotlightColors={spotlightColors}
                      isAdding={addingKey === key}
                      isAdded={addedKey === key}
                      onAdd={handleAddToCart}
                      onPress={handleOpenProduct}
                    />
                  );
                })}
              </ScrollView>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 10,
    gap: 12,
  },
  campaignContainer: {
    marginHorizontal: 0,
    marginTop: 4,
    marginBottom: 4,
    backgroundColor: Colors.campaignBg,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.campaignBorder,
  },
  campaignHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.campaignHeaderBg,
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
  },
  campaignHeaderBanner: {
    minHeight: 88,
    paddingVertical: 14,
  },
  headerBannerImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  headerBannerScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.campaignBannerScrim,
  },
  headerIconImg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  headerLeft: {
    flex: 1,
    zIndex: 2,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textWhite,
    letterSpacing: -0.2,
  },
  subtitleInline: {
    fontSize: 11,
    color: Colors.textWhite,
    opacity: 0.88,
    marginTop: 2,
  },
  countdownRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  subtitle: {
    fontSize: 11,
    color: Colors.textWhite,
    opacity: 0.85,
    marginTop: 2,
    marginLeft: 22,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: Colors.surface,
  },
  viewAllText: {
    fontSize: 11,
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  shelfScrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 11,
  },
  shelfCard: {
    width: 196,
  },
  card: {
    borderRadius: 14,
    padding: 10,
    justifyContent: 'space-between',
  },
  standardCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featuredCard: {
    backgroundColor: Colors.spotlightBg,
    borderWidth: 2,
    borderColor: Colors.spotlightBorder,
  },
  cardTopMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
    gap: 6,
    minHeight: 22,
  },
  featuredBadgeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.spotlightBadgeBg,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    maxWidth: '58%',
  },
  newArrivalBadgeInline: {
    backgroundColor: Colors.info,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  discountBadgeInline: {
    backgroundColor: Colors.primary10,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  discountBadgeInlineText: {
    color: Colors.primaryDark,
    fontSize: 10,
    fontWeight: '700',
  },
  savingsPill: {
    backgroundColor: Colors.borderLight,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  savingsPillText: {
    color: Colors.danger,
    fontSize: 10,
    fontWeight: '700',
  },
  warehousePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  warehouseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  warehousePillText: {
    color: Colors.primaryDark,
    fontSize: 10,
    fontWeight: '700',
  },
  imageWrapper: {
    height: 104,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 8,
  },
  productImage: {
    width: '88%',
    height: '88%',
  },
  imageFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.spotlightBadgeBg,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: '75%',
  },
  featuredBadgeText: {
    color: Colors.textWhite,
    fontSize: 10,
    fontWeight: '700',
  },
  discountBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: Colors.danger,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  discountBadgeText: {
    color: Colors.textWhite,
    fontSize: 10,
    fontWeight: '700',
  },
  cardBody: {
    flex: 1,
    justifyContent: 'space-between',
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
    lineHeight: 17,
    minHeight: 34,
  },
  packSize: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  priceRowSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 7,
  },
  priceRowLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    flexShrink: 1,
  },
  sellingPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  sellingPriceSpotlight: {
    color: Colors.primaryDark,
  },
  priceUnit: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginLeft: 1,
  },
  mrpPrice: {
    fontSize: 12,
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  perKgPill: {
    backgroundColor: Colors.primary10,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  perKgText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  tierStrip: {
    marginTop: 7,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  tierStripHighlight: {
    backgroundColor: Colors.primary10,
  },
  tierStripStandard: {
    backgroundColor: Colors.borderLight,
    justifyContent: 'center',
  },
  tierLeftText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.primaryDark,
  },
  tierRightText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  tierCenterText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.text,
  },
  addBtn: {
    marginTop: 8,
    height: 35,
    borderRadius: 8,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addBtnStandard: {
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  addBtnTextStandard: {
    color: Colors.text,
  },
  addBtnInCart: {
    backgroundColor: Colors.primaryDark,
  },
  addBtnDisabled: {
    backgroundColor: Colors.textMuted,
  },
  addBtnText: {
    color: Colors.textWhite,
    fontSize: 12,
    fontWeight: '700',
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
    marginLeft: 22,
  },
  countdownText: {
    fontSize: 11,
    fontWeight: '700',
    opacity: 0.92,
  },
  newArrivalBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: Colors.info,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  newArrivalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  gridCard: {
    width: '48.5%',
  },
  restockCard: {
    width: 214,
    borderRadius: 14,
    padding: 10,
    justifyContent: 'space-between',
  },
  restockTopRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  restockThumbWrap: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  restockThumb: {
    width: '88%',
    height: '88%',
  },
  restockInfo: {
    flex: 1,
    gap: 3,
  },
  restockBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.spotlightBadgeBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  restockBadgeText: {
    color: Colors.textWhite,
    fontSize: 9,
    fontWeight: '700',
  },
  restockTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    lineHeight: 16,
  },
  restockPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
  },
  restockAddBtn: {
    marginTop: 8,
    height: 30,
    borderRadius: 8,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
