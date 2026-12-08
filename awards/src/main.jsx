import React from 'react'
import { createRoot } from 'react-dom/client'
import Control from './Control.jsx'
import Present from './Present.jsx'
import './styles.css'
const p = new URLSearchParams(location.search)
const id = p.get('event')
createRoot(document.getElementById('root')).render(
  p.get('view') === 'present' && id ? <Present id={id} /> : <Control initialId={id} />)
