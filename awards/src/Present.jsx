import { useEvent } from './lib.js'

export function Media({ url, type, scale = 1, x = 50, y = 50 }) {
  if (!url) return null
  const s = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${x}% ${y}%`, transform: `scale(${scale})` }
  return type === 'video' ? <video src={url} autoPlay muted loop playsInline style={s} /> : <img src={url} alt="" style={s} />
}

export function Holding({ st, on = true }) {
  const h = st.holding
  return (
    <div className="layer holding" style={{ opacity: on ? 1 : 0 }}>
      <Media url={h.bg} type={h.bgType} />
      <div className="veil" />
      <div className="hcenter">
        {h.logo && <img className="logo" src={h.logo} alt="" style={{ width: h.logoSize + 'cqw' }} />}
        <h1 style={{ fontSize: '5cqw' }}>{h.title}</h1>
        {h.sub && <p style={{ fontSize: '2cqw' }}>{h.sub}</p>}
      </div>
    </div>
  )
}

export function Stage({ st, student, children }) {
  const S = st.style
  return (
    <div className="stage" style={{ '--c': S.color, '--a': S.accent }}>
      <div className="layer defbg" />
      <Media {...st.bg} />
      <div className="veil" />
      {student && (
        <div key={student.id + ':' + st.nonce} className={'award' + (S.photoSide === 'right' ? ' r' : '')}>
          <div className="ph" style={{ transform: `translate(${S.photoX}cqw,${S.photoY}cqh)` }}>
            {student.photo_url ? <img src={student.photo_url} alt="" /> : <span>{student.name?.[0]}</span>}
          </div>
          <div className="tx" style={{ transform: `translate(${S.textX}cqw,${S.textY}cqh)` }}>
            {student.award && <p className="aw" style={{ fontSize: S.awardSize + 'cqw' }}>{student.award}</p>}
            <h1 style={{ fontSize: S.nameSize + 'cqw' }}>{student.name}</h1>
            {student.subtitle && <p className="sub" style={{ fontSize: S.awardSize * 0.75 + 'cqw' }}>{student.subtitle}</p>}
          </div>
        </div>
      )}
      {children}
    </div>
  )
}

export default function Present({ id }) {
  const { st, students, conn } = useEvent(id, true)
  if (!st) return <div className="wrap"><div className="stage" /></div>
  const s = students.find(x => x.id === st.current)
  const show = st.mode === 'show' && s
  return (
    <div className="wrap">
      <Stage st={st} student={show ? s : null}>
        <Holding st={st} on={!show} />
        {conn !== 'live' && <i className="dot" />}
      </Stage>
    </div>
  )
}
