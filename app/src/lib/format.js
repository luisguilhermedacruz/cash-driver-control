// Funções de formatação e de data, usadas em todas as telas.

const TZ = 'America/Sao_Paulo'

// Dia (AAAA-MM-DD) no horário de São Paulo.
// Regra de negócio: o turno pertence ao dia em que COMEÇOU, no horário local do motorista.
export function localDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const money = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)

export function hoursLabel(seconds) {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${h}h${String(m).padStart(2, '0')}`
}

export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds))
  const h = String(Math.floor(s / 3600)).padStart(2, '0')
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const r = String(s % 60).padStart(2, '0')
  return `${h}:${m}:${r}`
}

export const timeLabel = (ts) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(ts))

// Data completa e plausível (AAAA-MM-DD, de 2000 em diante). Enquanto a pessoa digita,
// o campo de data passa por valores vazios ou tipo "0002-12-07": esses não valem.
export const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d >= '2000-01-01' && !Number.isNaN(Date.parse(d))

export function dayLabel(iso, opts = { weekday: 'long', day: 'numeric', month: 'long' }) {
  if (!isDate(iso)) return '…' // data incompleta: mostra reticências em vez de quebrar a tela
  const t = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', ...opts }).format(new Date(iso + 'T12:00:00Z'))
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// Converte "1.234,56" ou "1234.56" em número. Vazio vira null (vazio ≠ zero).
export function parseMoney(txt) {
  if (txt === null || txt === undefined) return null
  const s = String(txt).trim().replace(/[R$\s]/g, '')
  if (!s) return null
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  const n = Number(norm)
  return Number.isFinite(n) ? n : NaN
}

// "40 min" ou "1h20" (para pausas)
export function pauseLabel(seconds) {
  const m = Math.round(seconds / 60)
  return m < 60 ? `${m} min` : hoursLabel(seconds)
}

// Horário "HH:MM" (São Paulo) de um timestamp — para preencher <input type="time">.
export function timeInput(ts) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts))
  return `${p.find((x) => x.type === 'hour').value}:${p.find((x) => x.type === 'minute').value}`
}

// Junta dia (AAAA-MM-DD) + hora (HH:MM) de São Paulo num timestamp.
// O Brasil não tem horário de verão desde 2019, então o fuso é sempre -03:00.
export const toTs = (date, hhmm) => `${date}T${hhmm}:00-03:00`

// WhatsApp: guardamos só os números com DDD (11987654321) e mostramos (11) 98765-4321.
export const onlyDigits = (t) => (t || '').replace(/\D/g, '')
export function phoneLabel(d) {
  d = onlyDigits(d)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return d
}
// Formata enquanto digita: (11) 98765-4321
export function phoneMask(t) {
  const d = onlyDigits(t).slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}
export const phoneOk = (t) => /^[0-9]{10,11}$/.test(onlyDigits(t))
