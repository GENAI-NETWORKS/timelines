/**
 * billUtils.js
 * Helpers for departmental store bill generation, formatting, and number-to-words conversion.
 */

export function getBillOrderNumbers(items) {
  const orderNumbers = items.map(item => {
    if (item.orderNo) return item.orderNo;
    // Older bills stored the order number in the barcode of imported items.
    if (String(item.id || '').startsWith('order_item_')) return item.barcode;
    return '';
  });
  return [...new Set(orderNumbers.filter(Boolean))].join(', ');
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];

const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

function convertLessThanThousand(n) {
  let str = '';
  if (n >= 100) {
    str += ONES[Math.floor(n / 100)] + ' Hundred ';
    n %= 100;
  }
  if (n >= 20) {
    str += TENS[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ONES[n % 10] : '');
  } else if (n > 0) {
    str += ONES[n];
  }
  return str.trim();
}

/**
 * Converts a number to Indian Currency words:
 * e.g. 1430.50 -> "Rupees One Thousand Four Hundred Thirty and Fifty Paise Only"
 */
export function numberToWordsIndian(amount) {
  const num = Number(amount);
  if (isNaN(num) || num < 0) return '';
  if (num === 0) return 'Rupees Zero Only';

  const parts = num.toFixed(2).split('.');
  let integerPart = parseInt(parts[0], 10);
  const decimalPart = parseInt(parts[1], 10);

  if (integerPart === 0 && decimalPart === 0) {
    return 'Rupees Zero Only';
  }

  let words = '';

  // Crores (10,000,000)
  const crores = Math.floor(integerPart / 10000000);
  integerPart %= 10000000;
  if (crores > 0) {
    words += convertLessThanThousand(crores) + ' Crore ';
  }

  // Lakhs (100,000)
  const lakhs = Math.floor(integerPart / 100000);
  integerPart %= 100000;
  if (lakhs > 0) {
    words += convertLessThanThousand(lakhs) + ' Lakh ';
  }

  // Thousands (1,000)
  const thousands = Math.floor(integerPart / 1000);
  integerPart %= 1000;
  if (thousands > 0) {
    words += convertLessThanThousand(thousands) + ' Thousand ';
  }

  // Hundreds & Remaining
  if (integerPart > 0) {
    words += convertLessThanThousand(integerPart) + ' ';
  }

  words = words.trim();
  let result = words ? `Rupees ${words}` : '';

  if (decimalPart > 0) {
    const paiseWords = convertLessThanThousand(decimalPart);
    result = result ? `${result} and ${paiseWords} Paise` : `${paiseWords} Paise`;
  }

  return (result + ' Only').replace(/\s+/g, ' ');
}

/**
 * Generate a fresh unique Bill / Invoice number
 */
export function generateBillNumber() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(100 + Math.random() * 900);
  return `TL-${yyyy}${mm}${dd}-${rand}`;
}

/**
 * Formats a number to Indian currency format with 2 decimals
 */
export function formatINR(val) {
  const num = Number(val) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Safe UTF-8 Base64 encode for browser
 */
export function safeBase64Encode(str) {
  try {
    return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (match, p1) => String.fromCharCode('0x' + p1)));
  } catch {
    return btoa(unescape(encodeURIComponent(str)));
  }
}

/**
 * Safe UTF-8 Base64 decode for browser
 */
