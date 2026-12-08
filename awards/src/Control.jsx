import { useEffect, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import JSZip from 'jszip'
import { useEvent, upload } from './lib.js'
import { Media, Holding, Stage } from './Present.jsx'

const TABS = ['Dashboard', 'Students', 'Bulk Import', 'Queue', 'Backgrounds', 'Holding Screen', 'Settings']
const rid = () => 'event-' + Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8)

export default function Control({ initialId }) {
  const [id, setId] = useState(initialId || localStorage.getItem('eid') || '')
  const [draft, setDraft] = useState(rid())
  const join = v => { v = v.trim(); if (!v) return; localStorage.setItem('eid', v); setId(v) }
  if (!id) return (
    <div className="join"><h1>Awards Live</h1>
      <p>Enter an Event ID to create or open a session. Use the same ID on the Presentation Screen.</p>
      <input value={draft} onChange={e => setDraft(e.target.value)} />
      <button className="big pri" onClick={() => join(draft)}>Open event</button></div>)
  return <Panel id={id} leave={() => { localStorage.removeItem('eid'); setId('') }} />
}

function Panel({ id, leave }) {
  const { st, students, conn, patch, refresh, ops } = useEvent(id)
  const [tab, setTab] = useState('Dashboard')
  const [toast, setToast] = useState('')
  const nextRef = useRef()
  const flash = m => { setToast(m); setTimeout(() => setToast(''), 2500) }
  if (!st) return <div className="join"><p>Connecting…</p></div>

  const byId = Object.fromEntries(students.map(s => [s.id, s]))
  const q = st.queue.filter(i => byId[i])
  const idx = q.indexOf(st.current)
  const cur = byId[st.current], nxt = byId[idx >= 0 ? q[idx + 1] : q.find(i => !st.presented.includes(i))]
  const play = sid => sid && patch(v => v.mode === 'show' && v.current === sid ? v
    : { ...v, mode: 'show', current: sid, hold: false, nonce: v.nonce + 1, presented: [...new Set([...v.presented, sid])] })
  const next = () => {
    const n = idx >= 0 ? q[idx + 1] : q.find(i => !st.presented.includes(i))
    if (n) play(n); else { flash('End of queue'); if (st.auto) patch(v => ({ ...v, auto: false })) }
  }
  nextRef.current = next
  const prev = () => idx > 0 ? play(q[idx - 1]) : flash('No previous student')
  const replay = () => patch(v => ({ ...v, mode: 'show', nonce: v.nonce + 1 }))
  const toHolding = () => patch(v => ({ ...v, mode: 'holding', hold: false }))
  const set = (k, val) => patch(v => ({ ...v, [k]: val }))
  const setIn = (k, o) => patch(v => ({ ...v, [k]: { ...v[k], ...o } }))

  useEffect(() => {
    if (!st.auto || st.hold || st.mode !== 'show') return
    const t = setTimeout(() => nextRef.current(), st.interval * 1000)
    return () => clearTimeout(t)
  }, [st.auto, st.hold, st.mode, st.current, st.nonce, st.interval])

  const Controls = (
    <div className="controls">
      <button className="big pri" onClick={() => cur ? replay() : next()}>{st.mode === 'show' ? 'Replay' : 'Play'}</button>
      <button className="big" onClick={prev}>Previous</button>
      <button className="big pri" onClick={next}>Next</button>
      <button className={'big' + (st.auto ? ' on' : '')} onClick={() => set('auto', !st.auto)}>Auto play {st.auto ? 'on' : 'off'}</button>
      <button className={'big' + (st.hold ? ' on' : '')} onClick={() => set('hold', !st.hold)}>{st.hold ? 'Release hold' : 'Hold'}</button>
      <button className="big warn" onClick={toHolding}>Holding screen</button>
    </div>)

  const ctx = { id, st, students, byId, q, patch, set, setIn, refresh, flash, play, ops }
  return (
    <div className="app">
      <nav>
        <b>Awards Live</b>
        {TABS.map(t => <button key={t} className={t === tab ? 'act' : ''} onClick={() => setTab(t)}>{t}</button>)}
        <span className={'conn ' + conn}>{conn === 'live' ? 'Server connected' : conn === 'offline' ? 'Offline – retrying' : 'Connecting'}</span>
      </nav>
      <main>
        {tab === 'Dashboard' && <>
          <div className="stats">
            <div><em>{students.length}</em>Students</div>
            <div><em>{st.presented.length}</em>Presented</div>
            <div><em>{Math.max(0, students.length - st.presented.length)}</em>Remaining</div>
          </div>
          <div className="now"><div><small>On screen</small><h2>{st.mode === 'show' && cur ? cur.name : 'Holding screen'}</h2>{st.mode === 'show' && cur?.award && <p>{cur.award}</p>}</div>
            <div><small>Up next</small><h2>{nxt ? nxt.name : '—'}</h2>{nxt?.award && <p>{nxt.award}</p>}</div></div>
          {Controls}
          <div className="mini"><Stage st={st} student={st.mode === 'show' ? cur : null}><Holding st={st} on={!(st.mode === 'show' && cur)} /></Stage></div>
        </>}
        {tab === 'Students' && <Students {...ctx} />}
        {tab === 'Bulk Import' && <Import {...ctx} />}
        {tab === 'Queue' && <Queue {...ctx} next={next} />}
        {tab === 'Backgrounds' && <Backgrounds {...ctx} />}
        {tab === 'Holding Screen' && <HoldingTab {...ctx} toHolding={toHolding} />}
        {tab === 'Settings' && <Settings {...ctx} leave={leave} />}
      </main>
      {tab !== 'Dashboard' && <footer>{Controls}</footer>}
      {toast && <div className="toast">{toast}</div>}
    </div>)
}

