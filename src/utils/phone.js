/**
 * Ghana phone parsing / validation + network detection by prefix.
 *
 * Prefixes (NCA numbering plan):
 *   MTN:     024, 025, 053, 054, 055, 059
 *   Telecel: 020, 050
 *   AT:      023, 026, 027, 056, 057
 */
const PREFIX_NETWORK = {
  '024': 'MTN',
  '025': 'MTN',
  '053': 'MTN',
  '054': 'MTN',
  '055': 'MTN',
  '059': 'MTN',
  '020': 'TELECEL',
  '050': 'TELECEL',
  '023': 'AT',
  '026': 'AT',
  '027': 'AT',
  '056': 'AT',
  '057': 'AT',
}

const NETWORK_LABELS = {
  MTN: 'MTN',
  AT: 'AirtelTigo',
  TELECEL: 'Telecel',
}

/** Normalise a network code so AT / AirtelTigo / Tigo all match one value. */
export const normalizeNetworkCode = (code) => {
  const c = String(code || '').trim().toUpperCase()
  if (['AT', 'AIRTELTIGO', 'AIRTEL-TIGO', 'AIRTEL TIGO', 'TIGO'].includes(c)) return 'AT'
  if (['TELECEL', 'VODAFONE', 'VOD'].includes(c)) return 'TELECEL'
  return c
}

export const networkForPrefix = (phone) => {
  const p = normalizePhone(phone)
  if (!/^0\d{9}$/.test(p)) return null
  return PREFIX_NETWORK[p.slice(0, 3)] || null
}

export const networkLabel = (code) => {
  const c = normalizeNetworkCode(code)
  return NETWORK_LABELS[c] || code || ''
}

export const isValidGhanaPhone = (phone) => {
  const cleaned = (phone || '').replace(/[\s-]/g, '')
  if (cleaned.startsWith('+233')) {
    return /^\+233[0-9]{9}$/.test(cleaned)
  }
  return /^0[0-9]{9}$/.test(cleaned)
}

export const normalizePhone = (phone) => {
  let p = (phone || '').replace(/[\s-]/g, '')
  if (p.startsWith('+233')) p = '0' + p.slice(4)
  return p
}

export const phoneHint = (phone) => {
  const p = (phone || '').replace(/\D/g, '')
  if (p.startsWith('233')) return '0' + p.slice(3)
  if (p.startsWith('0')) return p
  return p
}

/**
 * True only when the number is a valid Ghana number AND belongs to the
 * network of the bundle being bought.
 */
export const phoneMatchesNetwork = (phone, networkCode) => {
  const actual = networkForPrefix(phone)
  if (!actual) return false
  return actual === normalizeNetworkCode(networkCode)
}
