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

// ─── Response interceptor ────────────────────────────────────────────────────
apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    console.log('✅ [API Response Success]:', {
      url: response.config.url,
      status: response.status,
    });
    return response;
  },
  (error: AxiosError) => {
    const status = error.response?.status;
    if (error.message === 'Network Error' || !status) {
      console.warn('⚠️ [Network Connectivity Notice]:', {
        url: error.config?.url,
        message: 'Device lost internet connection or server unreachable',
      });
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
