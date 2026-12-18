'use client'

// Página de obrigado (configure na Absolen como página de redirecionamento pós-compra).
// No mesmo aparelho do quiz, espera a confirmação do pagamento e abre o certificado sozinha.
import { useEffect, useState } from 'react'
import { CONFIG } from '@/lib/config'

export default function Obrigado() {
  const [situacao, setSituacao] = useState<'esperando' | 'sem_lead' | 'demorou'>('esperando')

  useEffect(() => {
    let lead = ''
    try { lead = localStorage.getItem('dna_lead') || '' } catch {}
    if (!lead) { setSituacao('sem_lead'); return }

    let tentativas = 0
    const timer = setInterval(async () => {
      tentativas++
      try {
        const r = await fetch(`/api/lead/${lead}`, { cache: 'no-store' })
        const j = await r.json()
        if (j.entrega) {
          clearInterval(timer)
          window.location.href = `/certificado/${j.entrega}`
          return
        }
      } catch {}
      if (tentativas >= 40) { clearInterval(timer); setSituacao('demorou') } // ~2 minutos
    }, 3000)
    return () => clearInterval(timer)
  }, [])

  return (
    <main className="pagina">
      <h1 className="logo">DNA<span>TRICOLOR</span></h1>
      <p className="selo">OBRIGADO PELA COMPRA 💙❤️</p>
      {situacao === 'esperando' && (
        <>
          <h2 className="pergunta">Confirmando seu pagamento...</h2>
          <p className="texto">Assim que o pagamento for aprovado, seu certificado abre aqui automaticamente. Não feche esta página.</p>
          <p className="texto" style={{ fontSize: 14 }}>
            Pagou em outro aparelho? <a className="link" href="/meu-certificado">Acesse seu certificado por aqui</a>
          </p>
        </>
      )}
      {situacao !== 'esperando' && (
        <>
          <h2 className="pergunta">Pagamento feito? Acesse seu certificado agora!</h2>
          <p className="texto">
            Assim que o pagamento for aprovado, seu certificado já fica disponível. É só entrar com o e-mail
            e os 4 últimos números do celular usados na compra. Também enviamos o link para o seu e-mail.
          </p>
          <a className="botao" href="/meu-certificado">ACESSAR MEU CERTIFICADO →</a>
        </>
      )}
      <p className="texto" style={{ marginTop: 18 }}>
        Não conseguiu? Envie um e-mail para{' '}
        <a className="link" href={`mailto:${CONFIG.emailSuporte}`}>{CONFIG.emailSuporte}</a>{' '}
        com o e-mail usado na compra que a gente te ajuda.
      </p>
    </main>
  )
}