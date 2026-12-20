import { request } from './api'
import { STORE_TOKEN_KEY } from './storeApi'

const SW_URL = '/sw.js'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

async function getRegistration() {
  if (!pushSupported()) throw new Error('Push is not supported in this browser.')
  return navigator.serviceWorker.register(SW_URL)
}

async function currentSubscription() {
  const reg = await getRegistration()
  return reg.pushManager.getSubscription()
}

export async function pushStatus() {
  if (!pushSupported()) return { supported: false, permission: 'unsupported', subscribed: false }
  const sub = await currentSubscription()
  return { supported: true, permission: Notification.permission, subscribed: !!sub }
}

async function ensurePermission() {
  if (!pushSupported()) throw new Error('Push is not supported in this browser.')
  if (!window.isSecureContext) throw new Error('Notifications require HTTPS.')
  if (Notification.permission === 'denied') {
    throw new Error('Notifications are blocked. Allow them in browser/site settings, then try again.')
  }
  if (Notification.permission === 'granted') return 'granted'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') {
    throw new Error(perm === 'denied'
      ? 'Notifications are blocked. Allow them in browser/site settings, then try again.'
      : 'Notification permission was not granted.')
  }
  return perm
}

export async function subscribeAdminPush() {
  await ensurePermission()
  const reg = await navigator.serviceWorker.register(SW_URL)
  const keyRes = await request('GET', '/v1/admin/push/public-key', null)
  const publicKey = keyRes?.data?.public_key || keyRes?.public_key
  if (!publicKey) throw new Error('Push is not configured on the server.')
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
  }
  await request('POST', '/v1/admin/push/subscribe', { subscription: sub.toJSON() })
  return true
}

export async function unsubscribeAdminPush() {
  const sub = await currentSubscription()
  if (sub) {
    try { await request('POST', '/v1/admin/push/unsubscribe', { endpoint: sub.endpoint }) } catch {}
    await sub.unsubscribe()
  }
  return true
}

export async function subscribeStorePush() {
  await ensurePermission()
  const reg = await navigator.serviceWorker.register(SW_URL)
  const keyRes = await request('GET', '/v1/store/push/public-key', null, { tokenKey: STORE_TOKEN_KEY, adminKey: 'dp_store', loginRoute: '#/stores' })
  const publicKey = keyRes?.data?.public_key || keyRes?.public_key
  if (!publicKey) throw new Error('Push is not configured on the server.')
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
  }
  await request('POST', '/v1/store/push/subscribe', { subscription: sub.toJSON() }, { tokenKey: STORE_TOKEN_KEY, adminKey: 'dp_store', loginRoute: '#/stores' })
  return true
}

export async function unsubscribeStorePush() {
  const sub = await currentSubscription()
  if (sub) {
    try { await request('POST', '/v1/store/push/unsubscribe', { endpoint: sub.endpoint }, { tokenKey: STORE_TOKEN_KEY, adminKey: 'dp_store', loginRoute: '#/stores' }) } catch {}
    await sub.unsubscribe()
  }
  return true
}

async function showLocalTest() {
  if (!('serviceWorker' in navigator)) return { local: 'no-sw' }
  const reg = await navigator.serviceWorker.ready
  if (!reg || typeof reg.showNotification !== 'function') return { local: 'no-showNotification' }
  await reg.showNotification('DataPadi local test', {
    body: 'If you see this, this device can show notifications.',
    tag: 'dp-local-test-' + Date.now(),
    renotify: true,
  })
  return { local: 'shown' }
}

export async function testAdminPush() {
  const res = await request('POST', '/v1/admin/push/test', {})
  try { const local = await showLocalTest(); return { ...res, local } } catch (e) { return { ...res, local: { local: 'error', message: e.message } } }
}

export async function testStorePush() {
  const res = await request('POST', '/v1/store/push/test', {}, { tokenKey: STORE_TOKEN_KEY, adminKey: 'dp_store', loginRoute: '#/stores' })
  try { const local = await showLocalTest(); return { ...res, local } } catch (e) { return { ...res, local: { local: 'error', message: e.message } } }
}
