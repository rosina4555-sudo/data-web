/**
 * DataPadi API client — talks to the Slim backend.
 * JWT stored in localStorage and attached to every admin request.
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080'

// Long enough for a slow catalog query, short enough that a wedged request
// does not become a permanent spinner.
const REQUEST_TIMEOUT_MS = 20000

const TOKEN_KEY = 'dp_token'
const ADMIN_KEY = 'dp_admin'

/* ── Token management ───────────────────────────────── */
// Each key is a parameter so the partner console can keep its own session
// (dp_partner_token) without disturbing this one. The defaults are what every
// existing caller already uses, so their behaviour is unchanged.
export function getToken(key = TOKEN_KEY) {
  return localStorage.getItem(key)
}
export function setToken(token, key = TOKEN_KEY) {
  localStorage.setItem(key, token)
}
export function getAdmin(key = ADMIN_KEY) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
export function setAdmin(admin, key = ADMIN_KEY) {
  localStorage.setItem(key, JSON.stringify(admin))
}
export function clearAuth(tokenKey = TOKEN_KEY, adminKey = ADMIN_KEY) {
  localStorage.removeItem(tokenKey)
  localStorage.removeItem(adminKey)
}
export function isAuthenticated() {
  return !!getToken()
}

/**
 * Human wording for a failed call.
 *
 * Status codes belong in logs, not in front of a shop owner or an operator:
 * "Request failed (404)" says nothing they can act on. Callers that genuinely
 * branch on the cause read `error.status`, which every failure carries.
 */
const MACHINE_CODES = new Set([
  'not_found',
  'forbidden',
  'unauthorized',
  'rate_limited',
  'validation_failed',
  'internal_error',
  'server_error',
  'order_state',
  'not_sellable',
  '429',
])

function failureMessage(status, msg) {
  if (msg && !MACHINE_CODES.has(msg) && !/^[a-z0-9_]+$/.test(msg)) return msg
  if (status === 404) return 'We could not find that on the server. This part of the service may not be switched on yet.'
  if (status === 403) return 'You do not have permission to do that.'
  if (status === 409) return 'That changed while you were working on it. Refresh and try again.'
  if (status === 422) return 'Please check the details and try again.'
  if (status === 429) return 'Too many requests. Please wait a moment and try again.'
  if (status >= 500) return 'The server ran into a problem. Please try again in a moment.'
  return 'That did not go through. Please try again.'
}

/**
 * @param {number} status
 * @param {string} message
 */
function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

/* ── Fetch wrapper ──────────────────────────────────── */
/**
 * Exported so the partner console can share this wrapper — and therefore its
 * error shaping, its 401 handling and its network-failure message — instead of
 * growing a second copy that drifts.
 */
