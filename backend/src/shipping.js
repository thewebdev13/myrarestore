const DEFAULT_SHIPPING_SETTINGS = {
  enabled: true,
  provider: 'manual',
  flatFeePaise: 9900,
  freeThresholdPaise: 99900,
  serviceablePins: [],
  pickupPostcode: '',
  pickupLocation: 'Primary',
  defaultWeightGrams: 500,
  defaultLengthCm: 20,
  defaultWidthCm: 15,
  defaultHeightCm: 10,
  autoCreateShipment: false,
}

function validateShippingSettings(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return 'Shipping settings are required.'
  }
  if (typeof settings.enabled !== 'boolean') return 'Shipping enabled must be a boolean.'
  if (!['manual', 'shiprocket'].includes(settings.provider)) {
    return 'Shipping provider must be manual or shiprocket.'
  }
  if (!Number.isInteger(settings.flatFeePaise) || settings.flatFeePaise < 0) {
    return 'Flat shipping fee must be a non-negative whole number in paise.'
  }
  if (
    !Number.isInteger(settings.freeThresholdPaise) ||
    settings.freeThresholdPaise < 0
  ) {
    return 'Free shipping threshold must be a non-negative whole number in paise.'
  }
  if (
    !Array.isArray(settings.serviceablePins) ||
    settings.serviceablePins.length > 10000 ||
    settings.serviceablePins.some((pin) => !/^[0-9]{6}$/.test(pin))
  ) {
    return 'Serviceable PIN codes must contain up to 10,000 six-digit values.'
  }
  if (
    !Number.isInteger(settings.defaultWeightGrams) ||
    settings.defaultWeightGrams < 1 ||
    settings.defaultWeightGrams > 100000
  ) {
    return 'Default package weight must be between 1 and 100,000 grams.'
  }
  for (const [field, max] of [
    ['defaultLengthCm', 500],
    ['defaultWidthCm', 500],
    ['defaultHeightCm', 500],
  ]) {
    if (!Number.isFinite(settings[field]) || settings[field] <= 0 || settings[field] > max) {
      return `${field} must be greater than zero and no larger than ${max}.`
    }
  }
  if (typeof settings.autoCreateShipment !== 'boolean') {
    return 'Automatic shipment creation must be a boolean.'
  }
  if (settings.provider === 'shiprocket') {
    if (!/^[0-9]{6}$/.test(settings.pickupPostcode)) {
      return 'A six-digit pickup postcode is required for Shiprocket.'
    }
    if (!settings.pickupLocation.trim() || settings.pickupLocation.length > 100) {
      return 'A valid pickup location is required for Shiprocket.'
    }
  }
  return null
}

function calculateShipping(settings, subtotalPaise, pin) {
  if (!settings.enabled) {
    return { serviceable: false, feePaise: 0, reason: 'Shipping is currently unavailable.' }
  }
  if (
    settings.serviceablePins.length > 0 &&
    !settings.serviceablePins.includes(String(pin))
  ) {
    return { serviceable: false, feePaise: 0, reason: 'Delivery is unavailable for this PIN code.' }
  }
  if (settings.freeThresholdPaise > 0 && subtotalPaise >= settings.freeThresholdPaise) {
    return { serviceable: true, feePaise: 0, reason: 'Free shipping' }
  }
  return { serviceable: true, feePaise: settings.flatFeePaise, reason: 'Flat shipping fee' }
}

function toShippingSettings(row) {
  return {
    enabled: row.enabled,
    provider: row.provider,
    flatFeePaise: row.flat_fee_paise,
    freeThresholdPaise: row.free_threshold_paise,
    serviceablePins: row.serviceable_pins,
    pickupPostcode: row.pickup_postcode,
    pickupLocation: row.pickup_location,
    defaultWeightGrams: row.default_weight_grams,
    defaultLengthCm: Number(row.default_length_cm),
    defaultWidthCm: Number(row.default_width_cm),
    defaultHeightCm: Number(row.default_height_cm),
    autoCreateShipment: row.auto_create_shipment,
  }
}

module.exports = {
  DEFAULT_SHIPPING_SETTINGS,
  calculateShipping,
  toShippingSettings,
  validateShippingSettings,
}
