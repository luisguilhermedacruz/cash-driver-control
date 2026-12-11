import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { onlyDigits, phoneMask, phoneOk } from '../lib/format'
import { Logo, ErrorMsg } from '../ui'

// Pede o WhatsApp de quem ainda não informou (contas novas e as antigas também).
// Por quê: é por ele que falamos com o motorista sobre a conta, suporte e planos.
export default function Whatsapp({ profile, onDone }) {
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e) {
    e.preventDefault()
    if (!phoneOk(phone)) { setError('Digite o número com DDD, ex.: (11) 98765-4321'); return }
    setBusy(true); setError('')
    const { error } = await supabase.from('profiles').update({ whatsapp: onlyDigits(phone) }).eq('id', profile.id)
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  return (
    <main className="page">
      <div className="row-8"><Logo size={32} /><span className="muted small">Complete seu cadastro</span></div>
      <div className="stack-8">
        <h1>Qual o seu WhatsApp?</h1>
        <p className="muted">É por ele que vamos falar com você sobre sua conta, suporte e os planos do QuantoFez. Nada de spam.</p>
      </div>
      <form className="stack-16 grow" onSubmit={save}>
        <label className="field">
          <span>WhatsApp com DDD</span>
          <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(11) 98765-4321"
            value={phone} onChange={(e) => setPhone(phoneMask(e.target.value))} />
        </label>
        <ErrorMsg error={error} />
        <div className="grow" />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Continuar'}</button>
      </form>
    </main>
  )
}