export async function request(method, path, body = null, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers }

  // The partner console authenticates with its own stored token against the same
  // admin API, so which token to send is per-call rather than global.
  const tokenKey = options.tokenKey || TOKEN_KEY
  const adminKey = options.adminKey || ADMIN_KEY

  const token = getToken(tokenKey)
  if (token) headers['Authorization'] = `Bearer ${token}`

  // A request that never settles leaves the screen spinning forever with no
  // way back, which is exactly how a slow server gets reported as "nothing
  // happens". Bound the wait so the panel can show a retry instead.
  const config = { method, headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
  if (body && method !== 'GET') config.body = JSON.stringify(body)

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, config)
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new Error('The server is taking too long to answer. Please try again.')
    }
    throw new Error('Cannot reach the server. Please check your connection.')
  }

  if (res.status === 401 && !options.allow401) {
    // Only the session that just failed is cleared, and only that console is
    // bounced to its own login — an expired partner token must not log the
    // operator out of the main admin console they are working in, and vice
    // versa. Both are separate screens with separate tabs.
    clearAuth(tokenKey, adminKey)
    window.location.hash = options.loginRoute || '#/admin'
    window.location.reload()
    throw new Error('Session expired — please log in again.')
  }

  let data
  try {
    data = await res.json()
  } catch {
    if (res.status === 429) throw new Error('Too many requests. Please wait a moment.')
    throw new Error('Server trouble. Please try again in a moment.')
  }

  if (!res.ok) {
    const detail = data?.detail
    const msg =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail) && detail.length
          ? detail[0]
          : data?.error

    // A 403 on a console-scoped call means the token is still valid but the
    // session has lost the capability the whole console is built on — the
    // partner-management flag being revoked while the screen was open. Clicking
    // again walks into the same wall, so the session is dropped and its console
    // returns to its own login with the reason waiting there. Calls with no
    // loginRoute (the public API) fall through to ordinary error handling: a
    // refused write is not a lost session.
    if (res.status === 403 && options.loginRoute && !options.allow403) {
      clearAuth(tokenKey, adminKey)
      sessionStorage.setItem(
        'dp_login_notice',
        typeof detail === 'string' && detail ? detail : 'Your access to this console was revoked.',
      )
      window.location.hash = options.loginRoute
      window.location.reload()
      throw new Error('Access revoked — please sign in again.')
    }

    if (data?.error === 'rate_limited' || data?.error === '429') {
      throw new Error('Too many requests. Please wait a moment and try again.')
    }
    if (data?.error === 'order_state') throw new Error(msg || 'Order is no longer payable.')
    if (data?.error === 'not_sellable') throw new Error(msg || 'This package is no longer available.')
    if (data?.error === 'not_found') throw new Error(msg || 'Order not found.')
    // A 5xx with no problem detail is the server failing, not the browser's
    // network. Saying "check your connection" there sends people to their
    // router for a fault on our side — report what actually happened.
    if (res.status >= 500 && !msg && !data?.error) {
      throw httpError(res.status, 'The server ran into a problem. Please try again in a moment.')
    }
    // Field errors arrive as { errors: { field: message } } under a plain
    // "Validation failed" message from several controllers, not only under the
    // validation_failed code, so the shape is what is matched on.
    if (data?.error === 'validation_failed' || (data?.errors && typeof data.errors === 'object' && !Array.isArray(data.errors))) {
      const errs = data?.errors
      if (errs && typeof errs === 'object') {
        const first = Object.entries(errs)[0]
        if (first) {
          // Field keys are snake_case identifiers; turn them into the words a
          // person would use ("payout_account_number" → "Payout account number")
          // instead of leaking the request shape into the message.
          const label = first[0]
            .replace(/_/g, ' ')
            .replace(/^./, (c) => c.toUpperCase())
          throw new Error(`${label}: ${first[1]}`)
        }
        throw new Error('Please check the details and try again.')
      }
    }
    throw httpError(res.status, failureMessage(res.status, msg || data?.error))
  }

  return data
}

/* ── Public API ─────────────────────────────────────── */
export const api = {
  getNetworks: () => request('GET', '/v1/networks'),
  getLastDelivered: () => request('GET', '/v1/orders/last-delivered'),
  getAfaOffer: () => request('GET', '/v1/afa-offer'),
  submitAfaRegistration: (payload) => request('POST', '/v1/afa-registrations', payload),
  initAfaPayment: (ref, email = null) => request('POST', `/v1/afa-registrations/${encodeURIComponent(ref)}/init`, { email }),
  getAfaRegistration: (ref) => request('GET', `/v1/afa-registrations/${encodeURIComponent(ref)}`),
  getPackages: (networkId) => request('GET', `/v1/networks/${networkId}/packages`),
  getExpressPackages: () => request('GET', '/v1/express/packages'),
  createOrder: (packageId, phone, idempotencyKey = null) => {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}
    return request('POST', '/v1/orders', { package_id: packageId, phone }, { headers })
  },
  initPayment: (ref, email = null, phone = null) =>
    request('POST', `/v1/orders/${encodeURIComponent(ref)}/init`, {
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
    }),
  verifyPayment: (ref, phone = null) =>
    request('POST', `/v1/orders/${encodeURIComponent(ref)}/verify`, phone ? { phone } : {}),
  getOrder: (ref, phone = null) =>
    request('GET', `/v1/orders/${encodeURIComponent(ref)}${phone ? `?phone=${encodeURIComponent(phone)}` : ''}`),
  // The published API reference. Public like the rest of this block: it is
  // read before any credentials exist. allow401 keeps the reader on the page
  // if a stored token happens to be stale — losing your session must not cost
  // you the documentation you were reading.
  getPartnerApiReference: () =>
    request('GET', '/v1/docs/partner-api', null, { allow401: true }),
  lookup: (ref, phone) =>
    request('GET', `/v1/lookup?ref=${encodeURIComponent(ref.trim())}&phone=${encodeURIComponent(phone.trim())}`),
}

