const SHIPROCKET_API = 'https://apiv2.shiprocket.in/v1/external'

let cachedToken = null
let cachedTokenExpiresAt = 0

async function shiprocketRequest(path, { email, password, token, method = 'GET', body }) {
  let authToken = token
  if (!authToken) {
    if (!cachedToken || cachedTokenExpiresAt <= Date.now()) {
      const authResponse = await fetch(`${SHIPROCKET_API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const authResult = await authResponse.json().catch(() => null)
      if (!authResponse.ok || !authResult?.token) {
        throw Object.assign(new Error('Shiprocket authentication failed.'), { status: 502 })
      }
      cachedToken = authResult.token
      cachedTokenExpiresAt = Date.now() + 20 * 60 * 1000
    }
    authToken = cachedToken
  }

  const response = await fetch(`${SHIPROCKET_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${authToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw Object.assign(
      new Error(result?.message || 'Shiprocket request failed.'),
      { status: 502 },
    )
  }
  return result
}

function shipmentPayload(order, settings) {
  const customer = order.customer
  const items = order.items
  const weightGrams = items.reduce(
    (sum, item) => sum + (item.weightGrams ?? settings.default_weight_grams) * item.quantity,
    0,
  )
  return {
    order_id: order.id,
    order_date: new Date(order.created_at).toISOString().slice(0, 10),
    pickup_location: settings.pickup_location,
    billing_customer_name: `${customer.firstName} ${customer.lastName}`,
    billing_last_name: customer.lastName,
    billing_address: customer.address,
    billing_city: customer.city,
    billing_pincode: customer.pin,
    billing_state: customer.state,
    billing_country: customer.country,
    billing_email: customer.email,
    billing_phone: customer.phone,
    shipping_is_billing: true,
    order_items: items.map((item) => ({
      name: item.name,
      sku: item.slug,
      units: item.quantity,
      selling_price: item.pricePaise / 100,
    })),
    payment_method: order.payment_method === 'cod' ? 'COD' : 'Prepaid',
    sub_total: order.amount_paise / 100,
    length: Math.max(...items.map((item) => item.lengthCm ?? settings.default_length_cm)),
    breadth: Math.max(...items.map((item) => item.widthCm ?? settings.default_width_cm)),
    height: Math.max(...items.map((item) => item.heightCm ?? settings.default_height_cm)),
    weight: weightGrams / 1000,
  }
}

async function createShiprocketShipment(order, settings, credentials) {
  const result = await shiprocketRequest('/shipments/create/forward-shipment', {
    email: credentials.email,
    password: credentials.password,
    method: 'POST',
    body: shipmentPayload(order, settings),
  })
  const awb = result?.data?.awb_code || result?.awb_code
  if (!awb) {
    throw Object.assign(new Error('Shiprocket did not return an AWB number.'), { status: 502 })
  }
  return {
    trackingNumber: awb,
    providerOrderId: String(result?.data?.shipment_id ?? result?.shipment_id ?? ''),
  }
}

async function trackShiprocketShipment(trackingNumber, credentials) {
  return shiprocketRequest(`/courier/track/awb/${encodeURIComponent(trackingNumber)}`, {
    email: credentials.email,
    password: credentials.password,
  })
}

function clearShiprocketToken() {
  cachedToken = null
  cachedTokenExpiresAt = 0
}

module.exports = {
  clearShiprocketToken,
  createShiprocketShipment,
  trackShiprocketShipment,
}