function Students({ id, students, st, ops, flash, play }) {
  const [f, setF] = useState(''), [n, setN] = useState({ name: '', award: '' }), [file, setFile] = useState(null), [pv, setPv] = useState(null)
  const upd = (s, o) => ops.upd(s.id, o).catch(e => flash(e.message))
  const add = async () => {
    if (!n.name.trim()) return flash('Name is required')
    try {
      const photo_url = file ? await upload(id, file) : null
      await ops.add([{ name: n.name.trim(), award: n.award.trim() || null, photo_url }]); setN({ name: '', award: '' }); setFile(null)
    } catch (e) { flash('Could not add: ' + e.message) }
  }
  const del = s => { if (confirm('Delete ' + s.name + '?')) ops.del(s.id).catch(e => flash(e.message)) }
  const photo = async (s, file) => { try { upd(s, { photo_url: await upload(id, file) }) } catch (e) { flash(e.message) } }
  return <section>
    <h2>Students</h2>
    <div className="row add"><input placeholder="Student name" value={n.name} onChange={e => setN({ ...n, name: e.target.value })} />
      <input placeholder="Award title" value={n.award} onChange={e => setN({ ...n, award: e.target.value })} />
      <input type="file" accept="image/*" onChange={e => setFile(e.target.files[0])} />
      <button className="pri" onClick={add}>Add student</button></div>
    <input className="search" placeholder="Search by name" value={f} onChange={e => setF(e.target.value)} />
    {students.length === 0 && <p className="empty">No students yet. Add one above or use Bulk Import.</p>}
    {students.filter(s => s.name.toLowerCase().includes(f.toLowerCase())).map(s =>
      <div className="srow" key={s.id}>
        <label className="thumb">{s.photo_url ? <img src={s.photo_url} alt="" /> : <span>+</span>}
          <input type="file" accept="image/*" hidden onChange={e => e.target.files[0] && photo(s, e.target.files[0])} /></label>
        <div className="f"><input defaultValue={s.name} key={'n' + s.name} onBlur={e => e.target.value.trim() && e.target.value !== s.name && upd(s, { name: e.target.value.trim() })} />
          <input defaultValue={s.award || ''} key={'a' + s.award} placeholder="Award title" onBlur={e => e.target.value !== (s.award || '') && upd(s, { award: e.target.value })} /></div>
        <button onClick={() => setPv(s)}>Preview</button><button onClick={() => play(s.id)}>Play now</button><button className="warn" onClick={() => del(s)}>Delete</button>
      </div>)}
    {pv && <div className="modal" onClick={() => setPv(null)}><div className="mini big"><Stage st={{ ...st, nonce: 0 }} student={pv} /></div></div>}
  </section>
}

