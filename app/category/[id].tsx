import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeft, PackageOpen, LayoutGrid, List, AlertCircle } from 'lucide-react-native';
import { goBack } from '@/lib/navigation';
import apiClient from '@/config/api';
import { URLs } from '@/config/urls';
import type { Product } from '@/types/catalog';
import { ProductCard } from '@/components';
import { Colors } from '@/constants/theme';
import { useBottomSpacing } from '@/hooks/useBottomSpacing';

const CATEGORIES_CACHE_KEY = '@dhatri_cached_categories_hierarchy_v1';

const mapCategoryProduct = (item: any): Product => {
  const p = item.product ?? item;
  const sellingPrice = item.min_sell_price ?? item.skus?.[0]?.selling_price ?? p?.min_sell_price ?? 0;
  const mrpVal = p?.mrp ?? item.skus?.[0]?.mrp ?? item.max_sell_price ?? p?.max_sell_price ?? sellingPrice;

  const unitCreated =
    item.units ??
    item.unit ??
    item.unit_name ??
    p?.units ??
    p?.unit ??
    p?.unit_name ??
    item.unit?.name ??
    p?.unit?.name ??
    item.skus?.[0]?.unit_name;
  const unitStr = typeof unitCreated === 'string' ? unitCreated : (unitCreated?.name || undefined);

  const rawPackKg = item.pack_kg ?? item.skus?.[0]?.pack_kg ?? p?.pack_kg ?? p?.skus?.[0]?.pack_kg;
  let packKg = typeof rawPackKg === 'number' && rawPackKg > 0 ? rawPackKg : undefined;
  if (!packKg) {
    const combinedStr = `${item.unit_value || ''} ${item.product_name || p?.product_name || ''} ${item.skus?.[0]?.weight || ''}`;
    const m = combinedStr.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo)/i);
    if (m) packKg = Number(m[1]);
  }

  return {
    id: (p?.id ?? item.product_id ?? item.id).toString(),
    name: item.product_name ?? p?.product_name ?? '',
    price: sellingPrice,
    mrp: mrpVal > sellingPrice ? mrpVal : undefined,
    image_url: p?.thumbnail_image_source ? URLs.assetUrl(p.thumbnail_image_source) : '',
    brand_id: '',
    category_id: (item.category_id ?? p?.category_id ?? '').toString(),
    description: p?.description ?? item.description ?? '',
    unit_name: unitStr,
    unit: unitStr,
    units: unitStr,
    unit_value:
      item.unit_value ??
      item.skus?.[0]?.weight ??
      (item.skus?.[0]?.sku && item.skus[0].sku.length <= 15 ? item.skus[0].sku : undefined),
    pack_size:
      item.unit_value ??
      (item.skus?.[0]?.variant_name && item.skus[0].variant_name.length <= 20
        ? item.skus[0].variant_name
        : undefined) ??
      item.skus?.[0]?.weight,
    pack_kg: packKg,
    rating: 0,
    reviews_count: 0,
    created_at: '',
  };
};