/* ── Admin API (JWT required) ───────────────────────── */
export const adminApi = {
  login: (email, password) =>
    request('POST', '/v1/admin/login', { email, password }, { allow401: true }),
  me: () => request('GET', '/v1/admin/me'),

  // Shop open/close switch shown on the settings page.
  getSiteStatus: () => request('GET', '/v1/admin/site'),
  setSiteStatus: (closed) => request('PUT', '/v1/admin/site', { closed }),

  // Auto-routing (automatic provider fail-over) switch shown on the settings page.
  getRoutingPolicy: () => request('GET', '/v1/admin/routing-policy'),
  setRoutingPolicy: (enabled) => request('PUT', '/v1/admin/routing-policy', { auto_routing_enabled: enabled }),

  // Manual mode switch: when on, the provider fulfillment layer is shut off
  // and orders are fulfilled in manual batches from the Orders tab.
  getFulfillmentMode: () => request('GET', '/v1/admin/fulfillment-mode'),
  setFulfillmentMode: (enabled) => request('PUT', '/v1/admin/fulfillment-mode', { manual_mode: enabled }),

  // Networks
  getNetworks: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/networks${qs ? '?' + qs : ''}`)
  },
  createNetwork: (data) => request('POST', '/v1/admin/networks', data),
  updateNetwork: (id, data) => request('PUT', `/v1/admin/networks/${id}`, data),
  deleteNetwork: (id) => request('DELETE', `/v1/admin/networks/${id}`),

  // Packages
  getPackages: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/packages${qs ? '?' + qs : ''}`)
  },
  createPackage: (data) => request('POST', '/v1/admin/packages', data),
  updatePackage: (id, data) => request('PUT', `/v1/admin/packages/${id}`, data),
  deletePackage: (id) => request('DELETE', `/v1/admin/packages/${id}`),

  // Providers
  getProviders: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/providers${qs ? '?' + qs : ''}`)
  },
  createProvider: (data) => request('POST', '/v1/admin/providers', data),
  updateProvider: (id, data) => request('PUT', `/v1/admin/providers/${id}`, data),
  deleteProvider: (id) => request('DELETE', `/v1/admin/providers/${id}`),
  // Replaces the provider's linked networks outright — the endpoint takes the
  // full set, not a delta, so the caller sends every network it wants kept.
  syncProviderNetworks: (id, networkIds) =>
    request('POST', `/v1/admin/providers/${id}/networks`, { network_ids: networkIds }),
  getProviderPackages: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/provider-packages${qs ? '?' + qs : ''}`)
  },
  syncProvider: (id) => request('POST', `/v1/admin/providers/${id}/sync`),
  getProviderBalances: () => request('GET', '/v1/admin/providers/balances'),

  // Routing
  getRouting: () => request('GET', '/v1/admin/routing'),
  updateRouting: (networkId, providerIds) =>
    request('PUT', `/v1/admin/routing/${networkId}`, { provider_ids: providerIds }),

  // Orders
  getOrders: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/orders${qs ? '?' + qs : ''}`)
  },
  getOrder: (id) => request('GET', `/v1/admin/orders/${id}`),
  changeStatus: (id, status, note) =>
    request('POST', `/v1/admin/orders/${id}/status`, { status, note }),
  refreshStatus: (id) => request('POST', `/v1/admin/orders/${id}/refresh-status`),
  retryProviders: (id) => request('GET', `/v1/admin/orders/${id}/retry-providers`),
  retry: (id, providerId = null, category = 'normal') => request(
    'POST',
    `/v1/admin/orders/${id}/retry`,
    category === 'express' ? { category: 'express' } : (providerId ? { provider_id: providerId } : {}),
  ),

  // Manual fulfillment batches (available only while Manual mode is on).
  getOrderBatches: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/order-batches${qs ? '?' + qs : ''}`)
  },
  createOrderBatch: (ids, note = '') => request('POST', '/v1/admin/order-batches', { ids, note }),
  updateOrderBatchStatus: (code, status, note = '') =>
    request('POST', `/v1/admin/order-batches/${encodeURIComponent(code)}/status`, { status, note }),
  orderBatchExportUrl: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return `${API_BASE}/v1/admin/order-batches/export${qs ? '?' + qs : ''}`
  },

  // Refunds
  getRefunds: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/refunds${qs ? '?' + qs : ''}`)
  },
  refundOrder: (orderId, reason = '') =>
    request('POST', '/v1/admin/refunds', { order_id: orderId, reason }),
  refundOrdersBulk: (orderIds, reason = '') =>
    request('POST', '/v1/admin/refunds/bulk', { order_ids: orderIds, reason }),
  getRefundHistory: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/refunds/history${qs ? '?' + qs : ''}`)
  },
  cancelRefund: (id) => request('POST', `/v1/admin/refunds/${id}/cancel`),

  // Storefronts. Behind the separate can_manage_stores permission: these
  // endpoints read shop money and one of them sends payouts, so a plain admin
  // token is not enough (the API answers 403 and the console explains why).
  getStores: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/stores${qs ? '?' + qs : ''}`)
  },
  getStore: (id) => request('GET', `/v1/admin/stores/${id}`),
  updateStore: (id, data) => request('PUT', `/v1/admin/stores/${id}`, data),
  getStoreBasePrices: () => request('GET', '/v1/admin/store-base-prices'),
  setStoreBasePrice: (packageId, data) =>
    request('PUT', `/v1/admin/store-base-prices/${packageId}`, data),
  getStoreWithdrawals: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/store-withdrawals${qs ? '?' + qs : ''}`)
  },
  approveStoreWithdrawal: (id) => request('POST', `/v1/admin/store-withdrawals/${id}/approve`),
  rejectStoreWithdrawal: (id, reason = '') =>
    request('POST', `/v1/admin/store-withdrawals/${id}/reject`, { reason }),
  retryStoreWithdrawal: (id) => request('POST', `/v1/admin/store-withdrawals/${id}/retry`),

  // MTN AFA registrations
  getAfaRegistrations: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/afa-registrations${qs ? '?' + qs : ''}`)
  },
  getAfaRegistration: (id) => request('GET', `/v1/admin/afa-registrations/${id}`),
  updateAfaRegistration: (id, body) => request('PATCH', `/v1/admin/afa-registrations/${id}`, body),
  createAfaBatch: (body) => request('POST', '/v1/admin/afa-registrations/batches', body),
  completeAfaBatch: (code) => request('POST', `/v1/admin/afa-registrations/batches/${encodeURIComponent(code)}/complete`),
  getAfaBatches: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/afa-registrations/batches${qs ? '?' + qs : ''}`)
  },
  exportAfaRegistrationsUrl: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return `${API_BASE}/v1/admin/afa-registrations/export${qs ? '?' + qs : ''}`
  },
  getAfaPricing: () => request('GET', '/v1/admin/afa-pricing'),
  updateAfaPricing: (body) => request('PUT', '/v1/admin/afa-pricing', body),
  getAfaApiStatus: () => request('GET', '/v1/admin/afa-api/status'),
  setAfaAutoSubmit: (enabled) => request('PUT', '/v1/admin/afa-api/auto-submit', { auto_submit_enabled: enabled }),
  checkAfaProviderFee: () => request('POST', '/v1/admin/afa-api/fee-check', {}),
  submitAfaToApi: (id) => request('POST', `/v1/admin/afa-registrations/${id}/submit`, {}),
  markAfaManual: (id) => request('POST', `/v1/admin/afa-registrations/${id}/mark-manual`, {}),

  // Webhook events
  getWebhookEvents: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/webhook-events${qs ? '?' + qs : ''}`)
  },

  // Analytics
  getOverview: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/analytics/overview${qs ? '?' + qs : ''}`)
  },
  getDaily: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/analytics/daily${qs ? '?' + qs : ''}`)
  },
  getTopPackages: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/analytics/top-packages${qs ? '?' + qs : ''}`)
  },
  getByNetwork: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/analytics/networks${qs ? '?' + qs : ''}`)
  },
  getByProvider: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/analytics/providers${qs ? '?' + qs : ''}`)
  },
  getProfit: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/analytics/profit${qs ? '?' + qs : ''}`)
  },

  // Admin bulk SMS (BMS)
  getSmsBalance: () => request('GET', '/v1/admin/sms/balance'),
  getSmsUsage: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/sms/usage${qs ? '?' + qs : ''}`)
  },
  getSmsContacts: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/sms/contacts${qs ? '?' + qs : ''}`)
  },
  sendSms: (body) => request('POST', '/v1/admin/sms/send', body),
  getSmsMessages: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('GET', `/v1/admin/sms/messages${qs ? '?' + qs : ''}`)
  },
  getSmsMessage: (id) => request('GET', `/v1/admin/sms/messages/${id}`),
  refreshSmsMessage: (id) => request('POST', `/v1/admin/sms/messages/${id}/refresh`),

}