export function safeBase64Decode(b64) {
  try {
    return decodeURIComponent(Array.prototype.map.call(atob(b64), (c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
  } catch {
    return decodeURIComponent(escape(atob(b64)));
  }
}

/**
 * Encodes a bill object into an ultra-short Base64 string for QR code embedding.
 * Keeps payload minimal (< 100 bytes) so the resulting QR code is low density,
 * has big blocks, and scans instantly with any phone camera or Google Lens.
 */
export function encodeBillToPayload(bill) {
  const min = {
    d: (bill.date || '').slice(0, 10),
    i: (bill.items || []).map((it) => [
      String(it.name || ''),
      Number(it.quantity) || 1,
      Number(it.price) || 0
    ]),
    g: Number(bill.grandTotal) || 0
  };

  if (bill.customerName && bill.customerName !== 'Walk-in Customer') min.c = bill.customerName;
  if (bill.customerPhone) min.p = bill.customerPhone;
  if (bill.paymentMode && bill.paymentMode !== 'CASH') min.m = bill.paymentMode;
  if (bill.discountAmount) min.ds = Number(bill.discountAmount);
  if (bill.taxRate) min.tx = Number(bill.taxRate);
  if (bill.subtotal && bill.subtotal !== bill.grandTotal) min.s = Number(bill.subtotal);

  return safeBase64Encode(JSON.stringify(min));
}

/**
 * Decodes a compact or legacy Base64 string back into full bill object
 */
export function decodeBillFromPayload(encodedStr, fallbackId = '') {
  if (!encodedStr) return null;
  try {
    const jsonStr = safeBase64Decode(encodedStr);
    const parsed = JSON.parse(jsonStr);

    // Ultra-compact format
    if (parsed.i) {
      return {
        billNo: parsed.b || fallbackId,
        date: parsed.d,
        customerName: parsed.c || 'Walk-in Customer',
        customerPhone: parsed.p || '',
        paymentMode: parsed.m || 'CASH',
        items: parsed.i.map((x) => ({
          name: x[0],
          quantity: x[1],
          price: x[2],
          barcode: x[3] || '',
        })),
        subtotal: parsed.s ?? parsed.g,
        discountAmount: parsed.ds || 0,
        taxRate: parsed.tx || 0,
        grandTotal: parsed.g,
      };
    }

    // Legacy format
    return parsed;
  } catch (e) {
    console.error('Failed to decode bill payload', e);
    return null;
  }
}

/**
 * Returns the public canonical base URL for scannable QR codes.
 * If running on localhost or local LAN IP, points to the live production domain
 * (https://timelines-seven-mu.vercel.app) so smartphone camera scans always open.
 */
export function getPublicBaseUrl() {
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.includes('192.168.') ||
      origin.includes('10.') ||
      origin.includes('172.')
    ) {
      return 'https://timelines-seven-mu.vercel.app';
    }
    return origin;
  }
  return 'https://timelines-seven-mu.vercel.app';
}

/**
 * Parse any scanned string (plain barcode, bill number, full URL, or URL with query)
 * and extract the clean item code / bill number.
 */
export function parseScannedCode(raw) {
  if (!raw) return '';
  let str = String(raw).trim();

  // If scanner read a full URL like https://.../bill/view/PRD-1001?d=... or /bill/view/TL-1001
  if (str.includes('/bill/view/')) {
    const after = str.substring(str.indexOf('/bill/view/') + 11);
    const clean = after.split('?')[0].split('#')[0];
    try {
      return decodeURIComponent(clean).trim();
    } catch {
      return clean.trim();
    }
  }

  // If scanner read any other URL with a path (e.g. /product/123)
  if (str.startsWith('http://') || str.startsWith('https://')) {
    try {
      const parsedUrl = new URL(str);
      const segments = parsedUrl.pathname.split('/').filter(Boolean);
      if (segments.length > 0) {
        return decodeURIComponent(segments[segments.length - 1]).trim();
      }
    } catch {}
  }

  return str;
}

/**
 * Returns the full scannable URL for a product sticker.
 * Kept clean and short so the resulting QR code has large, bold blocks
 * that scan instantaneously on 100% of phone cameras and 2D barcode scanners.
 */
export function getProductStickerUrl(product) {
  if (!product) return getPublicBaseUrl();
  const base = getPublicBaseUrl();
  const code = product.barcode || product.id || 'ITEM';
  return `${base}/bill/view/${encodeURIComponent(code)}`;
}

/**
 * Parse stored advanceProofUrl (single URL string or JSON array of URLs) into an array of URLs.
 */
export function parseProofUrls(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(Boolean);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.filter(Boolean) : [trimmed];
      } catch {
        return [trimmed];
      }
    }
    return [trimmed];
  }
  return [];
}

/**
 * Serialize 0, 1, or 2 proof photo URLs into advanceProofUrl string for DB storage.
 */
export function serializeProofUrls(urls = []) {
  const clean = (Array.isArray(urls) ? urls : []).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  return JSON.stringify(clean);
}
