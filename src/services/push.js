import { request } from './api'
import { getToken } from './api'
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

export async function subscribeAdminPush() {
  const reg = await getRegistration()
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Notification permission was not granted.')
  const keyRes = await request('GET', '/v1/admin/push/public-key', null)
  const publicKey = keyRes?.data?.public_key || keyRes?.public_key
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
  const reg = await getRegistration()
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Notification permission was not granted.')
  const keyRes = await request('GET', '/v1/store/push/public-key', null, { tokenKey: STORE_TOKEN_KEY, adminKey: 'dp_store', loginRoute: '#/stores' })
  const publicKey = keyRes?.data?.public_key || keyRes?.public_key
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