const stem = n => n.replace(/\.[^.]+$/, '').replace(/^0+(?=\d)/, '').trim().toLowerCase()
const base = p => p.split('/').pop()
function Import({ id, st, students, ops, flash }) {
  const [rows, setRows] = useState([]), [imgs, setImgs] = useState({}), [busy, setBusy] = useState('')
  const key = v => String(v ?? '').replace(/^0+(?=\d)/, '').trim().toLowerCase()
  const sheet = async f => {
    const wb = XLSX.read(await f.arrayBuffer()), j = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
    const g = (o, re) => { const k = Object.keys(o).find(k => re.test(k.toLowerCase().replace(/[^a-z]/g, ''))); return k ? o[k] : '' }
    setRows(j.map(o => ({ no: String(g(o, /^photo/)).trim(), name: String(g(o, /name/)).trim(), award: String(g(o, /award/)).trim() })))
  }
  const photos = async files => {
    const m = { ...imgs }, ok = /\.(jpe?g|png|webp)$/i
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) {
        const z = await JSZip.loadAsync(f)
        for (const e of Object.values(z.files)) if (!e.dir && ok.test(e.name) && !e.name.includes('__MACOSX')) {
          const b = await e.async('blob'), name = base(e.name), file = new File([b], name, { type: b.type || 'image/' + name.split('.').pop().toLowerCase().replace('jpg', 'jpeg') })
          m[stem(name)] = { file, url: URL.createObjectURL(file), name }
        }
      } else if (ok.test(f.name)) m[stem(f.name)] = { file: f, url: URL.createObjectURL(f), name: f.name }
    }
    setImgs(m)
  }
  const seen = {}
  const view = rows.map((r, i) => {
    const k = key(r.no); let s
    if (!r.name) s = 'Invalid'
    else if (k && seen[k]) s = 'Duplicate'
    else s = k && imgs[k] ? 'Matched' : 'Missing Photo'
    if (k) seen[k] = 1
    return { ...r, i, k, s }
  })
  const used = new Set(view.map(r => r.k))
  const unmatched = Object.keys(imgs).filter(k => !used.has(k))
  const valid = view.filter(r => r.s === 'Matched' || r.s === 'Missing Photo')
  const edit = (i, o) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...o } : r))
  const template = () => {
    const ws = XLSX.utils.aoa_to_sheet([['Photo No.', 'Student Name', 'Award Title'], [1, 'Ahmed Ali', 'Academic Excellence'], [2, 'Rahul Kumar', 'Best Performer']])
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Students'); XLSX.writeFile(wb, 'students-template.xlsx')
  }
  const run = async () => {
    let done = 0; const out = []
    try {
      for (let i = 0; i < valid.length; i += 4) await Promise.all(valid.slice(i, i + 4).map(async (r, j) => {
        const photo_url = r.s === 'Matched' ? await upload(id, imgs[r.k].file) : null
        out[i + j] = { photo_no: r.no, name: r.name, award: r.award || null, photo_url }; setBusy(`Uploading ${++done}/${valid.length}`)
      }))
      await ops.add(out)
      flash(`Imported ${out.length} students`); setRows([]); setImgs({})
    } catch (e) { flash('Import stopped: ' + e.message) }
    setBusy('')
  }
  const cnt = s => view.filter(r => r.s === s).length
  return <section>
    <h2>Bulk import</h2>
    <div className="row"><button onClick={template}>Download Excel template</button>
      <label className="btn">1. Excel / CSV<input hidden type="file" accept=".xlsx,.csv" onChange={e => e.target.files[0] && sheet(e.target.files[0])} /></label>
      <label className="btn">2. ZIP or photos<input hidden multiple type="file" accept=".zip,image/jpeg,image/png,image/webp" onChange={e => photos([...e.target.files])} /></label></div>
    <p className="muted">Photos are matched by file name to Photo No. (1.jpg → Photo No. 1). {Object.keys(imgs).length} photos loaded.</p>
    {rows.length > 0 && <>
      <p className="sum">Matched {cnt('Matched')} · Missing Photo {cnt('Missing Photo')} · Duplicate {cnt('Duplicate')} · Invalid {cnt('Invalid')} · Unmatched photos {unmatched.length}</p>
      <div className="tbl">{view.map(r => <div className={'irow ' + r.s.replace(' ', '')} key={r.i}>
        <div className="thumb sm">{imgs[r.k] ? <img src={imgs[r.k].url} alt="" /> : <span>–</span>}</div>
        <input className="no" value={r.no} onChange={e => edit(r.i, { no: e.target.value })} />
        <input value={r.name} placeholder="Name (required)" onChange={e => edit(r.i, { name: e.target.value })} />
        <input value={r.award} placeholder="Award" onChange={e => edit(r.i, { award: e.target.value })} />
        <span className="tag">{r.s}</span></div>)}
        {unmatched.map(k => <div className="irow Unmatched" key={k}><div className="thumb sm"><img src={imgs[k].url} alt="" /></div><span className="grow">{imgs[k].name}</span><span className="tag">Unmatched</span></div>)}
      </div>
      <button className="big pri" disabled={!valid.length || !!busy} onClick={run}>{busy || `Import ${valid.length} valid records`}</button>
      <p className="muted">Missing-photo records import without a photo; add one later in Students. Duplicates and invalid rows are skipped until fixed.</p></>}
    {students.length > 0 && !rows.length && <p className="muted">{students.length} students already in this event.</p>}
  </section>
}

