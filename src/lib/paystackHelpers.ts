import { Order, TechProduct } from '../types';

export interface PaystackSecretsStatus {
  secretKey: string;
  publicKey: string;
  hasSecretKey: boolean;
  hasPublicKey: boolean;
  configured: boolean;
  missingSecrets: string[];
}

export function getPaystackSecrets(envSource?: Record<string, any> | null): PaystackSecretsStatus {
  const source = envSource || (typeof process !== 'undefined' ? process.env : {});
  const secretKey = String(source?.PAYSTACK_SECRET_KEY || '').trim();
  const publicKey = String(source?.PAYSTACK_PUBLIC_KEY || source?.VITE_PAYSTACK_PUBLIC_KEY || '').trim();
  const hasSecretKey = secretKey.length > 0;
  const hasPublicKey = publicKey.length > 0;
  const missingSecrets: string[] = [];
  if (!hasSecretKey) missingSecrets.push('PAYSTACK_SECRET_KEY');
  if (!hasPublicKey) missingSecrets.push('PAYSTACK_PUBLIC_KEY');

  return {
    secretKey,
    publicKey,
    hasSecretKey,
    hasPublicKey,
    configured: hasSecretKey && hasPublicKey,
    missingSecrets,
  };
}

export function isValidEmailAddress(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  return clean.length >= 5 && clean.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function parseNairaPrice(product?: Partial<TechProduct> | null): number {
  if (!product || typeof product !== 'object') return 0;
  if (typeof product.numericPrice === 'number' && Number.isFinite(product.numericPrice) && product.numericPrice > 0) {
    return Math.round(product.numericPrice);
  }
  if (typeof product.numericPrice === 'string') {
    const num = Number(String(product.numericPrice).replace(/[^0-9.]/g, ''));
    if (Number.isFinite(num) && num > 0) return Math.round(num);
  }
  if (typeof product.price === 'string') {
    const cleaned = product.price.replace(/[^0-9.]/g, '');
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
  }
  return 0;
}

export function resolveAuthoritativeProduct(
  productIdOrSlug: string,
  storedProducts: any[] = [],
  fallbackProducts: TechProduct[] = []
): TechProduct | null {
  const target = String(productIdOrSlug || '').trim();
  if (!target) return null;
  const lower = target.toLowerCase();

  const findInList = (list: any[]): TechProduct | null => {
    if (!Array.isArray(list)) return null;
    const found = list.find((p) => {
      if (!p || typeof p !== 'object') return false;
      const id = String(p.id || '').trim();
      const slug = String(p.slug || '').trim().toLowerCase();
      return id === target || id.toLowerCase() === lower || (slug && slug === lower);
    });
    return found ? (found as TechProduct) : null;
  };

  return findInList(storedProducts) || findInList(fallbackProducts) || null;
}

export function generatePaystackReference(prefix: string = 'TGT_APP'): string {
  const cleanPrefix = String(prefix || 'TGT_APP').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16) || 'TGT_APP';
  const randBytes = new Uint8Array(6);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(randBytes);
  } else {
    for (let i = 0; i < randBytes.length; i++) {
      randBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randBytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${cleanPrefix}_${Date.now()}_${hex}`;
}

export function generateOrderId(): string {
  const randBytes = new Uint8Array(5);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(randBytes);
  } else {
    for (let i = 0; i < randBytes.length; i++) {
      randBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randBytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `order_${Date.now().toString(36).toUpperCase()}_${hex}`;
}

export function resolveSafePaystackCallbackUrl(
  requestedCallbackUrl: unknown,
  requestOrigin: string,
  reference?: string
): string {
  const safeOrigin = String(requestOrigin || '').replace(/\/+$/, '') || 'https://www.tonygists.name.ng';
  const defaultUrl = reference
    ? `${safeOrigin}/payment-complete?reference=${encodeURIComponent(reference)}`
    : `${safeOrigin}/payment-complete`;

  if (typeof requestedCallbackUrl !== 'string' || !requestedCallbackUrl.trim()) {
    return defaultUrl;
  }

  try {
    const parsed = new URL(requestedCallbackUrl.trim(), safeOrigin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return defaultUrl;
    }
    const base = new URL(safeOrigin);
    if (parsed.origin !== base.origin) {
      return defaultUrl;
    }
    return parsed.toString();
  } catch {
    return defaultUrl;
  }
}

export function buildPendingPaystackOrder(params: {
  orderId: string;
  reference: string;
  userId: string;
  userEmail: string;
  product: TechProduct;
  amountNaira: number;
  amountKobo: number;
}): Order {
  const nowIso = new Date().toISOString();
  return {
    id: params.orderId,
    userId: params.userId,
    userEmail: params.userEmail.trim().toLowerCase(),
    productId: params.product.id,
    productTitle: params.product.title,
    price: params.product.price || `₦${params.amountNaira.toLocaleString()}`,
    numericPrice: params.amountNaira,
    expectedAmountKobo: params.amountKobo,
    currency: 'NGN',
    paymentReference: params.reference,
    gateway: 'paystack',
    paystackStatus: 'initialized',
    paymentStatus: 'pending',
    purchasedAt: nowIso,
    updatedAt: nowIso,
    downloadUrl: params.product.downloadUrl || '',
  };
}

export interface PaystackVerificationApplyResult {
  ok: boolean;
  verified: boolean;
  order: Order;
  reason?: string;
}

export function applyVerifiedPaystackPayment(
  existingOrder: Order,
  paystackTxData: any,
  authoritativeProduct?: TechProduct | null
): PaystackVerificationApplyResult {
  const nowIso = new Date().toISOString();
  const txStatus = String(paystackTxData?.status || '').trim().toLowerCase();
  const txCurrency = String(paystackTxData?.currency || 'NGN').trim().toUpperCase();
  const txAmountKobo = Number(paystackTxData?.amount || 0);
  const expectedKobo = Number(
    existingOrder.expectedAmountKobo ||
      (existingOrder.numericPrice ? Math.round(existingOrder.numericPrice * 100) : 0) ||
      (authoritativeProduct ? parseNairaPrice(authoritativeProduct) * 100 : 0)
  );

  if (existingOrder.paymentStatus === 'completed') {
    const resolvedUrl = authoritativeProduct?.downloadUrl || existingOrder.downloadUrl || '';
    return {
      ok: true,
      verified: true,
      order: {
        ...existingOrder,
        downloadUrl: resolvedUrl,
        paystackStatus: txStatus || existingOrder.paystackStatus || 'success',
        paystackTransactionId: existingOrder.paystackTransactionId || (paystackTxData?.id ? String(paystackTxData.id) : undefined),
        paystackChannel: existingOrder.paystackChannel || (paystackTxData?.channel ? String(paystackTxData.channel) : undefined),
      },
    };
  }

  if (txStatus === 'success') {
    if (txCurrency && txCurrency !== 'NGN') {
      const failedOrder: Order = {
        ...existingOrder,
        paymentStatus: 'failed',
        paystackStatus: `currency_mismatch:${txCurrency}`,
        updatedAt: nowIso,
      };
      return {
        ok: false,
        verified: false,
        order: failedOrder,
        reason: `Unexpected payment currency (${txCurrency}). Expected NGN.`,
      };
    }

    if (expectedKobo > 0 && (!Number.isFinite(txAmountKobo) || txAmountKobo < expectedKobo)) {
      const failedOrder: Order = {
        ...existingOrder,
        paymentStatus: 'failed',
        paystackStatus: `amount_mismatch:${txAmountKobo}<${expectedKobo}`,
        updatedAt: nowIso,
      };
      return {
        ok: false,
        verified: false,
        order: failedOrder,
        reason: 'Verified Paystack payment amount is less than the product price.',
      };
    }

    const completedOrder: Order = {
      ...existingOrder,
      paymentStatus: 'completed',
      paystackStatus: 'success',
      paystackTransactionId: paystackTxData?.id ? String(paystackTxData.id) : existingOrder.paystackTransactionId,
      paystackChannel: paystackTxData?.channel ? String(paystackTxData.channel) : existingOrder.paystackChannel,
      paidAt: paystackTxData?.paid_at || nowIso,
      updatedAt: nowIso,
      downloadUrl: authoritativeProduct?.downloadUrl || existingOrder.downloadUrl || '',
    };

    return {
      ok: true,
      verified: true,
      order: completedOrder,
    };
  }

  if (txStatus === 'failed' || txStatus === 'reversed') {
    const failedOrder: Order = {
      ...existingOrder,
      paymentStatus: 'failed',
      paystackStatus: txStatus,
      updatedAt: nowIso,
    };
    return {
      ok: false,
      verified: false,
      order: failedOrder,
      reason: paystackTxData?.gateway_response || `Paystack reported transaction status: ${txStatus}`,
    };
  }

  // Abandoned / ongoing / pending
  const pendingOrder: Order = {
    ...existingOrder,
    paymentStatus: 'pending',
    paystackStatus: txStatus || existingOrder.paystackStatus || 'pending',
    updatedAt: nowIso,
  };
  return {
    ok: false,
    verified: false,
    order: pendingOrder,
    reason: paystackTxData?.gateway_response || `Transaction is currently ${txStatus || 'pending'}.`,
  };
}

export function sanitizeOrderForClient(order: Order): Order {
  if (!order) return order;
  if (order.paymentStatus === 'completed') {
    return order;
  }
  const { downloadUrl: _omitted, ...safeRest } = order;
  return {
    ...safeRest,
    downloadUrl: '',
  };
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const normA = String(a || '').trim().toLowerCase();
  const normB = String(b || '').trim().toLowerCase();
  if (!normA || normB.length !== normA.length) return false;
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPaystackWebhookSignatureWeb(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secretKey: string
): Promise<boolean> {
  const cleanSecret = String(secretKey || '').trim();
  const cleanSig = String(signatureHeader || '').trim();
  if (!cleanSecret || !cleanSig || typeof rawBody !== 'string') return false;

  try {
    const enc = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(cleanSecret),
      { name: 'HMAC', hash: 'SHA-512' },
      false,
      ['sign']
    );
    const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(rawBody));
    const expectedHex = Array.from(new Uint8Array(sigBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return timingSafeEqualHex(expectedHex, cleanSig);
  } catch {
    return false;
  }
}
