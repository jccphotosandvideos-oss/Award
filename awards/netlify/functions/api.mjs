// Single Netlify Function: stores each event (state + students) as one JSON blob, media as binary blobs.
import { getStore } from '@netlify/blobs'
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const FIELDS = ['name', 'award', 'subtitle', 'photo_url', 'photo_no']
export default async (req) => {
  const u = new URL(req.url), op = u.searchParams.get('op'), e = u.searchParams.get('e') || ''
  if (!/^[\w-]{3,80}$/.test(e)) return json({ error: 'Invalid event ID' }, 400)
  const store = getStore({ name: 'awards', consistency: 'strong' })
  const load = async () => (await store.get('ev:' + e, { type: 'json' })) || { v: 0, state: null, students: [] }
  const save = async d => { d.v = (d.v || 0) + 1; await store.setJSON('ev:' + e, d); return d }
  try {
    if (op === 'get') {
      const d = await load()
      return +u.searchParams.get('v') === d.v ? json({ same: true }) : json(d)
    }
    if (op === 'media') {
      const k = u.searchParams.get('k') || ''
      if (!/^[\w-]+$/.test(k)) return new Response('bad', { status: 400 })
      const r = await store.getWithMetadata(`m:${e}:${k}`, { type: 'arrayBuffer' })
      if (!r) return new Response('not found', { status: 404 })
      return new Response(r.data, { headers: { 'content-type': r.metadata?.type || 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' } })
    }
    if (req.method !== 'POST') return json({ error: 'POST required' }, 405)
    if (op === 'upload') {
      const k = crypto.randomUUID(), type = req.headers.get('content-type') || 'application/octet-stream'
      await store.set(`m:${e}:${k}`, await req.arrayBuffer(), { metadata: { type } })
      return json({ url: `/.netlify/functions/api?op=media&e=${e}&k=${k}` })
    }
    const b = await req.json(), d = await load()
    d.state = d.state || { queue: [], presented: [] }
    if (op === 'state') d.state = b.state
    else if (op === 'add') {
      const rows = (b.rows || []).filter(r => r.name).map(r => ({ id: crypto.randomUUID(), created_at: Date.now(), ...Object.fromEntries(FIELDS.map(f => [f, r[f] ?? null])) }))
      d.students.push(...rows); d.state.queue = [...(d.state.queue || []), ...rows.map(r => r.id)]
    } else if (op === 'upd') {
      const s = d.students.find(x => x.id === b.id)
      if (s) for (const f of FIELDS) if (f in (b.o || {})) s[f] = b.o[f]
    } else if (op === 'del') {
      d.students = d.students.filter(x => x.id !== b.id)
      d.state.queue = (d.state.queue || []).filter(i => i !== b.id); d.state.presented = (d.state.presented || []).filter(i => i !== b.id)
      if (d.state.current === b.id) { d.state.current = null; d.state.mode = 'holding' }
    } else return json({ error: 'Unknown op' }, 400)
    return json(await save(d))
  } catch (err) { return json({ error: String(err.message || err) }, 500) }
}
