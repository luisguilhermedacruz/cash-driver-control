import { useState } from 'react'
import { LEGAL } from './legal'
import { Logo } from './ui'

// Aviso de boas-vindas da fase de testes. Aparece UMA vez por aparelho:
// quando a pessoa toca no botão, guardamos uma marca no navegador (localStorage).
// Mudou o texto e quer mostrar de novo pra todo mundo? Troque o "v1" da chave por "v2".
const KEY = 'qf_boas_vindas_v1'

function alreadySeen() {
  try { return localStorage.getItem(KEY) === '1' } catch { return false }
}

export default function Welcome() {
  const [open, setOpen] = useState(() => !alreadySeen())
  if (!open) return null

  const close = () => {
    try { localStorage.setItem(KEY, '1') } catch { /* navegador sem armazenamento: só fecha */ }
    setOpen(false)
  }
  const ideia = `mailto:${LEGAL.contato}?subject=${encodeURIComponent('Sugestão para o QuantoFez')}`

  return (
    <div className="overlay overlay-center" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div className="welcome">
        <Logo size={48} />
        <span className="welcome-tag">Fase de testes</span>
        <h2 id="welcome-title" className="welcome-title">O QuantoFez está <span className="brand-accent">grátis</span>!</h2>
        <p>Aproveite para lançar seus turnos, ganhos e despesas e descobrir <strong>quanto você faz de verdade por hora</strong>.</p>
        <p className="muted">Em breve vamos lançar os planos. Fica tranquilo: nada de valores absurdos, vão ser preços justos, pensados pra quem está na rua todo dia.</p>
        <p className="muted">Teve uma ideia ou achou algo estranho? Conta pra gente. Sua sugestão ajuda a construir o app.</p>
        <button className="btn btn-primary" onClick={close}>Bora começar</button>
        <a className="link-btn" href={ideia}>Mandar uma sugestão</a>
      </div>
    </div>
  )
}
