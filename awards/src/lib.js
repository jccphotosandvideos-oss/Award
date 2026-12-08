import { useCallback, useEffect, useRef, useState } from 'react'
const API = '/.netlify/functions/api'
export const DEF = {
  mode: 'holding', current: null, queue: [], presented: [], auto: false, interval: 8, hold: false, nonce: 0,
  bg: { url: '', type: 'image', scale: 1, x: 50, y: 50 },
  holding: { title: 'Annual Awards Ceremony', sub: 'We will begin shortly', logo: '', logoSize: 14, bg: '', bgType: 'image' },
  style: { color: '#f6efe0', accent: '#c9a45c', nameSize: 6.2, awardSize: 2.4, photoSide: 'left', photoX: 0, photoY: 0, textX: 0, textY: 0 }
}
const merge = s => ({ ...DEF, ...s, bg: { ...DEF.bg, ...s?.bg }, holding: { ...DEF.holding, ...s?.holding }, style: { ...DEF.style, ...s?.style } })
const q = id => `e=${encodeURIComponent(id)}`
async function call(op, id, body) {
  const r = await fetch(`${API}?op=${op}&${q(id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Server error ' + r.status)
  return d
}

// Polling sync: every device asks the server "anything newer than version v?" every 1-2 seconds.
export function useEvent(id, fast = false) {
  const [st, setSt] = useState(null), [students, setStudents] = useState([]), [conn, setConn] = useState('connecting')
  const ref = useRef(DEF), ver = useRef(-1), pending = useRef(0), chain = useRef(Promise.resolve()), dirty = useRef(false)
  const apply = (d, keepState) => {
    ver.current = d.v
    if (d.state && !keepState) { const m = merge(d.state); ref.current = m; setSt(m) }
    setStudents(d.students || [])
  }
  const send = () => call('state', id, { state: ref.current }).then(d => { ver.current = d.v; dirty.current = false; setConn('live') })
  const refresh = useCallback(async () => {
    if (pending.current > 0) return
    try {
      if (dirty.current) { await send(); return }                       // resend changes made while offline
      const r = await fetch(`${API}?op=get&${q(id)}&v=${ver.current}`, { cache: 'no-store' })
      if (!r.ok) throw new Error('bad')
      const d = await r.json(); setConn('live')
      if (pending.current > 0 || d.same) return
      if (!d.state) { ref.current = merge(DEF); setSt(ref.current); await send(); setStudents(d.students || []) } else apply(d)
    } catch { setConn('offline') }
  }, [id])
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, fast ? 1000 : 2500)
    const vis = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', vis); window.addEventListener('online', refresh)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', refresh) }
  }, [id, refresh, fast])
  const patch = useCallback(fn => {
    const s = fn(ref.current); ref.current = s; setSt(s); pending.current++
    chain.current = chain.current.then(send).catch(() => { dirty.current = true; setConn('offline') }).finally(() => { pending.current-- })
  }, [id])
  const mutate = async (op, body) => {
    pending.current++
    try { const d = await call(op, id, body); apply(d, pending.current > 1); return d } finally { pending.current-- }
  }
  const ops = { add: rows => mutate('add', { rows }), upd: (sid, o) => mutate('upd', { id: sid, o }), del: sid => mutate('del', { id: sid }) }
  return { st, students, conn, patch, refresh, ops }
}

async function prep(file, max) {
  if (!file.type.startsWith('image/')) return file
  const b = await createImageBitmap(file), r = Math.min(1, max / Math.max(b.width, b.height))
  const c = document.createElement('canvas'); c.width = Math.round(b.width * r); c.height = Math.round(b.height * r)
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height)
  return new Promise(res => c.toBlob(x => res(x || file), 'image/webp', 0.85))
}
export async function upload(id, file, max = 1600) {
  const body = await prep(file, max)
  if (body.size > 5.5 * 1024 * 1024) throw new Error('File is over 5 MB. Compress it first (Netlify limit).')
  const r = await fetch(`${API}?op=upload&${q(id)}`, { method: 'POST', headers: { 'content-type': body.type || file.type || 'application/octet-stream' }, body })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Upload failed')
  return d.url
}
