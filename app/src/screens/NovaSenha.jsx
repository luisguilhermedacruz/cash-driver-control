import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { Logo, ErrorMsg } from '../ui'

// Aparece quando a pessoa abre o link de "Esqueci minha senha" do e-mail.
// Nesse momento o Supabase já a deixou logada só para trocar a senha (updateUser).
export default function NovaSenha({ onDone }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e) {
    e.preventDefault()
    if (password.length < 6) { setError('A senha precisa ter pelo menos 6 caracteres.'); return }
    if (password !== confirm) { setError('As duas senhas não são iguais.'); return }
    setBusy(true); setError('')
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  return (
    <main className="page">
      <div className="row-8"><Logo size={32} /><span className="muted small">Recuperar acesso</span></div>
      <div className="stack-8">
        <h1>Crie uma nova senha</h1>
        <p className="muted">Escolha uma senha que você vai lembrar. Depois é só usar ela para entrar.</p>
      </div>
      <form className="stack-12 grow" onSubmit={save}>
        <label className="field"><span>Nova senha</span>
          <input type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="field"><span>Repita a nova senha</span>
          <input type="password" autoComplete="new-password" minLength={6} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        <ErrorMsg error={error} />
        <div className="grow" />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
      </form>
    </main>
  )
}
