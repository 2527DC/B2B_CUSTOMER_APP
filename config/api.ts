import axios, { AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { URLs } from './urls';

// ─── Axios client instance ───────────────────────────────────────────────────
const apiClient = axios.create({
  baseURL: URLs.API_URL,
  timeout: 30_000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

let _authToken: string | null = null;

export function setAuthToken(token: string | null) {
  _authToken = token;
  if (token) {
    apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete apiClient.defaults.headers.common['Authorization'];
  }
}

// ─── Request interceptor ─────────────────────────────────────────────────────
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      if (!_authToken) {
        const storedToken =
          (await AsyncStorage.getItem('@auth_token')) ||
          (await AsyncStorage.getItem('authToken'));
        if (storedToken) {
          _authToken = storedToken;
        } else {
          const userJson =
            (await AsyncStorage.getItem('@auth_user')) ||
            (await AsyncStorage.getItem('userData'));
          if (userJson) {
            const parsed = JSON.parse(userJson);
            if (parsed?.token) {
              _authToken = parsed.token;
            }
          }
        }
      }

      if (_authToken) {
        config.headers.Authorization = `Bearer ${_authToken}`;
      }

      // If sending React Native FormData, delete Content-Type so native OkHttp/XHR sets
      // 'multipart/form-data; boundary=...' automatically with proper boundaries.
      if (config.data instanceof FormData) {
        delete config.headers['Content-Type'];
      }

      const fullUrl = config.url?.startsWith('http')
        ? config.url
        : `${config.baseURL ?? ''}${config.url ?? ''}`;

      console.log('🚀 [API Request]:', {
        method: config.method?.toUpperCase(),
        url: fullUrl,
        hasAuth: !!_authToken,
      });

      return config;
    } catch (error) {
      console.error('❌ Request Interceptor Error:', error);
      return config;
    }
  },
  (error: AxiosError) => Promise.reject(error),
);

// ─── Refresh-token rotation (persistent sessions) ───────────────────────────
// Access tokens expire (7d); the rotating refresh token (90d sliding) keeps
// the user signed in. Only explicit logout (or a dead refresh token) ends
// the session. Single-flight: concurrent 401s share one refresh call.
let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const stored =
        (await AsyncStorage.getItem('@refresh_token')) ||
        (await AsyncStorage.getItem('refreshToken'));
      if (!stored) return false;
      const base = apiClient.defaults.baseURL || '';
      const refreshUrl = `${base.replace(/\/app$/, '')}/auth/refresh`;
      const resp = await axios.post(refreshUrl, { refreshToken: stored }, { timeout: 15000 });
      const token = resp.data?.token;
      const newRefresh = resp.data?.refreshToken;
      if (!token) return false;
      _authToken = token;
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      await AsyncStorage.setItem('@auth_token', token);
      await AsyncStorage.setItem('authToken', token);
      if (newRefresh) {
        await AsyncStorage.setItem('@refresh_token', newRefresh);
        await AsyncStorage.setItem('refreshToken', newRefresh);
      }
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

// ─── Response interceptor ────────────────────────────────────────────────────
let lastNetworkWarningAt = 0;

apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    console.log('✅ [API Response Success]:', {
      url: response.config.url,
      status: response.status,
    });
    return response;
  },
  async (error: AxiosError) => {
    const status = error.response?.status;
    const retryConfig = error.config as
      | (InternalAxiosRequestConfig & { _networkRetryCount?: number; _retried?: boolean })
      | undefined;

    // 401 with a live refresh token: rotate once and retry the original
    // request transparently instead of forcing re-login.
    if (
      status === 401 &&
      retryConfig &&
      !retryConfig._retried &&
      !(retryConfig.url || '').includes('/auth/refresh') &&
      !(retryConfig.url || '').includes('/auth/login')
    ) {
      retryConfig._retried = true;
      const refreshed = await tryRefreshSession();
      if (refreshed && _authToken) {
        retryConfig.headers = retryConfig.headers || {};
        retryConfig.headers.Authorization = `Bearer ${_authToken}`;
        return apiClient(retryConfig);
      }
    }

    // One automatic retry for idempotent GETs on a transient network failure
    // (e.g. emulator/server hiccup) — never more than once, never for mutations.
    if (
      !status &&
      retryConfig &&
      retryConfig.method?.toLowerCase() === 'get' &&
      (retryConfig._networkRetryCount ?? 0) < 1
    ) {
      retryConfig._networkRetryCount = (retryConfig._networkRetryCount ?? 0) + 1;
      return new Promise((resolve) => {
        setTimeout(() => resolve(apiClient(retryConfig)), 1000);
      });
    }

    if (error.message === 'Network Error' || !status) {
      // Warn at most once per 30s so a dead host cannot spam the console.
      const now = Date.now();
      if (now - lastNetworkWarningAt > 30_000) {
        lastNetworkWarningAt = now;
        console.warn('⚠️ [Network Connectivity Notice]:', {
          url: error.config?.url,
          baseURL: apiClient.defaults.baseURL,
          message:
            'Device lost internet connection or server unreachable. ' +
            'Check EXPO_PUBLIC_HOST_URL in .env (restart Metro with `npx expo start -c` after changing it).',
        });
      }
    } else if (status === 401) {
      console.warn('⚠️ [Auth Session Expired/Invalid]:', {
        url: error.config?.url,
        status,
        data: error.response?.data,
      });
    } else {
      console.error('❌ [API Response Error]:', {
        url: error.config?.url,
        status,
        message: error.message,
        data: error.response?.data,
      });
    }
    return Promise.reject(error);
  },
);

export default apiClient;
