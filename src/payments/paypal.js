// src/payments/paypal.js
const PAYPAL_BASE_BY_ENV = {
  sandbox: "https://api-m.sandbox.paypal.com",
  live: "https://api-m.paypal.com",
};

function paypalBase() {
  const env = (process.env.PAYPAL_ENV || "sandbox").toLowerCase();
  return PAYPAL_BASE_BY_ENV[env] || PAYPAL_BASE_BY_ENV.sandbox;
}

export async function generateAccessToken() {
  const { PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET } = process.env;
  if (!PAYPAL_CLIENT_ID || !PAYPAL_CLIENT_SECRET) throw new Error("MISSING_PAYPAL_CREDENTIALS");

  const auth = Buffer.from(`${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`).toString("base64");

  const response = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}` },
    body: "grant_type=client_credentials",
  });

  const data = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(data));
  return data.access_token;
}

export async function generateClientToken() {
  const accessToken = await generateAccessToken();

  const response = await fetch(`${paypalBase()}/v1/identity/generate-token`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Accept-Language": "en_US",
      "Content-Type": "application/json",
    },
  });

  const json = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(json));
  return json.client_token;
}

/**
 * Build a rich Orders v2 payload using server-side pricing.
 * - catalogItems: array of your products (courses) with priceCents/currency
 * - cart: [{ id, quantity }]
 * - options: metadata to embed in order (invoice/custom IDs, etc.)
 */
export async function createOrderServerPriced({ catalogItems, cart, options }) {
  if (!Array.isArray(cart) || cart.length === 0) throw new Error("INVALID_CART_EMPTY");

  // Map catalog by id
  const catalogById = new Map(catalogItems.map((x) => [x.id, x]));

  // Validate and build items
  const currency = (options?.currency || "AUD").toUpperCase();
  const items = cart.map((line) => {
    const id = String(line.id || "");
    const qty = Number(line.quantity || 0);

    if (!id || !Number.isInteger(qty) || qty <= 0) {
      throw new Error("INVALID_CART_LINE");
    }

    const product = catalogById.get(id);
    if (!product) throw new Error(`UNKNOWN_ITEM:${id}`);

    if ((product.currency || currency).toUpperCase() !== currency) {
      throw new Error("CURRENCY_MISMATCH");
    }

    const unit = (product.priceCents / 100).toFixed(2);

    return {
      name: product.title.slice(0, 127),
      description: (product.summary || "").slice(0, 127),
      sku: product.id.slice(0, 127),
      unit_amount: { currency_code: currency, value: unit },
      quantity: String(qty),
      category: "DIGITAL_GOODS",
    };
  });

  // Totals
  const itemTotal = items
    .reduce((acc, it) => acc + Number(it.unit_amount.value) * Number(it.quantity), 0)
    .toFixed(2);

  // Optional: if you later add discounts/tax, add breakdown fields.
  const amount = {
    currency_code: currency,
    value: itemTotal,
    breakdown: {
      item_total: { currency_code: currency, value: itemTotal },
    },
  };

  // Rich, structured metadata you can use to reconcile
  const purchaseUnit = {
    reference_id: options?.referenceId || "courses",
    description: (options?.orderDescription || "Course purchase").slice(0, 127),

    // NOTE: PayPal limits custom_id length. Keep it short and structured.
    custom_id: (options?.customId || "").slice(0, 127) || undefined,

    // invoice_id must be unique per merchant account if you use it.
    invoice_id: (options?.invoiceId || "").slice(0, 127) || undefined,

    amount,
    items,
    // Optional “soft” fields (not required) you can populate later:
    // payee: { email_address: "..." },
    // soft_descriptor: "NEWSEED*COURSES"
  };

  // Clean undefined fields (PayPal will ignore or reject some)
  Object.keys(purchaseUnit).forEach((k) => purchaseUnit[k] === undefined && delete purchaseUnit[k]);

  const payload = {
    intent: "CAPTURE",
    purchase_units: [purchaseUnit],
    application_context: {
      brand_name: (options?.brandName || "NEW SEED CAREER TRAINING").slice(0, 127),
      landing_page: "BILLING",
      user_action: "PAY_NOW",
      shipping_preference: "NO_SHIPPING",
    },
  };

  const accessToken = await generateAccessToken();

  const response = await fetch(`${paypalBase()}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  const json = await response.json();
  return { json, status: response.status };
}

export async function captureOrder(orderID) {
  const accessToken = await generateAccessToken();

  const response = await fetch(`${paypalBase()}/v2/checkout/orders/${orderID}/capture`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const json = await response.json();
  return { json, status: response.status };
}
