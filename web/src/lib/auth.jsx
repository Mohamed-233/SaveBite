import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api, ApiError } from './api.js'

const Ctx = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined: still checking
  const [meta, setMeta] = useState(null)
  // the last signed-in user, so pages animating out after sign-out can still render
  const last = useRef(null)
  if (user) last.current = user
  const refresh = useCallback(async () => {
    try { setUser(await api.get('/me')) } catch (e) { if (e instanceof ApiError) setUser(null); else setUser(null) }
  }, [])
  useEffect(() => { refresh(); api.get('/meta').then(setMeta).catch(() => {}) }, [refresh])
  const login = async (username, password) => { const u = await api.post('/login', { username, password }); setUser(u); return u }
  const logout = async () => { try { await api.post('/logout') } finally { setUser(null) } }
  return <Ctx.Provider value={{ user, me: user || last.current, meta, login, logout, refresh, setUser }}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