export default function CategoryProductsScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const categoryId = id ? String(id) : '';
  const initialTitle = name ? decodeURIComponent(String(name)) : 'Category';
  const { insets } = useBottomSpacing();

  const [title, setTitle] = useState(initialTitle);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const fetchCategoryProducts = useCallback(async (isPull = false) => {
    if (!categoryId) {
      setError('Category not specified.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const response = await apiClient.get(URLs.ALL_CATEGORY);
      const categoryList: any[] = response.data?.data ?? [];

      const directMatch = categoryList.find((c) => String(c.id) === categoryId);
      if (directMatch) {
        if (directMatch.name && !name) {
          setTitle(directMatch.name);
        }
        const directProducts: Product[] = (directMatch.AllProducts || []).map(mapCategoryProduct);

        if (directProducts.length > 0) {
          setProducts(directProducts);
        } else {
          // If parent category has no direct products, aggregate from child subcategories
          const children = categoryList.filter((c) => String(c.parent_id) === categoryId);
          const seen = new Set<string>();
          const aggregated: Product[] = [];
          for (const child of children) {
            for (const rawProd of child.AllProducts || []) {
              const mapped = mapCategoryProduct(rawProd);
              if (!seen.has(mapped.id)) {
                seen.add(mapped.id);
                aggregated.push(mapped);
              }
            }
          }
          setProducts(aggregated);
        }
      } else {
        setProducts([]);
      }
    } catch (err: any) {
      console.error('[CategoryProductsScreen] Error:', err?.message);
      setError('Failed to load category products. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [categoryId, name]);

  useEffect(() => {
    let isMounted = true;

    if (!categoryId) {
      setError('Category not specified.');
      setLoading(false);
      return;
    }

    // Hydrate from cached category hierarchy first for instant display
    AsyncStorage.getItem(CATEGORIES_CACHE_KEY)
      .then((cached) => {
        if (!isMounted || !cached) return;
        try {
          const parents = JSON.parse(cached);
          if (!Array.isArray(parents)) return;
          for (const parent of parents) {
            if (String(parent.id) === categoryId) {
              if (parent.name && !name) setTitle(parent.name);
              const list = parent.parentProducts?.length
                ? parent.parentProducts
                : (parent.subcategories || []).flatMap((s: any) => s.products || []);
              if (list.length > 0) {
                setProducts(list);
                setLoading(false);
              }
              return;
            }
            const sub = (parent.subcategories || []).find((s: any) => String(s.id) === categoryId);
            if (sub) {
              if (sub.name && !name) setTitle(sub.name);
              if (Array.isArray(sub.products) && sub.products.length > 0) {
                setProducts(sub.products);
                setLoading(false);
              }
              return;
            }
          }
        } catch {
          // Ignore cache parse error
        }
      })
      .finally(() => {
        if (isMounted) {
          fetchCategoryProducts();
        }
      });

    return () => {
      isMounted = false;
    };
  }, [categoryId, name, fetchCategoryProducts]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={goBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={22} color={Colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {!loading && (
            <Text style={styles.headerSubtitle}>
              {products.length} {products.length === 1 ? 'product' : 'products'}
            </Text>
          )}
        </View>

        <View style={styles.viewToggleGroup}>
          <TouchableOpacity
            onPress={() => setViewMode('grid')}
            style={[styles.toggleBtn, viewMode === 'grid' && styles.toggleBtnActive]}
            activeOpacity={0.7}
            accessibilityLabel="Grid view"
          >
            <LayoutGrid size={17} color={viewMode === 'grid' ? Colors.primary : Colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setViewMode('list')}
            style={[styles.toggleBtn, viewMode === 'list' && styles.toggleBtnActive]}
            activeOpacity={0.7}
            accessibilityLabel="List view"
          >
            <List size={17} color={viewMode === 'list' ? Colors.primary : Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Body */}
      {loading && products.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading products...</Text>
        </View>
      ) : error && products.length === 0 ? (
        <View style={styles.centerBox}>
          <AlertCircle size={40} color={Colors.danger} />
          <Text style={styles.emptyTitle}>Could not load products</Text>
          <Text style={styles.emptySub}>{error}</Text>
          <TouchableOpacity
            onPress={() => fetchCategoryProducts()}
            style={styles.retryBtn}
            activeOpacity={0.8}
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : products.length === 0 ? (
        <View style={styles.centerBox}>
          <PackageOpen size={44} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No products found</Text>
          <Text style={styles.emptySub}>
            There are currently no active listings in {title}.
          </Text>
        </View>
      ) : (
        <FlatList
          key={viewMode}
          data={products}
          keyExtractor={(item) => item.id}
          numColumns={viewMode === 'grid' ? 2 : 1}
          columnWrapperStyle={viewMode === 'grid' ? styles.gridRow : undefined}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 16 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchCategoryProducts(true)}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
          renderItem={({ item }) => (
            <View style={viewMode === 'grid' ? styles.gridItem : styles.listItem}>
              <ProductCard
                product={item}
                viewMode={viewMode === 'grid' ? 'vertical' : 'horizontal'}
              />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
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
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginTop: 1,
  },
  viewToggleGroup: {
    flexDirection: 'row',
    backgroundColor: Colors.background,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 2,
  },
  toggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 7,
  },
  toggleBtnActive: {
    backgroundColor: Colors.primary10,
  },
  listContent: {
    padding: 12,
  },
  gridRow: {
    justifyContent: 'space-between',
    gap: 10,
  },
  gridItem: {
    flex: 1,
    maxWidth: '48.5%',
    marginBottom: 10,
  },
  listItem: {
    marginBottom: 10,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 8,
  },
  loadingText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
    marginTop: 6,
  },
  emptySub: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 10,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: Colors.textWhite,
    fontSize: 14,
    fontWeight: '600',
  },
});
