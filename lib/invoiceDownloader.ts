import { Platform, Linking, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import apiClient from '@/config/api';
import { URLs } from '@/config/urls';

/**
 * Downloads the official tax invoice PDF for an order.
 *
 * Previously this opened the invoice URL in an in-app browser tab
 * (Chrome Custom Tab / Safari). On Android that frequently fails:
 * Custom Tabs do not reliably render or download inline PDFs (and break
 * entirely on Chrome first-run), so the user never got the file.
 *
 * Now the PDF is fetched with the app's authenticated API client
 * (Bearer token via interceptor), saved to a real .pdf file, and handed
 * to the system share sheet (Save to Files / WhatsApp / Print / share).
 */

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeErrorBody(data: unknown): string | null {
  try {
    if (data instanceof ArrayBuffer) {
      const bytes = new Uint8Array(data);
      let text = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        text += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const parsed = JSON.parse(text);
      return parsed?.error || parsed?.message || null;
    }
    if (typeof data === 'string' && data.trim()) {
      const parsed = JSON.parse(data);
      return parsed?.error || parsed?.message || null;
    }
  } catch {
    // Not JSON — fall through to status-based message.
  }
  return null;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'order';
}

async function invoiceUrlWithToken(rawUrl: string): Promise<string> {
  const token =
    (await AsyncStorage.getItem('@auth_token')) ||
    (await AsyncStorage.getItem('authToken'));
  if (!token) return rawUrl;
  const separator = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${separator}token=${encodeURIComponent(token)}`;
}

export async function downloadOrderInvoice(
  orderId: string | number,
  orderNumber: string
): Promise<{ success: boolean; uri?: string; error?: string }> {
  const rawUrl = URLs.ORDER_INVOICE(orderId);

  // Web: open the authenticated invoice URL in a new tab (existing behaviour).
  if (Platform.OS === 'web') {
    const url = await invoiceUrlWithToken(rawUrl);
    if (typeof window !== 'undefined') {
      window.open(url, '_blank');
    }
    return { success: true, uri: url };
  }

  try {
    const response = await apiClient.get<ArrayBuffer>(rawUrl, {
      responseType: 'arraybuffer',
      headers: { Accept: 'application/pdf' },
    });

    const data = response.data;
    const contentType = String(response.headers?.['content-type'] || '');
    if (!data || data.byteLength === 0 || !contentType.includes('application/pdf')) {
      throw new Error(decodeErrorBody(data) || 'Invoice PDF could not be generated. Please try again.');
    }

    const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
    if (!baseDir) {
      throw new Error('Device storage is unavailable for saving the invoice.');
    }

    const disposition = String(response.headers?.['content-disposition'] || '');
    const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
    const rawFileName = (filenameMatch?.[1] || `invoice-${orderNumber || orderId}`).replace(/\.pdf$/i, '');
    const fileName = `${sanitizeFileName(rawFileName)}.pdf`;
    const fileUri = `${baseDir}${fileName}`;

    await FileSystem.writeAsStringAsync(fileUri, bytesToBase64(new Uint8Array(data)), {
      encoding: FileSystem.EncodingType.Base64,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Tax Invoice',
        UTI: 'com.adobe.pdf',
      });
    } else {
      // No share sheet available — fall back to opening via authenticated URL.
      await Linking.openURL(await invoiceUrlWithToken(rawUrl));
    }

    return { success: true, uri: fileUri };
  } catch (error: any) {
    console.error('Failed to download invoice:', error);
    const status = error?.response?.status as number | undefined;
    const serverMessage = decodeErrorBody(error?.response?.data);
    const message =
      serverMessage ||
      (status === 401
        ? 'Your session has expired. Please log in again and try downloading the invoice.'
        : status === 404
          ? 'Invoice is not available for this order yet. It is generated once the order is confirmed by the warehouse.'
          : 'Unable to download the tax invoice PDF right now. Please check your connection and try again.');
    Alert.alert('Invoice Download', message);
    return { success: false, error: error?.message || 'Download failed' };
  }
}
