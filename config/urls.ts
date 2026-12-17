import { Platform } from 'react-native';

// ─── Environment (read directly from `.env`) ────────────────────────────────
// Expo inlines EXPO_PUBLIC_* vars from `.env` into `process.env` at build
// time — there is no runtime .env file in a React Native bundle, so this
// is the one place those values are read. Flip ONE flag in `.env` and
// restart Metro (`npx expo start -c`) to switch backends:
//
//   EXPO_PUBLIC_API_ENV=local       → EXPO_PUBLIC_LOCAL_HOST_URL (dev machine)
//   EXPO_PUBLIC_API_ENV=production  → EXPO_PUBLIC_PRODUCTION_HOST_URL (hosted)
//
// Android emulator can't reach the dev machine via localhost, so a local
// localhost/127.0.0.1 host is rewritten to 10.0.2.2 there; on a physical
// device set EXPO_PUBLIC_LOCAL_HOST_URL to the machine's LAN IP instead.
// Legacy EXPO_PUBLIC_HOST_URL, when set, overrides the flag-selected host.
// If the selected host is missing there is NO silent fallback to any
// hardcoded URL — it logs an error (dev) and calls fail visibly.
function envValue(name: string): string {
  return process.env[name]?.trim() ?? '';
}
function normalizeHost(value: string): string {
  return value.replace(/\/+$/, '');
}

export type ApiEnv = 'local' | 'production';
export const API_ENV: ApiEnv =
  envValue('EXPO_PUBLIC_API_ENV').toLowerCase() === 'local' ? 'local' : 'production';
export const IS_LOCAL_API = API_ENV === 'local';

const LOCAL_HOST_URL = normalizeHost(envValue('EXPO_PUBLIC_LOCAL_HOST_URL'));
const PRODUCTION_HOST_URL = normalizeHost(envValue('EXPO_PUBLIC_PRODUCTION_HOST_URL'));
const legacyHostUrl = normalizeHost(envValue('EXPO_PUBLIC_HOST_URL'));
const selectedHost = IS_LOCAL_API
  ? LOCAL_HOST_URL || legacyHostUrl
  : PRODUCTION_HOST_URL || legacyHostUrl;

export const API_HOST: string =
  Platform.OS === 'android'
    ? selectedHost.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(:\d+)?/, '$110.0.2.2$3')
    : selectedHost;

if (!API_HOST && typeof __DEV__ !== 'undefined' && __DEV__) {
  console.error(
    `[env] No API host configured for EXPO_PUBLIC_API_ENV="${API_ENV}". ` +
      `Set ${IS_LOCAL_API ? 'EXPO_PUBLIC_LOCAL_HOST_URL' : 'EXPO_PUBLIC_PRODUCTION_HOST_URL'} in .env and restart Metro.`
  );
}

/** 'next' = Next.js API (`/api/v1/app`), 'legacy' = PHP API (`/api`). */
export const API_STYLE: 'next' | 'legacy' =
  envValue('EXPO_PUBLIC_API_STYLE').toLowerCase() === 'legacy' ? 'legacy' : 'next';
export const IS_NEXTJS_API = API_STYLE === 'next';

const rawWebsiteUrl = normalizeHost(envValue('EXPO_PUBLIC_WEBSITE_URL'));
export const WEBSITE_URL = rawWebsiteUrl ? `${rawWebsiteUrl}/` : '';

/** Support contacts (digits-only WhatsApp number, e.g. 919876543210). */
export const SUPPORT_WHATSAPP_NUMBER = envValue(
  'EXPO_PUBLIC_SUPPORT_WHATSAPP_NUMBER'
).replace(/\D/g, '');
export const SUPPORT_PHONE_DISPLAY = envValue('EXPO_PUBLIC_SUPPORT_PHONE_DISPLAY');

/**
 * API request/response terminal logging (config/api.ts).
 * EXPO_PUBLIC_API_LOGGING=true|false in .env; unset → on in dev, off in release.
 */
const rawApiLogging = envValue('EXPO_PUBLIC_API_LOGGING').toLowerCase();
export const API_LOGGING =
  rawApiLogging === ''
    ? typeof __DEV__ !== 'undefined' && __DEV__
    : rawApiLogging === 'true' || rawApiLogging === '1';

