import { AdminAuthorizationResult } from './firebaseTokenVerifier';
import { DEFAULT_TECH_PRODUCTS } from './defaultProducts';
import {
  getPaystackSecrets,
  isValidEmailAddress,
  parseNairaPrice,
  resolveAuthoritativeProduct,
  generatePaystackReference,
  generateOrderId,
  resolveSafePaystackCallbackUrl,
  buildPendingPaystackOrder,
  applyVerifiedPaystackPayment,
  sanitizeOrderForClient,
  verifyPaystackWebhookSignatureWeb,
} from './paystackHelpers';

export interface PaystackWebRouterDeps {
  request: Request;
  path: string;
  method: string;
  env: Record<string, any>;
  corsHeaders: Record<string, string>;
  getAuth: () => Promise<AdminAuthorizationResult>;
  ensureTables: () => Promise<void>;
  getCollectionDocs: (collection: string) => Promise<any[]>;
  saveDocument: (collection: string, id: string, doc: any) => Promise<void>;
}

export async function handlePaystackWebRoutes(deps: PaystackWebRouterDeps): Promise<Response | null> {
  const {
    request,
    path,
    method,
    env,
    corsHeaders,
    getAuth,
    ensureTables,
    getCollectionDocs,
    saveDocument,
  } = deps;

  if (!path.startsWith('/api/paystack/')) {
    return null;
  }

  const jsonHeaders = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...corsHeaders,
  };

  if (path === '/api/paystack/config' && method === 'GET') {
    const secrets = getPaystackSecrets(env);
    return new Response(
      JSON.stringify({
        configured: secrets.configured,
        hasSecretKey: secrets.hasSecretKey,
        hasPublicKey: secrets.hasPublicKey,
        publicKey: secrets.publicKey,
        missingSecrets: secrets.missingSecrets,
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/paystack/orders' && method === 'GET') {
    try {
      const authResult = await getAuth();
      if (!authResult.uid) {
        return new Response(
          JSON.stringify({ status: false, message: 'Sign in with your Google account to view your purchased applications.' }),
          { status: 401, headers: jsonHeaders }
        );
      }
      await ensureTables();
      const allOrders = await getCollectionDocs('orders');
      const userOrders = allOrders
        .filter(
          (o: any) =>
            o &&
            (o.userId === authResult.uid ||
              (authResult.actor && String(o.userEmail || '').toLowerCase() === authResult.actor.toLowerCase()))
        )
        .map((o: any) => sanitizeOrderForClient(o))
        .sort((a: any, b: any) => String(b.purchasedAt || '').localeCompare(String(a.purchasedAt || '')));
      return new Response(JSON.stringify({ status: true, orders: userOrders }), { status: 200, headers: jsonHeaders });
    } catch (err: any) {
      return new Response(
        JSON.stringify({ status: false, message: err?.message || 'Failed to load purchases.' }),
        { status: 500, headers: jsonHeaders }
      );
    }
  }

  if (path === '/api/paystack/initialize' && method === 'POST') {
    try {
      const body: any = await request.json().catch(() => ({}));
      const { productId, email, amount, reference, callbackUrl, metadata } = body || {};
      const secrets = getPaystackSecrets(env);
      const urlObj = new URL(request.url);
      const requestOrigin = urlObj.origin;

      if (productId) {
        const authResult = await getAuth();
        if (!authResult.uid) {
          return new Response(
            JSON.stringify({
              status: false,
              code: 'AUTH_REQUIRED',
              message: 'Please sign in with your Google account before purchasing an application.',
            }),
            { status: 401, headers: jsonHeaders }
          );
        }

        await ensureTables();
        const storedProducts = await getCollectionDocs('products');
        const product = resolveAuthoritativeProduct(String(productId), storedProducts, DEFAULT_TECH_PRODUCTS);
        if (!product) {
          return new Response(JSON.stringify({ status: false, message: 'Selected application was not found.' }), {
            status: 404,
            headers: jsonHeaders,
          });
        }

        const amountNaira = parseNairaPrice(product);
        if (!amountNaira || amountNaira <= 0) {
          return new Response(
            JSON.stringify({ status: false, message: 'Application price is invalid for online checkout.' }),
            { status: 400, headers: jsonHeaders }
          );
        }

        const buyerEmail = String(authResult.actor || email || '').trim().toLowerCase();
        if (!isValidEmailAddress(buyerEmail)) {
          return new Response(
            JSON.stringify({ status: false, message: 'A valid customer email address is required for Paystack checkout.' }),
            { status: 400, headers: jsonHeaders }
          );
        }

        if (!secrets.hasSecretKey) {
          return new Response(
            JSON.stringify({
              status: false,
              isConfigMissing: true,
              missingSecrets: secrets.missingSecrets,
              message: `Paystack secrets are not configured yet (${secrets.missingSecrets.join(', ')}). Add them in Google AI Studio Secrets to activate live payments.`,
            }),
            { status: 200, headers: jsonHeaders }
          );
        }

        const amountInKobo = Math.round(amountNaira * 100);
        const orderId = generateOrderId();
        const finalReference = generatePaystackReference('TGT_APP');
        const safeCallbackUrl = resolveSafePaystackCallbackUrl(callbackUrl, requestOrigin, finalReference);

        const paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secrets.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: buyerEmail,
            amount: amountInKobo,
            currency: 'NGN',
            reference: finalReference,
            callback_url: safeCallbackUrl,
            metadata: {
              purchaseType: 'application_directory',
              orderId,
              productId: product.id,
              productTitle: product.title,
              userId: authResult.uid,
              userEmail: buyerEmail,
              custom_fields: [
                { display_name: 'Application', variable_name: 'application_title', value: product.title },
                { display_name: 'Order ID', variable_name: 'order_id', value: orderId },
              ],
            },
          }),
        });

        const data: any = await paystackResponse.json().catch(() => ({}));
        if (!paystackResponse.ok || !data?.status || !data?.data?.authorization_url) {
          return new Response(
            JSON.stringify({
              status: false,
              message: data?.message || 'Paystack rejected the transaction initialization request.',
            }),
            { status: paystackResponse.ok ? 400 : paystackResponse.status, headers: jsonHeaders }
          );
        }

        const pendingOrder = buildPendingPaystackOrder({
          orderId,
          reference: data.data.reference || finalReference,
          userId: authResult.uid,
          userEmail: buyerEmail,
          product,
          amountNaira,
          amountKobo: amountInKobo,
        });

        await saveDocument('orders', pendingOrder.id, pendingOrder);

        return new Response(
          JSON.stringify({
            status: true,
            data: data.data,
            orderId: pendingOrder.id,
            reference: pendingOrder.paymentReference,
            amountNaira,
            publicKey: secrets.publicKey,
            missingPublicKey: !secrets.hasPublicKey,
            product: {
              id: product.id,
              title: product.title,
              price: product.price,
            },
          }),
          { status: 200, headers: jsonHeaders }
        );
      }

      // Generic / Advert Booking Paystack initialization
      const cleanEmail = String(email || '').trim().toLowerCase();
      const numericAmount = Number(amount);
      if (!isValidEmailAddress(cleanEmail) || !Number.isFinite(numericAmount) || numericAmount <= 0) {
        return new Response(
          JSON.stringify({ status: false, message: 'Valid email and positive amount are required fields.' }),
          { status: 400, headers: jsonHeaders }
        );
      }

      if (!secrets.hasSecretKey) {
        return new Response(
          JSON.stringify({
            status: false,
            isConfigMissing: true,
            missingSecrets: secrets.missingSecrets,
            message:
              'PAYSTACK_SECRET_KEY is not defined in AI Studio environment secrets yet. Please add PAYSTACK_SECRET_KEY in AI Studio secrets to activate live Paystack payments.',
          }),
          { status: 200, headers: jsonHeaders }
        );
      }

      const amountInKobo = Math.round(numericAmount * 100);
      const finalReference =
        typeof reference === 'string' && reference.trim() ? reference.trim() : generatePaystackReference('TGT_ADV');
      const safeCallbackUrl = resolveSafePaystackCallbackUrl(callbackUrl, requestOrigin, finalReference);

      const paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secrets.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: cleanEmail,
          amount: amountInKobo,
          currency: 'NGN',
          reference: finalReference,
          callback_url: safeCallbackUrl,
          metadata: metadata && typeof metadata === 'object' ? metadata : {},
        }),
      });

      const data = await paystackResponse.json();
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    } catch (err: any) {
      return new Response(
        JSON.stringify({ status: false, message: 'Failed to communicate with Paystack API: ' + (err?.message || String(err)) }),
        { status: 500, headers: jsonHeaders }
      );
    }
  }

  if (
    (path.startsWith('/api/paystack/verify/') && method === 'GET') ||
    (path === '/api/paystack/verify' && (method === 'POST' || method === 'GET'))
  ) {
    try {
      const urlObj = new URL(request.url);
      let rawRef = '';
      if (path.startsWith('/api/paystack/verify/')) {
        rawRef = decodeURIComponent(path.replace('/api/paystack/verify/', '').split('/')[0] || '');
      } else if (method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        rawRef = body?.reference || '';
      } else {
        rawRef = urlObj.searchParams.get('reference') || '';
      }

      const reference = String(rawRef || '').trim();
      if (!reference || reference.length > 160) {
        return new Response(
          JSON.stringify({ status: false, verified: false, message: 'A valid Paystack transaction reference is required.' }),
          { status: 400, headers: jsonHeaders }
        );
      }

      const secrets = getPaystackSecrets(env);
      if (!secrets.hasSecretKey) {
        return new Response(
          JSON.stringify({ status: false, verified: false, isConfigMissing: true, message: 'PAYSTACK_SECRET_KEY is missing in environment secrets.' }),
          { status: 400, headers: jsonHeaders }
        );
      }

      const paystackResponse = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secrets.secretKey}`,
          'Content-Type': 'application/json',
        },
      });

      const data: any = await paystackResponse.json().catch(() => ({}));
      if (!paystackResponse.ok || !data?.status) {
        return new Response(
          JSON.stringify({
            status: false,
            verified: false,
            message: data?.message || 'Unable to verify Paystack transaction.',
            data: data?.data || null,
          }),
          { status: paystackResponse.ok ? 400 : paystackResponse.status, headers: jsonHeaders }
        );
      }

      await ensureTables();
      const txData = data.data || {};
      const metaOrderId = txData?.metadata?.orderId ? String(txData.metadata.orderId) : '';
      const allOrders = await getCollectionDocs('orders');
      const existingOrder = allOrders.find(
        (o: any) => o && (o.paymentReference === reference || (metaOrderId && o.id === metaOrderId))
      );

      if (!existingOrder) {
        return new Response(
          JSON.stringify({
            status: true,
            verified: String(txData.status || '').toLowerCase() === 'success',
            data: txData,
          }),
          { status: 200, headers: jsonHeaders }
        );
      }

      const storedProducts = await getCollectionDocs('products');
      const authProduct = resolveAuthoritativeProduct(existingOrder.productId, storedProducts, DEFAULT_TECH_PRODUCTS);
      const applyResult = applyVerifiedPaystackPayment(existingOrder, txData, authProduct);

      await saveDocument('orders', applyResult.order.id, applyResult.order);

      const authResult = await getAuth();
      const isOwnerOrAdmin = Boolean(authResult.isAdmin || (authResult.uid && applyResult.order.userId === authResult.uid));

      return new Response(
        JSON.stringify({
          status: applyResult.ok,
          verified: applyResult.verified,
          message:
            applyResult.reason ||
            (applyResult.verified ? 'Payment verified and application license activated.' : 'Transaction pending verification.'),
          orderId: applyResult.order.id,
          reference,
          paymentStatus: applyResult.order.paymentStatus,
          productTitle: applyResult.order.productTitle,
          price: applyResult.order.price,
          order: isOwnerOrAdmin ? sanitizeOrderForClient(applyResult.order) : undefined,
          data: {
            reference: txData.reference,
            status: txData.status,
            amount: txData.amount,
            currency: txData.currency,
            channel: txData.channel,
            paid_at: txData.paid_at,
          },
        }),
        { status: 200, headers: jsonHeaders }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({
          status: false,
          verified: false,
          message: 'Failed to verify transaction with Paystack: ' + (err?.message || String(err)),
        }),
        { status: 500, headers: jsonHeaders }
      );
    }
  }

  if (path === '/api/paystack/webhook' && method === 'POST') {
    try {
      const secrets = getPaystackSecrets(env);
      if (!secrets.hasSecretKey) {
        return new Response(JSON.stringify({ received: false, message: 'PAYSTACK_SECRET_KEY is not configured.' }), {
          status: 503,
          headers: jsonHeaders,
        });
      }

      const rawBody = await request.text();
      const sigHeader = request.headers.get('x-paystack-signature');
      const isValidSig = await verifyPaystackWebhookSignatureWeb(rawBody, sigHeader, secrets.secretKey);
      if (!isValidSig) {
        return new Response(JSON.stringify({ received: false, message: 'Invalid Paystack webhook signature.' }), {
          status: 401,
          headers: jsonHeaders,
        });
      }

      const event: any = JSON.parse(rawBody);
      if (event?.event === 'charge.success' && event?.data) {
        const txData = event.data;
        const reference = String(txData.reference || '').trim();
        const metaOrderId = txData?.metadata?.orderId ? String(txData.metadata.orderId) : '';
        if (reference || metaOrderId) {
          await ensureTables();
          const allOrders = await getCollectionDocs('orders');
          const existingOrder = allOrders.find(
            (o: any) => o && ((reference && o.paymentReference === reference) || (metaOrderId && o.id === metaOrderId))
          );
          if (existingOrder) {
            const storedProducts = await getCollectionDocs('products');
            const authProduct = resolveAuthoritativeProduct(existingOrder.productId, storedProducts, DEFAULT_TECH_PRODUCTS);
            const applyResult = applyVerifiedPaystackPayment(existingOrder, txData, authProduct);
            await saveDocument('orders', applyResult.order.id, applyResult.order);
          }
        }
      }

      return new Response(JSON.stringify({ received: true }), { status: 200, headers: jsonHeaders });
    } catch (err: any) {
      return new Response(JSON.stringify({ received: false, message: err?.message || 'Webhook error.' }), {
        status: 500,
        headers: jsonHeaders,
      });
    }
  }

  return new Response(JSON.stringify({ status: false, message: 'Paystack endpoint not found.' }), {
    status: 404,
    headers: jsonHeaders,
  });
}
