/**
 * Runtime shop state.
 *
 * The public endpoint needs no token: visitors check it before the shop
 * renders. A failure returns null so the caller keeps the build-time default
 * (closed) instead of guessing that the shop is open.
 */
import { request } from './api'

export async function fetchSiteStatus() {
  try {
    const res = await request('GET', '/v1/site/status', null, { allow401: true })
    const data = res?.data || res

    if (!data || typeof data.closed !== 'boolean') return null

    return { closed: data.closed, updatedAt: data.updated_at || null }
  } catch {
    return null
  }
}
