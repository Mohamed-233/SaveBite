// Thin client for the FastAPI server. Errors carry the server's Arabic message.
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

async function request(method, path, body) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-savebite': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let data = null
  try { data = await res.json() } catch { /* empty body */ }
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : 'حصلت مشكلة. حاول تاني.'
    throw new ApiError(res.status, detail)
  }
  return data
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
}

export const token = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now()).replace(/-/g, '') + 'sb'

export const fmtDate = (s) => {
  if (!s) return ''
  const d = new Date(s.replace(' ', 'T'))
  return d.toLocaleString('ar-EG-u-nu-latn', { weekday: 'short', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })
}
export const fmtNum = (n) => Number(n || 0).toLocaleString('ar-EG-u-nu-latn')