/** Store identifiers for the in-app update check. */
export const ANDROID_PACKAGE_ID = envValue('EXPO_PUBLIC_ANDROID_PACKAGE_ID');
export const IOS_APP_STORE_ID = envValue('EXPO_PUBLIC_IOS_APP_STORE_ID');

// ─── Base ───────────────────────────────────────────────────────────────────
export const PUBLIC_URL = `${WEBSITE_URL}public/`;
export const DRIVERS_API_URL = `${WEBSITE_URL}api/drivers`;

const HOST = API_HOST;
const isNextJsBackend = IS_NEXTJS_API;
const API = isNextJsBackend ? `${HOST}/api/v1/app` : `${HOST}/api`;

// ─── Endpoints (ported from Flutter URLs mixin) ──────────────────────────────
export const URLs = {
  HOST,
  API_URL: API,
  API_ENV,
  IS_LOCAL_API,
  WEBSITE_URL,
  PUBLIC_URL,
  DRIVERS_API_URL,

  // Home
  HOME_PAGE:          `${API}/homepage-data`,
  MERCHANDISING_HOME: `${API}/merchandising/home`,
  MERCHANDISING_SECTION: (slug: string) => `${API}/merchandising/sections/${slug}/products`,

  // Products
  ALL_PRODUCTS:       `${API}/seller/products`,
  ALL_RECOMMENDED:    `${API}/seller/product/recomanded-product`,
  ALL_TOP_PICKS:      `${API}/seller/product/top-picks`,
  SORT_PRODUCTS:      `${API}/seller/product/sort-before-filter`,
  SORT_ALL_PRODUCTS:  `${API}/seller/product/filter/fetch-data`,
  FILTER_ALL_PRODUCTS:`${API}/seller/product/filter/filter-product-page-by-type`,
  FILTER_SELLER_PRODUCTS: `${API}/seller/filter-by-type`,
  PRODUCT_PRICE_SKU_WISE: `${API}/seller/product/get-sku-wise-price`,

  // Categories
  ALL_CATEGORY:       `${API}/product/category`,
  TOP_CATEGORY:       `${API}/product/category/filter/top`,

  // Brands
  ALL_BRAND:          `${API}/product/brand`,
  BRAND_SUGGESTIONS:  `${API}/seller/brand-suggestions`,

  // Sliders
  ALL_SLIDERS:        `${API}/appearance/sliders`,

  // Tags
  SINGLE_TAG_PRODUCTS:`${API}/product/tag`,

  // Auth
  LOGIN:              isNextJsBackend ? `${API}/auth/login` : `${API}/login`,
  REGISTER:           isNextJsBackend ? `${API}/auth/register` : `${API}/register`,
  LOGOUT:             isNextJsBackend ? `${API}/auth/logout` : `${API}/logout`,
  SOCIAL_LOGIN:       isNextJsBackend ? `${API}/auth/login` : `${API}/social-login`,
  FORGOT_PASSWORD:    isNextJsBackend ? `${API}/auth/login` : `${API}/forgot-password`,
  CHANGE_PASSWORD:    isNextJsBackend ? `${API}/auth/login` : `${API}/change-password`,
  OTP_SEND:           isNextJsBackend ? `${API}/auth/otp/send` : `${API}/general-setting/send-otp`,
  GET_USER:           isNextJsBackend ? `${API}/auth/me` : `${API}/get-user`,

  // Registration wizard: phone+OTP verify (LOGIN above) -> warehouse -> details -> [documents]
  ONBOARDING_STEP:    `${API}/auth/onboarding`,
  WAREHOUSES_SEARCH:  `${API}/customer/warehouses`,
  UPLOAD_DOCUMENT:    `${API}/customer/upload-document`,
  APP_CONFIG:         `${API}/config`,

  // Profile
  UPDATE_USER_PROFILE:`${API}/profile/update-information`,
  UPDATE_PROFILE_PHOTO:`${API}/profile/update-photo`,
  CUSTOMER_GET_DATA:  `${API}/profile/get-customer-data`,
  USER_DELETE:        `${API}/customers/delete`,

  // Address
  ADDRESS_LIST:       `${API}/profile/address-list`,
  ADD_ADDRESS:        `${API}/profile/address-store`,
  DELETE_ADDRESS:     `${API}/profile/address-delete`,
  ADDRESS_SET_DEFAULT_BILLING:  `${API}/profile/default-billing-address`,
  ADDRESS_SET_DEFAULT_SHIPPING: `${API}/profile/default-shipping-address`,
  editAddress: (addressId: string | number) =>
    `${API}/profile/address-update/${addressId}`,

  // Location
  COUNTRY:            `${API}/location/country`,
  stateByCountry: (countryId: string | number) =>
    `${API}/location/country/${countryId}/states`,
  cityByState: (stateId: string | number) =>
    `${API}/location/state/${stateId}/cities`,

  // Official Customer Drop Location & Admin Approval
  CUSTOMER_DROP_LOCATION_CURRENT:        `${API}/location/current`,
  CUSTOMER_DROP_LOCATION_REQUEST_CHANGE: `${API}/location/request-change`,
  LOCATION_SEARCH_AUTOCOMPLETE:          `${API}/location/search`,
  LOCATION_REVERSE_GEOCODE:              `${API}/location/reverse-geocode`,

  // Orders
  ALL_ORDER_LIST:           `${API}/order-list`,
  ALL_ORDER_PENDING_LIST:   `${API}/order-pending-list`,
  ALL_ORDER_CANCEL_LIST:    `${API}/order-cancel-list`,
  ALL_ORDER_REFUND_LIST:    `${API}/order-refund-list`,
  ALL_ORDER_DELIVERY_PROCESS:`${API}/delivery-processes`,
  ORDER_TO_SHIP:            `${API}/order-to-ship`,
  ORDER_TO_RECEIVE:         `${API}/order-to-receive`,
  ORDER_STORE:              `${API}/order-store`,
  ORDER_PAYMENT_STORE:      `${API}/order-payment-info-store`,
  ORDER_REVIEW:             `${API}/order-review`,
  ORDER_CANCEL_STORE:       `${API}/order-manage/cancel-store`,
  CANCEL_REASONS:           `${API}/order-manage/cancel-reason-list`,
  CHECK_PRICE_UPDATE:       `${API}/checkout/check-price-update`,
  allOrdersByStatus: (status: number) =>
    `${API}/order-by-delivery-status?status=${status}`,
  ORDER_DETAILS: (orderId: string | number) =>
    `${API}/orders/${orderId}`,
  ORDER_INVOICE: (orderId: string | number) =>
    `${API}/orders/${orderId}/invoice?download=true`,

  // Cart
  CART:                     `${API}/cart`,
  CART_RECOMMENDATIONS:     `${API}/cart/recommendations`,
  CART_QUANTITY_UPDATE:     `${API}/cart/update-qty`,
  CART_SELECT_UNSELECT_ALL:    `${API}/cart/select-all`,
  CART_SELECT_UNSELECT_SELLER: `${API}/cart/select-seller-item`,
  CART_SELECT_UNSELECT_SINGLE: `${API}/cart/select-item`,
  CART_REMOVE_ALL:          `${API}/cart/remove-all`,
  CART_REMOVE_CART_ITEM:    `${API}/cart/remove`,
  CART_UPDATE_SHIPPING:     `${API}/cart/update-shipping-method`,

  // Checkout & Payment
  CHECKOUT:                 `${API}/checkout`,
  APPLY_COUPON:             `${API}/checkout/coupon-apply`,
  PAYMENT_GATEWAY:          `${API}/payment-gateway`,
  BANK_INFO:                `${API}/payment-gateway/bank/bank-info`,
  BANK_PAYMENT_DATA_STORE:  `${API}/payment-gateway/bank/payment-data-store`,
  TABBYURL:                 `${API}/tabby-checkout`,

  // Razorpay (served by dhatri_web_nextjs outside the /app namespace)
  RAZORPAY_CREATE_ORDER:    `${HOST}/api/v1/payments/razorpay/create-order`,
  RAZORPAY_VERIFY:          `${HOST}/api/v1/payments/razorpay/verify`,

  // Reviews
  WAITING_FOR_REVIEW:       `${API}/order-review/waiting-for-review-list`,
  MY_REVIEWS:               `${API}/order-review/list`,

  // Wishlist & Coupons
  MY_WISHLIST:              `${API}/wishlist`,
  MY_WISHLIST_DELETE:       `${API}/wishlist/delete`,
  MY_COUPONS:               `${API}/coupon`,
  MY_COUPON_DELETE:         `${API}/coupon/delete`,

  // Gift Cards
  ALL_GIFT_CARDS:           `${API}/gift-card/list`,
  GIFT_CARD:                `${API}/gift-card`,
  MY_PURCHASED_GIFT_CARDS:  `${API}/gift-card/my-purchased/list`,

  // Flash Deals
  FLASH_DEALS:              `${API}/marketing/flash-deal`,

  // New User Zone
  NEW_USER_ZONE:            `${API}/marketing/new-user-zone`,
  fetchNewUserProductData: (slug: string) =>
    `${API}/marketing/new-user-zone/${slug}/fetch-product-data`,
  fetchNewUserCategoryAllProducts: (slug: string) =>
    `${API}/marketing/new-user-zone/${slug}/fetch-all-category-data`,
  fetchNewUserCouponAllProducts: (slug: string) =>
    `${API}/marketing/new-user-zone/${slug}/fetch-all-coupon-category-data`,
  fetchNewUserCategoryProducts: (slug: string) =>
    `${API}/marketing/new-user-zone/${slug}/fetch-category-data`,
  fetchNewUserCouponProducts: (slug: string) =>
    `${API}/marketing/new-user-zone/${slug}/fetch-coupon-category-data`,

  // Refunds
  REFUND_REASONS_LIST:      `${API}/refund/reason-list`,
  REFUND_STORE:             `${API}/order-refund/store`,
  ORDER_REFUND_DETAILS: (id: string | number) =>
    `${API}/order-refund/${id}`,

  // Wallet
  REWARDS:                  `${API}/rewards`,
  WALLET:                   `${API}/wallet`,
  WALLET_HISTORY:           `${API}/wallet/history`,
  WALLET_TRANSACTIONS:      `${API}/wallet/transactions`,

  // Notifications
  USER_NOTIFICATIONS:       `${API}/user-notifications`,
  NOTIFICATION_SETTINGS:    `${API}/user-notifications-setting`,
  NOTIFICATION_SETTINGS_UPDATE: `${API}/user-notifications-setting/update`,
  DEVICE_TOKEN_REGISTER:    isNextJsBackend ? `${API}/notifications/device-token` : `${API}/customer/device-token`,
  NOTIFICATIONS_LIST:       isNextJsBackend ? `${API}/notifications` : `${API}/user-notifications`,
  NOTIFICATIONS_READ_ALL:   isNextJsBackend ? `${API}/notifications/read-all` : `${API}/user-notifications/read-all`,
  notificationRead: (id: string | number) =>
    isNextJsBackend ? `${API}/notifications/${id}/read` : `${API}/user-notifications/${id}/read`,

  // Settings & Misc
  GENERAL_SETTINGS:         `${API}/general-settings`,
  CURRENCY_LIST:            `${API}/currency-list`,
  SHIPPING_LIST:            `${API}/shipping-lists`,
  LIVE_SEARCH:              `${API}/live-search`,
  SELLER_PROFILE:           `${API}/seller-profile`,

  // Tickets
  TICKET_LIST:              `${API}/ticket-list-get-data`,
  TICKET_CATEGORIES:        `${API}/ticket/categories`,
  TICKET_PRIORITIES:        `${API}/ticket/priorities`,
  TICKET_STORE:             `${API}/ticket-store`,
  TICKET_SHOW:              `${API}/ticket-show`,
  TICKET_REPLY:             `${API}/ticket-show/reply`,

  // In-App Purchase
  IN_APP_ADD_TO_CART:       `${API}/in-app-cart-store`,
  CREATE_IN_APP_ORDER:      `${API}/order-store/in-app-purchase`,
  DELETE_IN_APP_CART:       `${API}/in-app-cart-delete`,

  // Merchant
  MERCHANT_LIST:            `${API}/customer/merchants`,

  // Asset helper
  assetUrl: (path?: string) => {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    const clean = path.startsWith('/') ? path.slice(1) : path;
    // In Next.js, files under public/ (like uploads/...) are served directly from root
    if (isNextJsBackend || clean.startsWith('uploads/')) {
      return `${HOST}/${clean}`;
    }
    return `${HOST}/public/${clean}`;
  },
};