function Queue({ st, q, byId, patch, play, students }) {
  const [drag, setDrag] = useState(null)
  const mv = (a, b) => patch(v => { const l = v.queue.filter(i => byId[i]); if (b < 0 || b >= l.length) return v; const [x] = l.splice(a, 1); l.splice(b, 0, x); return { ...v, queue: l } })
  const out = students.filter(s => !q.includes(s.id))
  return <section>
    <h2>Presentation queue</h2>
    {q.length === 0 && <p className="empty">Queue is empty. Add students below.</p>}
    {q.map((sid, i) => { const s = byId[sid]; return (
      <div key={sid} draggable onDragStart={() => setDrag(i)} onDragOver={e => e.preventDefault()} onDrop={() => drag !== null && mv(drag, i)}
        className={'qrow' + (sid === st.current && st.mode === 'show' ? ' live' : '') + (st.presented.includes(sid) ? ' done' : '')}>
        <span className="grip">⠿</span><div className="thumb sm">{s.photo_url ? <img src={s.photo_url} alt="" /> : <span>{s.name[0]}</span>}</div>
        <div className="grow"><b>{s.name}</b><small>{s.award}</small></div>
        {st.presented.includes(sid) && <span className="tag">Presented</span>}
        <button onClick={() => mv(i, i - 1)}>↑</button><button onClick={() => mv(i, i + 1)}>↓</button>
        <button onClick={() => mv(i, q.length - 1)}>Skip</button>
        <button className="pri" onClick={() => play(sid)}>Play</button>
        <button onClick={() => patch(v => ({ ...v, presented: v.presented.includes(sid) ? v.presented.filter(x => x !== sid) : [...v.presented, sid] }))}>Mark</button>
        <button className="warn" onClick={() => patch(v => ({ ...v, queue: v.queue.filter(x => x !== sid) }))}>Remove</button>
      </div>) })}
    {out.length > 0 && <><h3>Not in queue <button onClick={() => patch(v => ({ ...v, queue: [...q, ...out.map(s => s.id)] }))}>Add all</button></h3>
      {out.map(s => <div className="qrow" key={s.id}><div className="grow"><b>{s.name}</b><small>{s.award}</small></div><button onClick={() => patch(v => ({ ...v, queue: [...q, s.id] }))}>Add</button></div>)}</>}
  </section>
}

function Backgrounds({ id, st, setIn, flash }) {
  const b = st.bg, [busy, setBusy] = useState(false)
  const up = async f => { setBusy(true); try { setIn('bg', { url: await upload(id, f, 2560), type: f.type.startsWith('video') ? 'video' : 'image' }) } catch (e) { flash(e.message) } setBusy(false) }
  return <section><h2>Background</h2>
    <label className="btn">{busy ? 'Uploading…' : 'Upload image or MP4'}<input hidden type="file" accept="image/*,video/mp4" onChange={e => e.target.files[0] && up(e.target.files[0])} /></label>
    {b.url && <button className="warn" onClick={() => setIn('bg', { url: '' })}>Remove (use default)</button>}
    <div className="mini"><Stage st={st} student={null} /></div>
    <Range l="Scale" v={b.scale} min={1} max={3} step={0.05} on={v => setIn('bg', { scale: v })} />
    <Range l="Position X" v={b.x} min={0} max={100} on={v => setIn('bg', { x: v })} />
    <Range l="Position Y" v={b.y} min={0} max={100} on={v => setIn('bg', { y: v })} />
    <p className="muted">Videos play muted and looped. Files must be under 5 MB (Netlify limit), so compress videos first.</p></section>
}
const Range = ({ l, v, on, min = 0, max = 100, step = 1 }) => <label className="rng">{l}<input type="range" min={min} max={max} step={step} value={v} onChange={e => on(+e.target.value)} /><span>{v}</span></label>

