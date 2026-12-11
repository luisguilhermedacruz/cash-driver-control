import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { localDate, addDays, money, dayLabel, parseMoney, phoneLabel } from '../lib/format'
import { Logo, ErrorMsg, Icon } from '../ui'

// Painel do gestor (quantofez.com.br/admin).
// Ele NÃO lê as tabelas dos motoristas: chama funções do banco (admin_users, admin_payments…)
// que primeiro conferem se quem está logado é admin. Só mostra conta e uso, nunca ganhos e despesas.

const PLANS = { free: 'Grátis', standard: 'Standard', premium: 'Premium' }
const METHODS = [['pix', 'Pix'], ['dinheiro', 'Dinheiro'], ['cartao', 'Cartão'], ['outro', 'Outro']]
const FILTERS = [['todos', 'Todos'], ['vencendo', 'Vencem em 7 dias'], ['vencidos', 'Vencidos'], ['pagantes', 'Pagantes'], ['free', 'Grátis']]
const short = (iso) => (iso ? dayLabel(String(iso).slice(0, 10), { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—')
const lastUse = (ts) => (ts ? dayLabel(localDate(new Date(ts)), { day: '2-digit', month: '2-digit' }) : 'nunca')

// Situação calculada na hora a partir do vencimento (por isso nunca fica desatualizada).
function status(u, today) {
  if (u.plan === 'free') return { key: 'free', label: 'Grátis' }
  if (!u.paid_until) return { key: 'vencido', label: 'Sem pagamento' }
  if (u.paid_until < today) return { key: 'vencido', label: `Vencido desde ${short(u.paid_until)}` }
  if (u.paid_until <= addDays(today, 7)) return { key: 'vencendo', label: `Vence ${short(u.paid_until)}` }
  return { key: 'emdia', label: `Em dia até ${short(u.paid_until)}` }
}

export default function Admin({ session }) {
  const [allowed, setAllowed] = useState(null) // null = conferindo
  const [users, setUsers] = useState([])
  const [payments, setPayments] = useState([])
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('todos')
  const [search, setSearch] = useState('')
  const [paying, setPaying] = useState(null) // usuário no formulário de pagamento
  const [freeing, setFreeing] = useState(null) // usuário a voltar para o grátis
  const today = localDate()
  const monthStart = today.slice(0, 8) + '01'

  const load = useCallback(async () => {
    setError('')
    const [u, p] = await Promise.all([
      supabase.rpc('admin_users'),
      supabase.rpc('admin_payments', { p_from: monthStart, p_to: today }),
    ])
    if (u.error || p.error) { setError((u.error || p.error).message); return }
    setUsers(u.data); setPayments(p.data)
  }, [monthStart, today])

  useEffect(() => {
    supabase.rpc('is_admin').then(({ data, error }) => {
      const ok = !error && data === true
      setAllowed(ok)
      if (ok) load()
    })
  }, [load])

  const rows = useMemo(() => users.map((u) => ({ ...u, st: status(u, today) })), [users, today])
  const k = useMemo(() => {
    const paid = rows.filter((r) => r.plan !== 'free')
    return {
      total: rows.length,
      pagantes: paid.filter((r) => r.st.key !== 'vencido').length,
      free: rows.filter((r) => r.plan === 'free').length,
      ativos: rows.filter((r) => Number(r.shifts_30d) > 0).length,
      previsto: paid.filter((r) => r.st.key !== 'vencido').reduce((s, r) => s + Number(r.price || 0), 0),
      recebido: payments.reduce((s, p) => s + Number(p.amount), 0),
      vencendo: rows.filter((r) => r.st.key === 'vencendo').length,
      vencidos: rows.filter((r) => r.st.key === 'vencido').length,
    }
  }, [rows, payments])

  const q = search.trim().toLowerCase()
  const visible = rows.filter((r) => {
    if (filter === 'vencendo' && r.st.key !== 'vencendo') return false
    if (filter === 'vencidos' && r.st.key !== 'vencido') return false
    if (filter === 'pagantes' && r.plan === 'free') return false
    if (filter === 'free' && r.plan !== 'free') return false
    if (q && !`${r.full_name || ''} ${r.email} ${r.whatsapp || ''}`.toLowerCase().includes(q)) return false
    return true
  })

  const logout = () => supabase.auth.signOut().then(() => { window.location.href = '/admin' })

  if (allowed === null) return <div className="center-page"><p className="muted">Conferindo acesso…</p></div>
  if (!allowed) {
    return (
      <main className="page">
        <div className="row-8"><Logo size={32} /><span className="strong">Painel do gestor</span></div>
        <h1>Acesso restrito</h1>
        <p className="muted">A conta {session.user.email} não tem acesso ao painel. Entre com a conta de gestor.</p>
        <button className="btn btn-secondary" onClick={logout}>Sair e entrar com outra conta</button>
        <a className="link-btn" href="/">Ir para o app</a>
      </main>
    )
  }

  return (
    <div className="admin">
      <header className="admin-top">
        <span className="brand"><Logo size={28} /><span>Quanto<span className="brand-accent">Fez</span></span><span className="pill-admin">Admin</span></span>
        <div className="row-8">
          <button className="icon-btn" onClick={load} aria-label="Atualizar"><Icon name="refresh" size={18} /></button>
          <button className="btn btn-secondary btn-small" onClick={logout}><Icon name="out" size={18} /> Sair</button>
        </div>
      </header>

      <ErrorMsg error={error} />

      <section className="kpis">
        <Kpi label="Usuários" value={k.total} sub={`${k.ativos} ativos nos últimos 30 dias`} />
        <Kpi label="Pagantes em dia" value={k.pagantes} sub={`${k.free} no grátis`} />
        <Kpi label="Receita mensal prevista" value={money(k.previsto)} sub="soma dos planos em dia" />
        <Kpi label="Recebido no mês" value={money(k.recebido)} sub={`${payments.length} pagamentos`} />
        <Kpi label="Vencem em 7 dias" value={k.vencendo} tone={k.vencendo ? 'warn' : ''} onClick={() => setFilter('vencendo')} />
        <Kpi label="Vencidos" value={k.vencidos} tone={k.vencidos ? 'bad' : ''} onClick={() => setFilter('vencidos')} />
      </section>

      <section className="admin-tools">
        <div className="chips">
          {FILTERS.map(([key, label]) => (
            <button key={key} className={filter === key ? 'chip chip-on' : 'chip'} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
        <input className="admin-search" placeholder="Buscar por nome, e-mail ou WhatsApp" value={search} onChange={(e) => setSearch(e.target.value)} />
      </section>

      <section className="admin-list">
        {visible.length === 0 && <p className="muted">Ninguém nesse filtro.</p>}
        {visible.map((u) => (
          <article key={u.id} className="card admin-user">
            <div className="row-between">
              <div className="stack-2">
                <span className="strong">{u.full_name || u.email.split('@')[0]}</span>
                <span className="muted small">{u.email}</span>
              </div>
              <span className={`plan-badge plan-${u.plan}`}>{PLANS[u.plan]}</span>
            </div>
            <div className={`st st-${u.st.key}`}>{u.st.label}{u.plan !== 'free' && u.price ? ` · ${money(u.price)}/mês` : ''}</div>
            <div className="admin-facts muted small">
              <span>WhatsApp: {u.whatsapp ? phoneLabel(u.whatsapp) : 'não informado'}</span>
              <span>Cadastro: {short(u.created_at)}</span>
              <span>Último uso: {lastUse(u.last_activity)}</span>
              <span>Turnos: {u.shifts_30d} em 30 dias · {u.shifts_count} no total</span>
            </div>
            {u.notes && <p className="muted small">Obs.: {u.notes}</p>}
            <div className="admin-actions">
              <button className="btn btn-primary btn-small" onClick={() => setPaying(u)}><Icon name="plus" size={18} /> Registrar pagamento</button>
              {u.whatsapp && (
                <a className="btn btn-secondary btn-small" target="_blank" rel="noreferrer" href={waLink(u)}>WhatsApp</a>
              )}
              {u.plan !== 'free' && <button className="btn btn-secondary btn-small" onClick={() => setFreeing(u)}>Voltar pro grátis</button>}
            </div>
          </article>
        ))}
      </section>

      {paying && <PaymentSheet user={paying} today={today} onClose={() => setPaying(null)} onDone={() => { setPaying(null); load() }} />}
      {freeing && <FreeSheet user={freeing} onClose={() => setFreeing(null)} onDone={() => { setFreeing(null); load() }} />}
    </div>
  )
}

function Kpi({ label, value, sub, tone, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`card kpi ${tone ? 'kpi-' + tone : ''}`} onClick={onClick}>
      <span className="muted small">{label}</span>
      <span className="kpi-value">{value}</span>
      {sub && <span className="muted small">{sub}</span>}
    </Tag>
  )
}

// Mensagem pronta para o WhatsApp, de acordo com a situação do motorista.
function waLink(u) {
  const nome = (u.full_name || '').split(' ')[0] || 'tudo bem'
  let msg = `Oi, ${nome}! Aqui é do QuantoFez.`
  if (u.st.key === 'vencendo') msg += ` Passando pra lembrar que seu plano ${PLANS[u.plan]} vence em ${short(u.paid_until)}. Quer que eu te mande a chave Pix?`
  else if (u.st.key === 'vencido') msg += ` Seu plano ${PLANS[u.plan]} está com o pagamento em aberto. Quer que eu te mande a chave Pix pra regularizar?`
  return `https://wa.me/55${u.whatsapp}?text=${encodeURIComponent(msg)}`
}

function PaymentSheet({ user, today, onClose, onDone }) {
  const [plan, setPlan] = useState(user.plan === 'premium' ? 'premium' : 'standard')
  const [amount, setAmount] = useState(user.price ? Number(user.price).toFixed(2).replace('.', ',') : '')
  const [months, setMonths] = useState(1)
  const [method, setMethod] = useState('pix')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Prévia do novo vencimento (mesma regra da função do banco).
  const base = user.paid_until && user.paid_until > today ? user.paid_until : today
  const d = new Date(base + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + Number(months))
  const nextDue = d.toISOString().slice(0, 10)

  async function save(e) {
    e.preventDefault()
    const v = parseMoney(amount)
    if (!v || Number.isNaN(v) || v <= 0) { setError('Digite o valor recebido, ex.: 19,90'); return }
    setBusy(true); setError('')
    const { error } = await supabase.rpc('admin_register_payment', {
      p_user: user.id, p_plan: plan, p_amount: v, p_months: Number(months), p_method: method, p_note: note.trim() || null,
    })
    if (error) { setError(error.message); setBusy(false) } else onDone()
  }

  return (
    <div className="overlay overlay-sheet" onClick={onClose}>
      <form className="sheet stack-12" onClick={(e) => e.stopPropagation()} onSubmit={save} role="dialog" aria-modal="true">
        <span className="strong big">Registrar pagamento</span>
        <span className="muted small">{user.full_name || user.email}</span>
        <div className="segmented">
          {['standard', 'premium'].map((p) => (
            <button type="button" key={p} className={plan === p ? 'seg seg-on' : 'seg'} aria-pressed={plan === p} onClick={() => setPlan(p)}>{PLANS[p]}</button>
          ))}
        </div>
        <div className="grid-2">
          <label className="field"><span>Valor recebido</span>
            <div className="money-input"><span>R$</span><input inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          </label>
          <label className="field"><span>Meses pagos</span>
            <select value={months} onChange={(e) => setMonths(e.target.value)}>
              {[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} {m === 1 ? 'mês' : 'meses'}</option>)}
            </select>
          </label>
        </div>
        <div className="chips">
          {METHODS.map(([k, l]) => <button type="button" key={k} className={method === k ? 'chip chip-on' : 'chip'} aria-pressed={method === k} onClick={() => setMethod(k)}>{l}</button>)}
        </div>
        <label className="field"><span>Observação (opcional)</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <p className="info small">Novo vencimento: <strong>{short(nextDue)}</strong></p>
        <ErrorMsg error={error} />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Confirmar pagamento'}</button>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
      </form>
    </div>
  )
}

function FreeSheet({ user, onClose, onDone }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setBusy(true)
    const { error } = await supabase.rpc('admin_set_free', { p_user: user.id, p_note: note.trim() || null })
    if (error) { setError(error.message); setBusy(false) } else onDone()
  }
  return (
    <div className="overlay overlay-sheet" onClick={onClose}>
      <div className="sheet stack-12" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <span className="strong big">Voltar pro grátis?</span>
        <p className="muted small">{user.full_name || user.email} sai do {PLANS[user.plan]} e perde os recursos pagos. Os dados lançados continuam guardados.</p>
        <label className="field"><span>Motivo (opcional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex.: não renovou" /></label>
        <ErrorMsg error={error} />
        <button className="btn btn-danger" disabled={busy} onClick={confirm}>Sim, voltar pro grátis</button>
        <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
      </div>
    </div>
  )
}
