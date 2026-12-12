import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import type { Product } from '@/types/catalog';
import { Colors, Fonts } from '@/constants/theme';

const DEFAULT_CATEGORY_FALLBACKS: Record<string, string> = {
  flour: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=600&auto=format&fit=crop&q=80',
  sugar: 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?w=600&auto=format&fit=crop&q=80',
  rice: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&auto=format&fit=crop&q=80',
  dal: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80',
  oils: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600&auto=format&fit=crop&q=80',
  spices: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&auto=format&fit=crop&q=80',
  drinks: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80',
  dairy: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=600&auto=format&fit=crop&q=80',
  soaps: 'https://images.unsplash.com/photo-1608248597359-32432a537f1e?w=600&auto=format&fit=crop&q=80',
  haircare: 'https://images.unsplash.com/photo-1535585209827-a15fcdbc4c2d?w=600&auto=format&fit=crop&q=80',
  personal: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600&auto=format&fit=crop&q=80',
  grocery: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&auto=format&fit=crop&q=80',
  snacks: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=600&auto=format&fit=crop&q=80',
  cleaning: 'https://images.unsplash.com/photo-1585421514284-efb74c2b69ba?w=600&auto=format&fit=crop&q=80',
  default: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&auto=format&fit=crop&q=80',
};

const getCategoryPhotoFallback = (name?: string): string => {
  const lower = (name || '').toLowerCase();
  if (lower.includes('flour') || lower.includes('atta') || lower.includes('maida') || lower.includes('wheat') || lower.includes('besan') || lower.includes('sooji') || lower.includes('rava')) return DEFAULT_CATEGORY_FALLBACKS.flour;
  if (lower.includes('sugar') || lower.includes('jaggery') || lower.includes('sweet')) return DEFAULT_CATEGORY_FALLBACKS.sugar;
  if (lower.includes('dal') || lower.includes('pulse') || lower.includes('lentil') || lower.includes('gram') || lower.includes('chana') || lower.includes('urad') || lower.includes('toor') || lower.includes('moong') || lower.includes('masoor')) return DEFAULT_CATEGORY_FALLBACKS.dal;
  if (lower.includes('rice') || lower.includes('paddy') || lower.includes('basmati') || lower.includes('brown') || lower.includes('boild') || lower.includes('boiled') || lower.includes('masoori') || lower.includes('kolam')) return DEFAULT_CATEGORY_FALLBACKS.rice;
  if (lower.includes('oil') || lower.includes('ghee')) return DEFAULT_CATEGORY_FALLBACKS.oils;
  if (lower.includes('spice') || lower.includes('masala') || lower.includes('chilli') || lower.includes('turmeric') || lower.includes('pepper')) return DEFAULT_CATEGORY_FALLBACKS.spices;
  if (lower.includes('juice') || lower.includes('drink') || lower.includes('beverage') || lower.includes('soda')) return DEFAULT_CATEGORY_FALLBACKS.drinks;
  if (lower.includes('dairy') || lower.includes('milk') || lower.includes('butter')) return DEFAULT_CATEGORY_FALLBACKS.dairy;
  if (lower.includes('soap') || lower.includes('hand') || lower.includes('face') || lower.includes('wash')) return DEFAULT_CATEGORY_FALLBACKS.soaps;
  if (lower.includes('hair') || lower.includes('shampoo') || lower.includes('conditioner')) return DEFAULT_CATEGORY_FALLBACKS.haircare;
  if (lower.includes('personal') || lower.includes('skin') || lower.includes('care') || lower.includes('oral') || lower.includes('dental')) return DEFAULT_CATEGORY_FALLBACKS.personal;
  if (lower.includes('snack') || lower.includes('biscuit') || lower.includes('cookie') || lower.includes('namkeen')) return DEFAULT_CATEGORY_FALLBACKS.snacks;
  if (lower.includes('clean') || lower.includes('detergent') || lower.includes('dish')) return DEFAULT_CATEGORY_FALLBACKS.cleaning;
  if (lower.includes('grocery') || lower.includes('staple')) return DEFAULT_CATEGORY_FALLBACKS.grocery;
  return DEFAULT_CATEGORY_FALLBACKS.rice;
};

// Soft primary tint fill for subcategory image tiles (theme token, see AGENTS.md)
const THEME_TINT = Colors.primary10;

const getTintForCategory = (_name?: string, _index: number = 0): string => {
  return THEME_TINT;
};

/**
 * Parent category name for a section header.
 * The parent is ONLY the section header — it is never rendered as a card
 * and never combined with subcategory names into one heading.
 * Legacy cached sections may not carry `parentName`: fall back to the
 * parent-flagged item, then to the first name before any comma.
 */
function getParentName(section: CategorySectionItem): string {
  if (section.parentName?.trim()) return section.parentName.trim();
  const parentItem = section.subcategories?.find((s) => s.isParent);
  if (parentItem?.name?.trim()) return parentItem.name.trim();
  return (section.name || '').split(',')[0].trim() || 'Categories';
}

