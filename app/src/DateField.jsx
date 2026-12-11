import { useEffect, useRef, useState } from 'react'
import { isDate } from './lib/format'
import { Icon } from './ui'

// Campo de data SEMPRE no padrão brasileiro (dd/mm/aaaa).
// Por que não usar <input type="date">? O formato dele segue o idioma do navegador:
// num Chrome em inglês ele mostra mm/dd/yyyy, e o site não consegue mudar isso.
// Aqui a pessoa digita só os números (as barras entram sozinhas) ou escolhe no calendário.
// Por fora, o campo continua trabalhando com AAAA-MM-DD, o formato do banco.
const toBR = (iso) => (isDate(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
const mask = (digits) => [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/')

export default function DateField({ label, value, onChange, max }) {
  const [text, setText] = useState(toBR(value))
  const [bad, setBad] = useState('')
  const picker = useRef(null)

  // Se a data mudar por fora (ex.: escolhida no calendário), atualiza o texto.
  useEffect(() => { if (isDate(value)) setText(toBR(value)) }, [value])

  function type(raw) {
    const d = raw.replace(/\D/g, '').slice(0, 8)
    setText(mask(d))
    setBad('')
    if (d.length < 8) { onChange(''); return } // ainda digitando
    const iso = `${d.slice(4, 8)}-${d.slice(2, 4)}-${d.slice(0, 2)}`
    // 31/02 "vira" 03/03 no JavaScript: conferindo a volta, só aceita dia que existe de verdade.
    const real = isDate(iso) && new Date(iso + 'T12:00:00Z').toISOString().slice(0, 10) === iso
    if (!real) { setBad('Essa data não existe.'); onChange(''); return }
    if (max && iso > max) { setBad('A data não pode ser no futuro.'); onChange(''); return }
    onChange(iso)
  }

  function openCalendar() {
    const el = picker.current
    if (!el) return
    try { el.showPicker() } catch { el.focus(); el.click() }
  }

  return (
    <label className="field">
      <span>{label}</span>
      <div className="date-input">
        <input inputMode="numeric" placeholder="dd/mm/aaaa" value={text} onChange={(e) => type(e.target.value)} maxLength={10} />
        <button type="button" className="icon-btn" aria-label="Abrir calendário" onClick={openCalendar}><Icon name="calendar" size={20} /></button>
        {/* Calendário do próprio aparelho, escondido: só serve para escolher clicando. */}
        <input ref={picker} type="date" className="date-hidden" tabIndex={-1} aria-hidden="true" max={max}
          value={isDate(value) ? value : ''} onChange={(e) => { setBad(''); onChange(e.target.value) }} />
      </div>
      {bad && <span className="field-error">{bad}</span>}
    </label>
  )
}