function HoldingTab({ id, st, setIn, patch, flash, toHolding }) {
  const [d, setD] = useState(st.holding), up = async (f, k) => { try { const url = await upload(id, f, 2560); setD(x => k === 'logo' ? { ...x, logo: url } : { ...x, bg: url, bgType: f.type.startsWith('video') ? 'video' : 'image' }) } catch (e) { flash(e.message) } }
  return <section><h2>Holding screen</h2>
    <div className="mini"><div className="wrap"><div className="stage"><div className="layer defbg" /><Holding st={{ ...st, holding: d }} /></div></div></div>
    <div className="row"><input placeholder="Event name" value={d.title} onChange={e => setD({ ...d, title: e.target.value })} />
      <input placeholder="Subtitle" value={d.sub} onChange={e => setD({ ...d, sub: e.target.value })} /></div>
    <div className="row"><label className="btn">Logo<input hidden type="file" accept="image/*" onChange={e => e.target.files[0] && up(e.target.files[0], 'logo')} /></label>
      <label className="btn">Background<input hidden type="file" accept="image/*,video/mp4" onChange={e => e.target.files[0] && up(e.target.files[0], 'bg')} /></label>
      {d.logo && <button onClick={() => setD({ ...d, logo: '' })}>Remove logo</button>}{d.bg && <button onClick={() => setD({ ...d, bg: '' })}>Remove background</button>}</div>
    <Range l="Logo size" v={d.logoSize} min={4} max={40} on={v => setD({ ...d, logoSize: v })} />
    <div className="row"><button className="pri" onClick={() => { setIn('holding', d); flash('Applied') }}>Apply</button><button className="warn" onClick={() => { setIn('holding', d); toHolding() }}>Apply and show now</button></div></section>
}

function Settings({ id, st, setIn, set, leave, flash }) {
  const S = st.style, link = `${location.origin}/?event=${encodeURIComponent(id)}&view=present`
  return <section><h2>Settings</h2>
    <p>Event ID: <b>{id}</b> <button onClick={leave}>Switch event</button></p>
    <p>Presentation Screen link <button onClick={() => { navigator.clipboard?.writeText(link); flash('Link copied') }}>Copy</button><br /><a href={link} target="_blank" rel="noreferrer">{link}</a></p>
    <Range l="Auto play seconds" v={st.interval} min={2} max={60} on={v => set('interval', v)} />
    <Range l="Name size" v={S.nameSize} min={3} max={10} step={0.1} on={v => setIn('style', { nameSize: v })} />
    <Range l="Award size" v={S.awardSize} min={1} max={5} step={0.1} on={v => setIn('style', { awardSize: v })} />
    <Range l="Photo X" v={S.photoX} min={-20} max={20} on={v => setIn('style', { photoX: v })} />
    <Range l="Photo Y" v={S.photoY} min={-20} max={20} on={v => setIn('style', { photoY: v })} />
    <Range l="Text X" v={S.textX} min={-20} max={20} on={v => setIn('style', { textX: v })} />
    <Range l="Text Y" v={S.textY} min={-20} max={20} on={v => setIn('style', { textY: v })} />
    <div className="row"><label>Text colour <input type="color" value={S.color} onChange={e => setIn('style', { color: e.target.value })} /></label>
      <label>Accent <input type="color" value={S.accent} onChange={e => setIn('style', { accent: e.target.value })} /></label>
      <button onClick={() => setIn('style', { photoSide: S.photoSide === 'left' ? 'right' : 'left' })}>Photo on {S.photoSide} – switch</button></div></section>
}
