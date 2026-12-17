import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  useWindowDimensions,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, MapPin, Store, CreditCard, ChevronRight, Plus, Check, Clock, Package } from 'lucide-react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { goBack } from '@/lib/navigation';
import { useCart } from '@/context/CartContext';
import apiClient from '@/config/api';
import { URLs } from '@/config/urls';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '@/constants/theme';
import RazorpayCheckout, { RazorpayOptions, RazorpaySuccess } from '@/components/RazorpayCheckout';
import RewardCelebrationModal, {
  type RewardCelebration,
} from '@/components/RewardCelebrationModal';
import { useBottomSpacing } from '@/hooks/useBottomSpacing';

type PaymentMethod = 'cod' | 'razorpay';

interface PlacedOrder {
  id: string;
  orderNumber: string;
}

interface Address {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
  is_shipping_default: number;
  is_billing_default: number;
}

// Product thumbnail for a bill line. Falls back to a placeholder box when the
// product has no image or the image fails to load, so the bill never shows a broken image.
function CheckoutProductImage({ uri, label }: { uri?: string | null; label?: string }) {
  const [failedUri, setFailedUri] = useState<string | null>(null);

  if (!uri || failedUri === uri) {
    return (
      <View style={styles.itemImageBox} accessibilityLabel={label}>
        <Package size={20} color={Colors.textMuted} strokeWidth={1.6} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={styles.itemImageBox}
      resizeMode="cover"
      onError={() => setFailedUri(uri)}
      accessibilityLabel={label}
    />
  );
}

export default function CheckoutScreen() {
  const router = useRouter();
  const { fetchCart } = useCart();
  const { insets, stickyFooterPaddingBottom } = useBottomSpacing();
  const { height: screenHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const [checkoutData, setCheckoutData] = useState<any>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedShippingAddress, setSelectedShippingAddress] = useState<Address | null>(null);
  const [selectedBillingAddress, setSelectedBillingAddress] = useState<Address | null>(null);
  const [selectedShippingMethods, setSelectedShippingMethods] = useState<Record<string, any>>({});
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [addressModalType, setAddressModalType] = useState<'shipping' | 'billing'>('shipping');
  const [newAddressVisible, setNewAddressVisible] = useState(false);

  // Payment
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [razorpayOptions, setRazorpayOptions] = useState<RazorpayOptions | null>(null);
  const [razorpayVisible, setRazorpayVisible] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);
  // Guards against handling more than one outcome (success/failure/dismiss) per Razorpay session
  const paymentActiveRef = useRef(false);
  // Reward celebration popup (coupon applied on this order); the stored
  // callback runs when the popup is dismissed.
  const [rewardCelebration, setRewardCelebration] = useState<RewardCelebration | null>(null);
  const afterRewardRef = useRef<(() => void) | null>(null);
  const pendingRewardRef = useRef<RewardCelebration | null>(null);

  const showRewardCelebration = useCallback(
    (reward: RewardCelebration, afterDismiss: () => void) => {
      afterRewardRef.current = afterDismiss;
      setRewardCelebration(reward);
    },
    []
  );

  const dismissRewardCelebration = useCallback(() => {
    setRewardCelebration(null);
    const after = afterRewardRef.current;
    afterRewardRef.current = null;
    after?.();
  }, []);

  // New Address Form Fields
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formState, setFormState] = useState('');
  const [formCountry, setFormCountry] = useState('India');
  const [formPostalCode, setFormPostalCode] = useState('');

  // Calculations state
  const [subTotal, setSubTotal] = useState(0);
  const [shippingTotal, setShippingTotal] = useState(0);
  const [gstTotal, setGstTotal] = useState(0);
  const [inclusiveGstTotal, setInclusiveGstTotal] = useState(0);
  const [grandTotal, setGrandTotal] = useState(0);
  const [packageCount, setPackageCount] = useState(0);
  const [totalQty, setTotalQty] = useState(0);

  const [dropLocationStatus, setDropLocationStatus] = useState<string | null>(null);

  const fetchDropLocationStatus = async () => {
    try {
      const dropRes = await apiClient.get(URLs.CUSTOMER_DROP_LOCATION_CURRENT);
      if (dropRes.data?.status) {
        setDropLocationStatus(dropRes.data.status);
      }
    } catch (e) {
      console.warn('Could not fetch drop location status:', e);
    }
  };

  const loadCheckoutDetails = async () => {
    try {
      setIsLoading(true);
      
      // 1. Fetch addresses
      const addressRes = await apiClient.get(URLs.ADDRESS_LIST);
      const addressList = addressRes.data?.addresses || [];
      setAddresses(addressList);
      
      const defaultShipping = addressList.find((a: Address) => a.is_shipping_default === 1) || addressList[0] || null;
      const defaultBilling = addressList.find((a: Address) => a.is_billing_default === 1) || addressList[0] || null;
      
      setSelectedShippingAddress(defaultShipping);
      setSelectedBillingAddress(defaultBilling);

      // 2. Fetch checkout items/packages
      const checkoutRes = await apiClient.get(URLs.CHECKOUT);
      if (checkoutRes.data && checkoutRes.data.packages) {
        setCheckoutData(checkoutRes.data);
        
        // Initialize default shipping method for each package
        const initialMethods: Record<string, any> = {};
        Object.entries(checkoutRes.data.packages).forEach(([pkgKey, pkgValue]: [string, any]) => {
          if (pkgValue.shipping && pkgValue.shipping.length > 0) {
            initialMethods[pkgKey] = pkgValue.shipping[0];
          }
        });
        setSelectedShippingMethods(initialMethods);
      } else {
        Alert.alert('Checkout Empty', 'You have no selected items to checkout.', [
          { text: 'OK', onPress: () => goBack() }
        ]);
      }

      // 3. Fetch drop location status
      await fetchDropLocationStatus();
    } catch (error) {
      console.error('Failed to load checkout information:', error);
      Alert.alert('Error', 'Unable to fetch checkout details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCheckoutDetails();
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchDropLocationStatus();
    }, [])
  );

  // Update calculations whenever checkoutData changes
  useEffect(() => {
    if (!checkoutData || !checkoutData.packages) return;

    let sub = 0;
    let qty = 0;
    let pkgCount = Object.keys(checkoutData.packages).length;
    let exclusiveGst = 0;
    let inclusiveGst = 0;

    // Calculate subtotal, quantities, and GST breakdown from items
    Object.values(checkoutData.packages).forEach((pkg: any) => {
      pkg.items.forEach((item: any) => {
        const itemPrice = parseFloat(item.price) || 0;
        const itemQty = parseInt(item.qty, 10) || 1;
        const baseTotal = itemPrice * itemQty;
        sub += baseTotal;
        qty += itemQty;

        // Check GST attributes
        let rate = 0;
        let isInclusive = false;

        if (item.gst_rate !== undefined && item.gst_rate !== null) {
          rate = parseFloat(item.gst_rate) || 0;
          isInclusive = Boolean(item.is_inclusive);
        } else if (item.product?.product?.gst_group) {
          const g = item.product.product.gst_group;
          rate = parseFloat(g.total_percent ?? g.totalPercent) || 0;
          isInclusive = Boolean(g.is_inclusive ?? g.isInclusive);
        }

        if (rate > 0) {
          if (isInclusive) {
            const taxable = baseTotal / (1 + rate / 100);
            inclusiveGst += (baseTotal - taxable);
          } else {
            exclusiveGst += (baseTotal * rate) / 100;
          }
        }
      });
    });

    // If server provides authoritative totals, use them
    if (checkoutData.totals) {
      setSubTotal(checkoutData.totals.sub_total ?? sub);
      setGstTotal(checkoutData.totals.exclusive_tax ?? exclusiveGst);
      setInclusiveGstTotal(checkoutData.totals.inclusive_tax ?? inclusiveGst);
      setShippingTotal(0); // Delivery charges are 0 / disabled
      setGrandTotal(checkoutData.totals.grand_total ?? (sub + (checkoutData.totals.exclusive_tax ?? exclusiveGst)));
    } else {
      setSubTotal(sub);
      setGstTotal(exclusiveGst);
      setInclusiveGstTotal(inclusiveGst);
      setShippingTotal(0);
      setGrandTotal(sub + exclusiveGst);
    }

    setTotalQty(qty);
    setPackageCount(pkgCount);
  }, [checkoutData]);

  const handleAddAddress = async () => {
    if (!formName || !formPhone || !formAddress || !formCity || !formState || !formPostalCode) {
      Alert.alert('Fields Required', 'Please fill out all mandatory fields.');
      return;
    }
    
    try {
      setIsLoading(true);
      await apiClient.post(URLs.ADD_ADDRESS, {
        name: formName,
        phone: formPhone,
        email:
          formEmail ||
          `no-email@${(() => {
            try {
              return new URL(URLs.WEBSITE_URL).hostname;
            } catch {
              return 'invalid.local';
            }
          })()}`,
        address: formAddress,
        city: formCity,
        state: formState,
        country: formCountry,
        postal_code: formPostalCode,
        is_shipping_default: addresses.length === 0 ? 1 : 0,
        is_billing_default: addresses.length === 0 ? 1 : 0,
      });

      // Reset address forms
      setFormName('');
      setFormPhone('');
      setFormEmail('');
      setFormAddress('');
      setFormCity('');
      setFormState('');
      setFormPostalCode('');
      setNewAddressVisible(false);

      // Refresh details
      await loadCheckoutDetails();
    } catch (e) {
      console.error('Add address error:', e);
      Alert.alert('Error', 'Failed to add address.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedShippingAddress) {
      Alert.alert('Address Required', 'Please select a shipping address.');
      return;
    }
    if (!selectedBillingAddress) {
      Alert.alert('Address Required', 'Please select a billing address.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Build product_info object mapping product_id to its parameters
      const productInfo: Record<string, any> = {};
      Object.values(checkoutData.packages).forEach((pkg: any) => {
        pkg.items.forEach((item: any) => {
          const itemPrice = parseFloat(item.price) || 0;
          const itemQty = typeof item.qty === 'number' ? item.qty : parseInt(item.qty.toString(), 10) || 1;
          const lineTotal = item.total_price !== undefined ? parseFloat(item.total_price) : itemPrice * itemQty;
          productInfo[item.product_id] = {
            price: item.price.toString(),
            total_price: lineTotal.toString(),
            qty: itemQty,
          };
        });
      });

      // 2. Prepare FormData body
      const orderFormData = new FormData();
      orderFormData.append('customer_shipping_address', selectedShippingAddress.id.toString());
      orderFormData.append('customer_billing_address', selectedBillingAddress.id.toString());
      orderFormData.append('customer_email', selectedShippingAddress.email);
      orderFormData.append('customer_phone', selectedShippingAddress.phone);
      orderFormData.append('customer_name', selectedShippingAddress.name);
      orderFormData.append('number_of_item', totalQty.toString());
      orderFormData.append('number_of_package', packageCount.toString());
      orderFormData.append('shipping_total', shippingTotal.toFixed(2));
      orderFormData.append('discount_total', '0.00');
      orderFormData.append('tax_total', gstTotal.toFixed(2));
      orderFormData.append('delivery_type', 'home_delivery');
      orderFormData.append('pickup_location_id', '0');
      orderFormData.append('sub_total', subTotal.toFixed(2));
      orderFormData.append('grand_total', grandTotal.toFixed(2));
      // payment_method '1' = Cash on Delivery; anything else is stored as an ONLINE order awaiting payment
      orderFormData.append('payment_method', paymentMethod === 'cod' ? '1' : 'razorpay');
      orderFormData.append('payment_id', 'id');
      orderFormData.append('wallet_amount', '0');
      
      // Pass product_info as a JSON string matching backend requirements
      orderFormData.append('product_info', JSON.stringify(productInfo));

      // Send to backend
      const response = await apiClient.post(URLs.ORDER_STORE, orderFormData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const placedReward: RewardCelebration | null = response.data?.reward
        ? {
            couponCode: response.data.reward.couponCode || null,
            discountAmount: Number(response.data.reward.discountAmount || 0),
            walletCreditAmount: Number(response.data.reward.walletCreditAmount || 0),
            orderNumber: response.data.order?.orderNumber
              ? String(response.data.order.orderNumber)
              : null,
          }
        : null;
      const hasReward =
        !!placedReward &&
        ((placedReward.discountAmount ?? 0) > 0 || (placedReward.walletCreditAmount ?? 0) > 0);

      if ((response.status === 201 || response.status === 200) && paymentMethod === 'razorpay') {
        const order = response.data?.order;
        const placed: PlacedOrder = {
          id: String(order.id),
          orderNumber: String(order.orderNumber),
        };
        setPlacedOrder(placed);
        // Celebrate after payment verifies, not before the payment sheet.
        pendingRewardRef.current = hasReward ? placedReward : null;
        await fetchCart(); // order-store has already removed these items from the cart
        await startRazorpayPayment(placed);
      } else if (response.status === 201 || response.status === 200) {
        if (hasReward && placedReward) {
          showRewardCelebration(placedReward, () => {
            void (async () => {
              await fetchCart(); // Clear cart items locally
              router.replace('/(tabs)');
            })();
          });
        } else {
          Alert.alert('Success', 'Order placed successfully!', [
            {
              text: 'OK',
              onPress: async () => {
                await fetchCart(); // Clear cart items locally
                router.replace('/(tabs)');
              },
            },
          ]);
        }
      } else {
        Alert.alert('Error', 'Failed to place the order.');
      }
    } catch (e: any) {
      console.error('Order Placement Error:', e?.response?.data || e.message);
      Alert.alert('Order Placement Failed', e?.response?.data?.message || 'Error occurred while placing the order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startRazorpayPayment = async (order: PlacedOrder) => {
    try {
      setIsSubmitting(true);
      // The backend derives the amount from the order and the customer from the auth token
      const res = await apiClient.post(URLs.RAZORPAY_CREATE_ORDER, {
        orderId: order.id,
        purpose: 'ORDER',
      });
      const { razorpayOrderId, amount, currency, keyId } = res.data || {};
      if (!razorpayOrderId || !keyId) throw new Error('Invalid Razorpay order response');

      setRazorpayOptions({
        keyId,
        razorpayOrderId,
        amount,
        currency,
        name: 'Dhatri',
        description: `Order #${order.orderNumber}`,
        prefill: {
          name: selectedShippingAddress?.name,
          email: selectedShippingAddress?.email,
          contact: selectedShippingAddress?.phone,
        },
      });
      paymentActiveRef.current = true;
      setRazorpayVisible(true);
    } catch (e: any) {
      console.error('Razorpay create-order error:', e?.response?.data || e.message);
      handlePaymentIncomplete(order, e?.response?.data?.error || 'Unable to start online payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentIncomplete = (order: PlacedOrder, reason: string) => {
    Alert.alert(
      'Payment Not Completed',
      `${reason}\n\nOrder #${order.orderNumber} has been placed with payment pending.`,
      [
        { text: 'Pay Later', style: 'cancel', onPress: () => router.replace('/(tabs)/orders') },
        { text: 'Retry Payment', onPress: () => startRazorpayPayment(order) },
      ],
    );
  };

  const handleRazorpaySuccess = async (payment: RazorpaySuccess) => {
    if (!paymentActiveRef.current || !placedOrder) return;
    paymentActiveRef.current = false;
    setRazorpayVisible(false);
    setIsSubmitting(true);
    try {
      // Only Razorpay's signed response is sent; the backend verifies it with the key secret
      await apiClient.post(URLs.RAZORPAY_VERIFY, payment);
      const pendingReward = pendingRewardRef.current;
      pendingRewardRef.current = null;
      if (pendingReward) {
        showRewardCelebration(pendingReward, () => router.replace('/(tabs)'));
      } else {
        Alert.alert('Payment Successful', `Order #${placedOrder.orderNumber} has been paid and placed successfully!`, [
          { text: 'OK', onPress: () => router.replace('/(tabs)') },
        ]);
      }
    } catch (e: any) {
      console.error('Razorpay verify error:', e?.response?.data || e.message);
      Alert.alert(
        'Verification Pending',
        `We received your payment (ID: ${payment.razorpay_payment_id}) but could not confirm it yet. ` +
          `Order #${placedOrder.orderNumber} will be updated shortly.`,
        [{ text: 'OK', onPress: () => router.replace('/(tabs)/orders') }],
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRazorpayFailure = (message: string) => {
    if (!paymentActiveRef.current || !placedOrder) return;
    paymentActiveRef.current = false;
    setRazorpayVisible(false);
    handlePaymentIncomplete(placedOrder, message);
  };

  const handleRazorpayDismiss = () => handleRazorpayFailure('Payment was cancelled.');

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Fetching checkout package details...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => goBack()} style={styles.backBtn}>
          <ArrowLeft size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Order Checkout</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Addresses Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <MapPin size={18} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Delivery Addresses</Text>
          </View>

          {/* Shipping Address */}
          <TouchableOpacity
            style={styles.addressSelector}
            onPress={() => {
              setAddressModalType('shipping');
              setAddressModalVisible(true);
            }}
            activeOpacity={0.7}
          >
            <View style={styles.addressInfo}>
              <Text style={styles.addressLabel}>Shipping Address</Text>
              {selectedShippingAddress ? (
                <>
                  <Text style={styles.addressName}>{selectedShippingAddress.name}</Text>
                  <Text style={styles.addressDetail}>
                    {selectedShippingAddress.address}, {selectedShippingAddress.city}, {selectedShippingAddress.state} - {selectedShippingAddress.postal_code}
                  </Text>
                  <Text style={styles.addressContact}>Phone: {selectedShippingAddress.phone}</Text>
                </>
              ) : (
                <Text style={styles.noAddressText}>No shipping address selected</Text>
              )}
            </View>
            <ChevronRight size={18} color="#64748b" />
          </TouchableOpacity>

          {/* Official Drop Dock Pinpoint Action & Status Badge */}
          <View style={styles.dropLocationContainer}>
            <TouchableOpacity
              style={styles.pinpointBtn}
              onPress={() => router.push('/location/select' as any)}
              activeOpacity={0.7}
            >
              <View style={styles.pinpointBtnLeft}>
                <MapPin size={15} color={Colors.primary} />
                <Text style={styles.pinpointBtnText}>Pinpoint Store Dock on Map</Text>
              </View>
              <ChevronRight size={16} color={Colors.primary} />
            </TouchableOpacity>

            {dropLocationStatus === 'PENDING_APPROVAL' && (
              <View style={styles.pendingBadge}>
                <Clock size={14} color="#b45309" />
                <Text style={styles.pendingBadgeText}>
                  Proposed location under verification by Dhatri
                </Text>
              </View>
            )}
          </View>

          <View style={styles.divider} />

          {/* Billing Address */}
          <TouchableOpacity
            style={styles.addressSelector}
            onPress={() => {
              setAddressModalType('billing');
              setAddressModalVisible(true);
            }}
            activeOpacity={0.7}
          >
            <View style={styles.addressInfo}>
              <Text style={styles.addressLabel}>Billing Address</Text>
              {selectedBillingAddress ? (
                <>
                  <Text style={styles.addressName}>{selectedBillingAddress.name}</Text>
                  <Text style={styles.addressDetail}>
                    {selectedBillingAddress.address}, {selectedBillingAddress.city}, {selectedBillingAddress.state} - {selectedBillingAddress.postal_code}
                  </Text>
                  <Text style={styles.addressContact}>Phone: {selectedBillingAddress.phone}</Text>
                </>
              ) : (
                <Text style={styles.noAddressText}>No billing address selected</Text>
              )}
            </View>
            <ChevronRight size={18} color="#64748b" />
          </TouchableOpacity>
        </View>

        {/* Packages Section */}
        {checkoutData && checkoutData.packages && Object.entries(checkoutData.packages).map(([pkgKey, pkgValue]: [string, any]) => {
          const sellerName = pkgValue.items?.[0]?.seller?.seller_shop_name || `Seller Package #${pkgKey}`;
          const currentShipping = selectedShippingMethods[pkgKey] || pkgValue.shipping?.[0];

          return (
            <View key={pkgKey} style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Store size={18} color={Colors.primary} />
                <Text style={styles.sectionTitle}>{sellerName}</Text>
              </View>

              {/* Package Items */}
              <View style={styles.itemsList}>
                {pkgValue.items.map((item: any) => {
                  const itemPrice = parseFloat(item.price) || 0;
                  const itemQty = parseInt(item.qty, 10) || 1;
                  const baseTotal = itemPrice * itemQty;

                  let rate = 0;
                  let isInclusive = false;

                  if (item.gst_rate !== undefined && item.gst_rate !== null) {
                    rate = parseFloat(item.gst_rate) || 0;
                    isInclusive = Boolean(item.is_inclusive);
                  } else if (item.product?.product?.gst_group) {
                    const g = item.product.product.gst_group;
                    rate = parseFloat(g.total_percent ?? g.totalPercent) || 0;
                    isInclusive = Boolean(g.is_inclusive ?? g.isInclusive);
                  }

                  const lineTotal = item.total_price !== undefined
                    ? parseFloat(item.total_price)
                    : (isInclusive ? baseTotal : baseTotal + (baseTotal * rate) / 100);

                  const productName = item.product?.product?.product_name || 'Product';
                  const thumbSrc =
                    item.product?.product?.thumbnail_image_source ||
                    item.product?.product?.thumbnail_image_url ||
                    item.product?.product?.thum_img ||
                    item.product?.product?.thumb_img ||
                    item.product?.thumbnail_image_source ||
                    item.thumbnail_image_source ||
                    item.thum_img;
                  const productImg = thumbSrc ? URLs.assetUrl(thumbSrc) : null;

                  return (
                    <View key={item.id} style={styles.itemCard}>
                      <View style={styles.itemCardRow}>
                        <CheckoutProductImage uri={productImg} label={productName} />
                        <View style={styles.itemCardContent}>
                      <View style={styles.itemRowTop}>
                        <Text style={styles.itemName} numberOfLines={2}>
                          {productName}
                        </Text>
                        <Text style={styles.itemPrice}>₹{lineTotal.toLocaleString('en-IN')}</Text>
                      </View>
                      <View style={styles.itemRowBottom}>
                        <Text style={styles.itemMetaText}>
                          Qty: {itemQty} × ₹{itemPrice.toLocaleString('en-IN')}
                        </Text>
                        {rate > 0 ? (
                          <View
                            style={[
                              styles.gstBadge,
                              isInclusive ? styles.gstBadgeInclusive : styles.gstBadgeExclusive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.gstBadgeText,
                                isInclusive ? styles.gstBadgeTextInclusive : styles.gstBadgeTextExclusive,
                              ]}
                            >
                              GST {rate}% ({isInclusive ? 'Incl.' : '+ Excl.'})
                            </Text>
                          </View>
                        ) : (
                          <View style={[styles.gstBadge, styles.gstBadgeExempt]}>
                            <Text style={[styles.gstBadgeText, styles.gstBadgeTextExempt]}>
                              GST 0% (Exempt)
                            </Text>
                          </View>
                        )}
                      </View>
                        </View>
                      </View>

                      {/* Item-level Tax Breakdown */}
                      {rate > 0 && (
                        <View style={styles.itemTaxBreakdownRow}>
                          <Text style={styles.itemTaxDetailText}>
                            Taxable: ₹{(isInclusive ? baseTotal / (1 + rate / 100) : baseTotal).toFixed(2)}
                          </Text>
                          <Text style={styles.itemTaxDetailText}>
                            GST ({rate}%): ₹{(isInclusive ? (baseTotal - baseTotal / (1 + rate / 100)) : (baseTotal * rate) / 100).toFixed(2)}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}

        {/* Payment Method Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <CreditCard size={18} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Payment Method</Text>
          </View>
          {([
            { key: 'cod', label: 'Cash on Delivery (COD)' },
            { key: 'razorpay', label: 'Pay Online (UPI / Card / Netbanking)' },
          ] as { key: PaymentMethod; label: string }[]).map((opt) => {
            const isSelected = paymentMethod === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={styles.paymentOption}
                onPress={() => setPaymentMethod(opt.key)}
                activeOpacity={0.7}
              >
                <View style={styles.paymentOptionLeft}>
                  <View style={isSelected ? styles.paymentRadioActive : styles.paymentRadio}>
                    {isSelected && <View style={styles.paymentRadioInner} />}
                  </View>
                  <Text style={styles.paymentText}>{opt.label}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Pricing Summary */}
        <View style={styles.sectionCard}>
          <Text style={styles.summaryTitle}>Bill Details</Text>
          
          <View style={styles.summaryItem}>
            <Text style={styles.summaryText}>Items Subtotal</Text>
            <Text style={styles.summaryValue}>₹{subTotal.toLocaleString('en-IN')}</Text>
          </View>

          {gstTotal > 0 && (
            <View style={styles.summaryItem}>
              <Text style={styles.summaryText}>GST Taxes (Exclusive)</Text>
              <Text style={[styles.summaryValue, { color: '#059669' }]}>
                + ₹{gstTotal.toLocaleString('en-IN')}
              </Text>
            </View>
          )}

          {inclusiveGstTotal > 0 && (
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryText, { color: '#64748b' }]}>
                GST Included (in MRP)
              </Text>
              <Text style={[styles.summaryValue, { color: '#64748b', fontWeight: '500' }]}>
                ₹{inclusiveGstTotal.toLocaleString('en-IN')} (incl.)
              </Text>
            </View>
          )}

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <Text style={styles.grandTotalText}>Grand Total</Text>
            <Text style={styles.grandTotalValue}>₹{grandTotal.toLocaleString('en-IN')}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Place Order Footer */}
      <View style={[styles.footerPanel, { paddingBottom: stickyFooterPaddingBottom }]}>
        <View>
          <Text style={styles.footerTotalLabel}>Total Amount</Text>
          <Text style={styles.footerTotalPrice}>₹{grandTotal.toLocaleString('en-IN')}</Text>
        </View>
        <TouchableOpacity
          style={styles.placeOrderBtn}
          onPress={handlePlaceOrder}
          disabled={isSubmitting}
        >
          <LinearGradient
            colors={[Colors.primary, Colors.primaryDark]}
            style={styles.placeOrderBtnGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.placeOrderBtnText}>
                {paymentMethod === 'razorpay' ? 'Pay & Place Order' : 'Place Order'}
              </Text>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <RazorpayCheckout
        visible={razorpayVisible}
        options={razorpayOptions}
        onSuccess={handleRazorpaySuccess}
        onFailure={handleRazorpayFailure}
        onDismiss={handleRazorpayDismiss}
      />

      <RewardCelebrationModal
        visible={rewardCelebration !== null}
        reward={rewardCelebration}
        onClose={dismissRewardCelebration}
        onViewRewards={async () => {
          await fetchCart();
          setRewardCelebration(null);
          afterRewardRef.current = null;
          router.replace('/rewards' as any);
        }}
      />

      {/* Address Selector / Creation Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={addressModalVisible}
        statusBarTranslucent
        onRequestClose={() => {
          Keyboard.dismiss();
          setAddressModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={[
            styles.modalOverlay,
            Platform.OS === 'android' && keyboardHeight > 0
              ? { paddingBottom: keyboardHeight }
              : undefined,
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.modalContent,
              {
                maxHeight:
                  keyboardHeight > 0
                    ? Math.max(240, screenHeight - keyboardHeight - Math.max(insets.top, 24) - 16)
                    : screenHeight * 0.8,
                paddingBottom: keyboardHeight > 0 ? 16 : Math.max(insets.bottom, 20),
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Select {addressModalType === 'shipping' ? 'Shipping' : 'Billing'} Address
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setNewAddressVisible(true);
                }}
                style={styles.addAddressModalBtn}
              >
                <Plus size={16} color={Colors.primary} style={{ marginRight: 4 }} />
                <Text style={styles.addAddressModalTxt}>Add New</Text>
              </TouchableOpacity>
            </View>

            {newAddressVisible ? (
              <ScrollView
                style={styles.addressForm}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={styles.formTitle}>Add New Address</Text>
                
                <TextInput
                  placeholder="Full Name *"
                  value={formName}
                  onChangeText={setFormName}
                  style={styles.formInput}
                  placeholderTextColor="#94a3b8"
                />
                
                <TextInput
                  placeholder="Phone Number *"
                  value={formPhone}
                  onChangeText={setFormPhone}
                  keyboardType="phone-pad"
                  style={styles.formInput}
                  placeholderTextColor="#94a3b8"
                />

                <TextInput
                  placeholder="Email Address"
                  value={formEmail}
                  onChangeText={setFormEmail}
                  keyboardType="email-address"
                  style={styles.formInput}
                  placeholderTextColor="#94a3b8"
                />

                <TextInput
                  placeholder="Address Details *"
                  value={formAddress}
                  onChangeText={setFormAddress}
                  style={styles.formInput}
                  placeholderTextColor="#94a3b8"
                />

                <TextInput
                  placeholder="City *"
                  value={formCity}
                  onChangeText={setFormCity}
                  style={styles.formInput}
                  placeholderTextColor="#94a3b8"
                />

                <TextInput
                  placeholder="State *"
                  value={formState}
                  onChangeText={setFormState}
                  style={styles.formInput}
                  placeholderTextColor="#94a3b8"
                />

                <TextInput
                  placeholder="Zip Code / Postal Code *"
                  value={formPostalCode}
                  onChangeText={setFormPostalCode}
                  keyboardType="number-pad"
                  style={styles.formInput}
                  placeholderTextColor="#94a3b8"
                />

                <View style={styles.formActions}>
                  <TouchableOpacity
                    onPress={() => setNewAddressVisible(false)}
                    style={styles.formCancelBtn}
                  >
                    <Text style={styles.formCancelBtnTxt}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleAddAddress}
                    style={styles.formSubmitBtn}
                  >
                    <Text style={styles.formSubmitBtnTxt}>Save Address</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : (
              <ScrollView style={styles.addressList}>
                {addresses.length === 0 ? (
                  <View style={styles.emptyAddress}>
                    <Text style={styles.emptyAddressText}>No addresses found.</Text>
                  </View>
                ) : (
                  addresses.map((addr) => {
                    const isSelected = addressModalType === 'shipping'
                      ? selectedShippingAddress?.id === addr.id
                      : selectedBillingAddress?.id === addr.id;

                    return (
                      <TouchableOpacity
                        key={addr.id}
                        style={[styles.addressCard, isSelected && styles.addressCardActive]}
                        onPress={() => {
                          if (addressModalType === 'shipping') {
                            setSelectedShippingAddress(addr);
                          } else {
                            setSelectedBillingAddress(addr);
                          }
                          setAddressModalVisible(false);
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.addressCardName}>{addr.name}</Text>
                          <Text style={styles.addressCardDetail}>
                            {addr.address}, {addr.city}, {addr.state} - {addr.postal_code}
                          </Text>
                          <Text style={styles.addressCardContact}>Phone: {addr.phone}</Text>
                        </View>
                        {isSelected && <Check size={18} color={Colors.primary} />}
                      </TouchableOpacity>
                    );
                  })
                )}

                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setAddressModalVisible(false);
                  }}
                  style={styles.closeModalBtn}
                >
                  <Text style={styles.closeModalBtnTxt}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 12,
    fontWeight: '500',
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    gap: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  addressSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addressInfo: {
    flex: 1,
    gap: 4,
  },
  addressLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  addressName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
  },
  addressDetail: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 18,
  },
  addressContact: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  noAddressText: {
    fontSize: 13,
    color: '#ef4444',
    fontWeight: '500',
  },
  dropLocationContainer: {
    gap: 8,
    marginTop: 4,
  },
  pinpointBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  pinpointBtnLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinpointBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 8,
  },
  pendingBadgeText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#b45309',
    flex: 1,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
  },
  itemsList: {
    gap: 10,
  },
  itemCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    gap: 6,
  },
  itemCardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  itemCardContent: {
    flex: 1,
    gap: 6,
  },
  itemImageBox: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemRowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  itemName: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '600',
    flex: 1,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemMetaText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  gstBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
  },
  gstBadgeExclusive: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  gstBadgeInclusive: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
  },
  gstBadgeExempt: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  gstBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  gstBadgeTextExclusive: {
    color: '#047857',
  },
  gstBadgeTextInclusive: {
    color: '#1d4ed8',
  },
  gstBadgeTextExempt: {
    color: '#64748b',
  },
  itemTaxBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 6,
  },
  itemTaxDetailText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemQty: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
    marginRight: 16,
  },
  paymentOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  paymentOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  paymentRadioActive: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  paymentRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
  paymentText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 4,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  summaryText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '600',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 8,
  },
  grandTotalText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  grandTotalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  footerPanel: {
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerTotalLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  footerTotalPrice: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
  },
  placeOrderBtn: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  placeOrderBtnGradient: {
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeOrderBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1,
  },
  addAddressModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addAddressModalTxt: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  addressList: {
    gap: 12,
  },
  emptyAddress: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyAddressText: {
    color: '#64748b',
    fontSize: 13,
  },
  addressCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  addressCardActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary10,
  },
  addressCardName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 2,
  },
  addressCardDetail: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 16,
  },
  addressCardContact: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
    marginTop: 4,
  },
  closeModalBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 8,
  },
  closeModalBtnTxt: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '600',
  },
  addressForm: {
    gap: 12,
  },
  formTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 12,
  },
  formInput: {
    height: 48,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#fff',
    marginBottom: 12,
  },
  formActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
    marginBottom: 32,
  },
  formCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
  },
  formCancelBtnTxt: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '600',
  },
  formSubmitBtn: {
    flex: 2,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
  },
  formSubmitBtnTxt: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});
