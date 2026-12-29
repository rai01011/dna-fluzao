'use client'

// "Faça mais um certificado": oferta que aparece na área do cliente, abaixo do certificado pronto.
// A pessoa digita o nome, escolhe o modelo, vê a prévia e vai pro checkout com desconto.
// O link do checkout com desconto vem do servidor (/api/entrega/[token]/mais-um), só pra quem já comprou.
// Liga e desliga em lib/config.ts (maisUm.ativo). Desligado, só aparece com ?teste=1 no endereço.
import { useEffect, useState } from 'react'
import { CONFIG } from '@/lib/config'
import { MODELOS } from '@/lib/modelos'
import { nomeValido } from '@/lib/formatos'
import { urlPrevia } from '@/lib/rastreio'

export default function MaisUm({ token }: { token: string }) {
  const [visivel, setVisivel] = useState(CONFIG.maisUm.ativo)
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [nomePrevia, setNomePrevia] = useState('')
  const [modelo, setModelo] = useState(MODELOS[0].id)
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('teste') === '1') setVisivel(true)
    // voltou do checkout pelo botão do navegador: libera o botão de novo
    const voltou = () => setIndo(false)
    window.addEventListener('pageshow', voltou)
    return () => window.removeEventListener('pageshow', voltou)
  }, [])

  // a prévia só atualiza quando a pessoa para de digitar
  useEffect(() => {
    const t = setTimeout(() => setNomePrevia(nome.trim()), 700)
    return () => clearTimeout(t)
  }, [nome])

  async function pagar() {
    if (indo) return
    if (!nomeValido(nome)) { setErro('Digite o nome que vai no certificado.'); return }
    setErro('')
    setIndo(true)
    try {
      const r = await fetch(`/api/entrega/${token}/mais-um`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome, modelo }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.url) throw new Error(j.erro || 'Não deu certo agora. Tente de novo.')
      // a página /obrigado espera por este pedido (e não pelo primeiro)
      try { localStorage.setItem('dna_lead', j.lead) } catch {}
      window.location.href = j.url
    } catch (e) {
      setErro((e as Error).message || 'Não deu certo agora. Tente de novo.')
      setIndo(false)
    }
  }

  if (!visivel) return null

  return (
    <section className="cartao" id="mais-um" style={{ marginTop: 28 }}>
      <p style={{ textAlign: 'center', fontWeight: 900, fontSize: 21, lineHeight: 1.25, margin: '0 0 8px' }}>
        🎁 Conhece outro {CONFIG.maisUm.torcedor} raiz?
      </p>
      <p style={{ textAlign: 'center', fontSize: 15, lineHeight: 1.5, margin: '0 0 12px' }}>
        Faça mais um certificado no nome do pai, do filho, do marido ou daquele amigo. Como você já é cliente, sai mais barato.
      </p>
      <p style={{ textAlign: 'center', margin: '0 0 16px', fontSize: 15, fontWeight: 700 }}>
        De <s>{CONFIG.preco}</s> por <strong style={{ fontSize: 28, fontWeight: 900, color: '#15803d', whiteSpace: 'nowrap' }}>{CONFIG.maisUm.preco}</strong>
      </p>

      {!aberto ? (
        <button className="botao" onClick={() => setAberto(true)}>FAZER MAIS UM CERTIFICADO</button>
      ) : (
        <>
          <label htmlFor="nome-mais-um">Nome que vai no novo certificado</label>
          <input id="nome-mais-um" value={nome} maxLength={50} autoComplete="off" placeholder="Ex.: João da Silva" onChange={(e) => { setNome(e.target.value); setErro('') }} />
          <label>Escolha o modelo</label>
          <div className="miniaturas">
            {MODELOS.map((m) => (
              <button key={m.id} type="button" className={modelo === m.id ? 'marcado' : ''} aria-pressed={modelo === m.id} onClick={() => setModelo(m.id)}>
                <img src={urlPrevia(m.id, nomePrevia)} alt={m.nome} loading="lazy" />
                <span>{m.numero} · {m.nome}</span>
              </button>
            ))}
          </div>
          <label style={{ marginTop: 18 }}>Prévia</label>
          <img src={urlPrevia(modelo, nomePrevia)} alt="Prévia do novo certificado" style={{ width: '100%', borderRadius: 8, marginBottom: 14 }} />
          {erro && <p role="alert" style={{ color: '#b91c1c', fontWeight: 800, fontSize: 15, margin: '0 0 12px', textAlign: 'center' }}>{erro}</p>}
          <button className="botao" disabled={indo} onClick={pagar}>
            {indo ? 'ABRINDO O PAGAMENTO...' : `PAGAR ${CONFIG.maisUm.preco} E RECEBER`}
          </button>
          <p style={{ textAlign: 'center', fontSize: 13, lineHeight: 1.45, margin: '14px 0 0' }}>
            O certificado novo chega no e-mail e fica junto com os seus na área do torcedor.
          </p>
        </>
      )}
    </section>
  )
}