/**
 * Category Card Image with automatic fallback and contain fit
 */
function CategoryCardImage({ uri, name }: { uri?: string; name: string }) {
  const [loadFailed, setLoadFailed] = useState(false);
  const fallback = getCategoryPhotoFallback(name);
  const isBrokenLocalUpload = typeof uri === 'string' && uri.includes('/uploads/');
  const activeUri = !loadFailed && uri && uri.trim().length > 0 && !isBrokenLocalUpload ? uri : fallback;

  return (
    <Image
      key={activeUri}
      source={{ uri: activeUri }}
      style={styles.cardImage}
      resizeMode="cover"
      onError={() => setLoadFailed(true)}
    />
  );
}

export interface SubcategoryItem {
  id: string;
  name: string;
  image: string;
  categoryId: string;
  categoryName: string;
  productCount?: number;
  products?: Product[];
  isParent?: boolean;
}

export interface CategorySectionItem {
  id: string;
  // Legacy combined label kept for cache compatibility; the UI heading
  // always uses `parentName` (parent category name only).
  name: string;
  parentName?: string;
  subcategories: SubcategoryItem[];
}

interface HomeCategorySectionsProps {
  sections: CategorySectionItem[];
  onSelectSubcategory: (subcategory: SubcategoryItem) => void;
  // Opens the full list of ALL subcategories of the tapped section's parent.
  onViewAllSubcategories?: (section: CategorySectionItem) => void;
}

export function HomeCategorySections({ sections, onSelectSubcategory, onViewAllSubcategories }: HomeCategorySectionsProps) {
  if (!sections || sections.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      {sections.map((section) => {
        // Subcategory cards only: the parent item (legacy cache shape)
        // must never be rendered as the first card in the row.
        const childSubcategories = (section.subcategories || []).filter((s) => !s.isParent);
        if (childSubcategories.length === 0) {
          return null;
        }

        const parentName = getParentName(section);

        return (
          <View key={`sec-${section.id}`} style={styles.sectionCard}>
            {/* Header: green accent bar + parent category name only */}
            <View style={styles.headerRow}>
              <View style={styles.headerTitleWrap}>
                <View style={styles.accentBar} />
                <View style={styles.headerTextWrap}>
                  <Text style={styles.sectionTitle} numberOfLines={1}>
                    {parentName}
                  </Text>
                </View>
              </View>
              {onViewAllSubcategories ? (
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => onViewAllSubcategories(section)}
                  style={styles.viewAllRow}
                  accessibilityRole="button"
                  accessibilityLabel={`View all ${parentName} subcategories`}
                >
                  <Text style={styles.viewAllText}>View All</Text>
                  <ChevronRight size={13} color={Colors.primary} strokeWidth={2.5} />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Single Horizontal Slidable Row of Subcategory Cards Only */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.scrollListContainer}
            >
              {childSubcategories.map((subcat, idx) => {
                const tintBg = getTintForCategory(subcat.name, idx);
                const itemCount = subcat.productCount ?? subcat.products?.length ?? 0;
                return (
                  <TouchableOpacity
                    key={`sub-${subcat.id}`}
                    style={styles.card}
                    activeOpacity={0.82}
                    onPress={() => onSelectSubcategory(subcat)}
                    accessibilityRole="button"
                    accessibilityLabel={subcat.name}
                  >
                    {/* Card image (top, full-bleed) */}
                    <View style={[styles.cardImageWrap, { backgroundColor: tintBg }]}>
                      <CategoryCardImage uri={subcat.image} name={subcat.name} />
                    </View>

                    {/* Card info: subcategory name, item count, green arrow circle */}
                    <View style={styles.cardInfo}>
                      <View style={styles.cardTextWrap}>
                        <Text style={styles.cardTitle} numberOfLines={2}>
                          {subcat.name}
                        </Text>
                        <Text style={styles.cardCount} numberOfLines={1}>
                          {itemCount > 0 ? `${itemCount} items` : 'Explore'}
                        </Text>
                      </View>
                      <View style={styles.arrowCircle}>
                        <ChevronRight size={18} color={Colors.textWhite} strokeWidth={2.6} />
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    marginBottom: 16,
    gap: 22,
  },
  sectionCard: {
    paddingBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
  },
  accentBar: {
    width: 4,
    height: 22,
    borderRadius: 2,
    backgroundColor: Colors.primary,
    marginTop: 2,
    marginRight: 8,
  },
  headerTextWrap: {
    flex: 1,
  },
  sectionTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.3,
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 4,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  viewAllText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  scrollListContainer: {
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  card: {
    width: 160,
    backgroundColor: Colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
    shadowColor: Colors.text,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  cardImageWrap: {
    width: '100%',
    height: 148,
    backgroundColor: THEME_TINT,
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardInfo: {
    height: 88,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
  },
  cardTextWrap: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 13.5,
    lineHeight: 17,
    fontWeight: '700',
    color: Colors.text,
    minHeight: 34,
  },
  cardCount: {
    fontFamily: Fonts.regular,
    marginTop: 3,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  arrowCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
