const ENABLED_KEY = 'dp_notifications_enabled'

export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function notificationsEnabled() {
  return notificationsSupported() && localStorage.getItem(ENABLED_KEY) === '1' && Notification.permission === 'granted'
}

export async function enableNotifications() {
  if (!notificationsSupported()) return false
  try {
    const perm = await Notification.requestPermission()
    const ok = perm === 'granted'
    localStorage.setItem(ENABLED_KEY, ok ? '1' : '0')
    return ok
  } catch {
    return false
  }
}

export function disableNotifications() {
  try { localStorage.setItem(ENABLED_KEY, '0') } catch {}
}

export async function notify(title, options = {}) {
  if (!notificationsEnabled()) return false
  try {
    const n = new Notification(title, { icon: '/vite.svg', badge: '/vite.svg', ...options })
    n.onclick = () => {
      window.focus()
      if (options.href) window.location.hash = options.href
      n.close()
    }
    return true
  } catch {
    return false
  }
}

function seenKey(scope) {
  return `dp_notify_seen_${scope}`
}

export function getSeenIds(scope) {
  try {
    const raw = JSON.parse(localStorage.getItem(seenKey(scope)) || '[]')
    return new Set(Array.isArray(raw) ? raw : [])
  } catch {
    return new Set()
  }
}

export function markSeenIds(scope, ids, max = 200) {
  try {
    const prev = [...getSeenIds(scope)]
    const merged = [...new Set([...ids, ...prev])].slice(0, max)
    localStorage.setItem(seenKey(scope), JSON.stringify(merged))
  } catch {}
}
