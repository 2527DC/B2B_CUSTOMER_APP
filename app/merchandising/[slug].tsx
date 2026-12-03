import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, PackageOpen, AlertCircle, RefreshCw } from 'lucide-react-native';
import apiClient from '@/config/api';
import { URLs } from '@/config/urls';
import { Colors } from '@/constants/theme';
import { useCart } from '@/context/CartContext';
import { goBack } from '@/lib/navigation';
import {
  MerchandisingProductCard,
  type MerchandisingProduct,
} from '@/components/MerchandisingShelves';

type FilterType = 'All' | 'Featured' | 'Bulk Tiers';

const FILTERS: FilterType[] = ['All', 'Featured', 'Bulk Tiers'];

function extractProducts(payload: unknown): {
  products: MerchandisingProduct[];
  heading?: string;
  subtitle?: string;
} {
  if (!payload || typeof payload !== 'object') {
    return { products: [] };
  }
  const data = payload as Record<string, any>;
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(data.products)
      ? data.products
      : Array.isArray(data.section?.products)
        ? data.section.products
        : Array.isArray(data.data?.products)
          ? data.data.products
          : Array.isArray(data.data)
            ? data.data
            : [];

  const heading = data.heading ?? data.section?.heading ?? data.data?.heading;
  const subtitle = data.subtitle ?? data.section?.subtitle ?? data.data?.subtitle;

  return { products: list, heading, subtitle };
}

export default function MerchandisingSectionScreen() {
  const router = useRouter();
  const { addToCart } = useCart();
  const { slug, title } = useLocalSearchParams<{ slug: string; title?: string }>();

  const decodedTitle = useMemo(() => {
    if (!title) return 'Collection';
    try {
      return decodeURIComponent(title);
    } catch {
      return title;
    }
  }, [title]);

  const [heading, setHeading] = useState<string>(decodedTitle);
  const [subtitle, setSubtitle] = useState<string | undefined>(undefined);
  const [products, setProducts] = useState<MerchandisingProduct[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('All');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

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

  const fetchSectionProducts = useCallback(
    async (isPullRefresh = false) => {
      if (!slug) {
        if (mountedRef.current) {
          setError('Invalid collection link.');
          setLoading(false);
          setRefreshing(false);
        }
        return;
      }

      if (isPullRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await apiClient.get(`${URLs.MERCHANDISING_SECTION(String(slug))}?target=APP`);
        if (!mountedRef.current) return;
        const parsed = extractProducts(res.data);
        setProducts(parsed.products);
        if (parsed.heading && !title) {
          setHeading(parsed.heading);
        }
        if (parsed.subtitle) {
          setSubtitle(parsed.subtitle);
        }
      } catch (err: any) {
        if (!mountedRef.current) return;
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Unable to load this collection right now.';
        setError(msg);
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [slug, title]
  );

  useEffect(() => {
    fetchSectionProducts(false);
  }, [fetchSectionProducts]);

  const filteredProducts = useMemo(() => {
    if (activeFilter === 'Featured') {
      return products.filter(
        (p) => p.emphasis === 'SPOTLIGHT' || p.emphasis === 'FEATURED'
      );
    }
    if (activeFilter === 'Bulk Tiers') {
      return products.filter((p) => Boolean(p.bulkTier));
    }
    return products;
  }, [products, activeFilter]);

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
      // CartContext handles errors
    } finally {
      if (mountedRef.current) {
        setAddingKey(null);
      }
    }
  };

  const handleOpenProduct = (item: MerchandisingProduct) => {
    router.push(`/product/${item.productId}` as any);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => goBack()}
          activeOpacity={0.7}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={22} color={Colors.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {heading}
          </Text>
          {subtitle ? (
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {!loading && !error && (
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{filteredProducts.length}</Text>
          </View>
        )}
      </View>

      {/* Filter Chips */}
      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScrollContent}
        >
          {FILTERS.map((filter) => {
            const isActive = activeFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                style={[styles.filterChip, isActive && styles.filterChipActive]}
                onPress={() => setActiveFilter(filter)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    isActive && styles.filterChipTextActive,
                  ]}
                >
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Body */}
      {loading && !refreshing ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.stateSubtitle}>Loading products...</Text>
        </View>
      ) : error && products.length === 0 ? (
        <View style={styles.centerState}>
          <AlertCircle size={44} color={Colors.danger} style={styles.stateIcon} />
          <Text style={styles.stateTitle}>Couldn't load collection</Text>
          <Text style={styles.stateSubtitle}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => fetchSectionProducts(false)}
            activeOpacity={0.8}
          >
            <RefreshCw size={15} color={Colors.textWhite} />
            <Text style={styles.retryBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item, idx) => `${item.productId}-${item.skuId}-${idx}`}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[
            styles.gridContent,
            filteredProducts.length === 0 && styles.emptyListGrow,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchSectionProducts(true)}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
          renderItem={({ item }) => {
            const key = `${item.productId}-${item.skuId}`;
            return (
              <MerchandisingProductCard
                item={item}
                style={styles.gridCard}
                isAdding={addingKey === key}
                isAdded={addedKey === key}
                onAdd={handleAddToCart}
                onPress={handleOpenProduct}
              />
            );
          }}
          ListEmptyComponent={
            <View style={styles.centerState}>
              <PackageOpen size={46} color={Colors.textMuted} style={styles.stateIcon} />
              <Text style={styles.stateTitle}>
                {activeFilter === 'All'
                  ? 'No Products Available'
                  : `No ${activeFilter} Products`}
              </Text>
              <Text style={styles.stateSubtitle}>
                {activeFilter === 'All'
                  ? 'Check back soon for updated items in this collection.'
                  : 'Try switching filters to view all items in this collection.'}
              </Text>
              {activeFilter !== 'All' && (
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => setActiveFilter('All')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.retryBtnText}>Show All</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  countPill: {
    backgroundColor: Colors.primary10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  countPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  filterBar: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingVertical: 10,
  },
  filterScrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterChipTextActive: {
    color: Colors.textWhite,
    fontWeight: '700',
  },
  gridContent: {
    padding: 16,
    paddingBottom: 32,
  },
  emptyListGrow: {
    flexGrow: 1,
  },
  gridRow: {
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  gridCard: {
    width: '48.5%',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 48,
  },
  stateIcon: {
    marginBottom: 12,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 6,
  },
  stateSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
  },
  retryBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: Colors.textWhite,
    fontSize: 13,
    fontWeight: '700',
  },
});
