'use client'

// Acesso direto ao certificado, sem depender do e-mail.
// Trava: e-mail da compra + 4 últimos números do celular informado no pagamento.
// Erros aparecem num quadro (o que deu errado em vermelho, como corrigir em verde).
// Se o celular não bate, o cliente pede o acesso no próprio e-mail (resolve sem suporte).
// O WhatsApp fica escondido: só aparece depois de 3 tentativas que não deram certo
// (ou na hora, se a compra foi reembolsada ou bloqueou por tentativas).
import { useEffect, useState } from 'react'
import { CONFIG } from '@/lib/config'

type Quadro = {
  titulo: string
  erro: string
  correcao: string
  campo?: 'email' | 'digitos' | 'nome1' | 'cpf4'
  suporte?: boolean
  mandarEmail?: boolean
}

const CHAVE_FALHAS = 'dna-falhas-acesso'

export default function MeuCertificado() {
  const [email, setEmail] = useState('')
  const [digitos, setDigitos] = useState('')
  const [links, setLinks] = useState<string[]>([])
  const [nomes, setNomes] = useState<string[]>([])
  const [enviando, setEnviando] = useState(false)
  const [falhas, setFalhas] = useState(0)
  const [quadro, setQuadro] = useState<Quadro | null>(null)
  const [enviadoPara, setEnviadoPara] = useState('')
  const [mandando, setMandando] = useState(false)
  const [modo, setModo] = useState<'cpf' | 'email'>('cpf')
  const [nome1, setNome1] = useState('')
  const [cpf4, setCpf4] = useState('')

  useEffect(() => {
    (window as unknown as { __siteCarregou?: boolean }).__siteCarregou = true
    try { setFalhas(Number(localStorage.getItem(CHAVE_FALHAS)) || 0) } catch {}
  }, [])

  const LIMITE_ZAP = 3
  const liberado = falhas >= LIMITE_ZAP
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const digitosOk = digitos.length === 4
  const linkZap = `https://wa.me/${CONFIG.whatsappSuporte}?text=${encodeURIComponent(`Olá! Comprei o certificado do ${CONFIG.nomeOferta} e preciso de ajuda para acessar.${email ? ` Meu e-mail da compra é ${email.trim()}.` : ''}${digitos ? ` Os 4 últimos números do meu celular: ${digitos}.` : ''}`)}`

  function avisar(tipo: string, msg: string) {
    try { (window as unknown as { __avisarErro?: (t: string, m: string) => void }).__avisarErro?.(tipo, msg) } catch {}
  }

  function contarFalha(liberarDeVez = false) {
    const n = liberarDeVez ? Math.max(LIMITE_ZAP, falhas + 1) : falhas + 1
    setFalhas(n)
    try { localStorage.setItem(CHAVE_FALHAS, String(n)) } catch {}
    return n
  }

  function irParaCampo(campo?: 'email' | 'digitos' | 'nome1' | 'cpf4') {
    setQuadro(null)
    if (!campo) return
    setTimeout(() => {
      const el = document.getElementById(campo) as HTMLInputElement | null
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus()
      el?.select()
    }, 150)
  }

  async function acessar() {
    if (enviando) return
    if (modo === 'cpf') return acessarCpf()
    // Conferência antes de mandar (não conta como tentativa)
    if (!email.trim()) {
      setQuadro({ titulo: 'Falta o e-mail', erro: 'Você não digitou o e-mail.', correcao: 'Digite o e-mail que você usou na hora do pagamento. Ex.: seunome@gmail.com', campo: 'email' })
      return
    }
    if (!emailOk) {
      setQuadro({ titulo: 'E-mail incompleto', erro: `"${email.trim()}" não é um e-mail completo.`, correcao: 'Digite o e-mail inteiro, com @ e o final. Ex.: seunome@gmail.com ou seunome@hotmail.com', campo: 'email' })
      return
    }
    if (!digitosOk) {
      setQuadro({ titulo: 'Faltam os números', erro: digitos ? `Você digitou só ${digitos.length} número(s).` : 'Você não digitou os números do celular.', correcao: 'Digite os 4 ÚLTIMOS números do celular que você colocou no pagamento. Ex.: se o número é (21) 99876-5432, digite 5432.', campo: 'digitos' })
      return
    }

    setEnviando(true)
    try {
      const r = await fetch('/api/acessar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, digitos }),
      })
      const j = await r.json().catch(() => ({ erro: `Erro ${r.status}.` }))
      if (r.ok && j.links?.length) {
        try { localStorage.removeItem(CHAVE_FALHAS) } catch {}
        if (j.links.length === 1) {
          window.location.href = j.links[0]
          return
        }
        setNomes(j.nomes || [])
        setLinks(j.links)
        return
      }

      const codigo = String(j.codigo || '')
      const deVez = codigo === 'reembolsado' || codigo === 'muitas_tentativas'
      const n = contarFalha(deVez)
      const suporte = deVez || n >= LIMITE_ZAP

      if (codigo === 'email_nao_encontrado') {
        setQuadro({
          titulo: 'E-mail não encontrado',
          erro: `Não achamos nenhuma compra com o e-mail ${email.trim()}.`,
          correcao: suporte
            ? 'Você já tentou de novo e não deu certo. Fale com o nosso suporte no WhatsApp que a gente libera pra você rapidinho.'
            : 'Digite o MESMO e-mail que você usou no pagamento. Confira se não tem letra trocada ou faltando e se o final está certo (ex.: @gmail.com, @hotmail.com).',
          campo: 'email',
          suporte,
        })
      } else if (codigo === 'celular_nao_bate') {
        setQuadro({
          titulo: 'Números do celular não batem',
          erro: `Achamos sua compra, mas o final ${digitos} não é do celular usado no pagamento.`,
          correcao: 'Toque no botão verde abaixo: a gente manda o link do seu certificado agora no seu e-mail, sem precisar do celular.',
          campo: 'digitos',
          mandarEmail: true,
          suporte,
        })
      } else if (codigo === 'reembolsado') {
        setQuadro({ titulo: 'Compra cancelada', erro: 'Essa compra aparece como cancelada ou reembolsada.', correcao: 'Se você acha que é um engano, fale com o nosso suporte no WhatsApp.', suporte: true })
      } else if (codigo === 'muitas_tentativas') {
        setQuadro({ titulo: 'Muitas tentativas', erro: 'Foram muitas tentativas erradas seguidas e o acesso ficou pausado por 30 minutos.', correcao: 'Fale com o nosso suporte no WhatsApp que a gente libera pra você.', suporte: true })
      } else {
        setQuadro({ titulo: 'Não deu certo', erro: j.erro || 'Não foi possível acessar agora.', correcao: suporte ? 'Fale com o nosso suporte no WhatsApp.' : 'Confira sua internet e toque em ACESSAR de novo.', suporte })
      }
    } catch {
      const n = contarFalha()
      setQuadro({ titulo: 'Sem conexão', erro: 'Não conseguimos falar com o site agora.', correcao: n >= LIMITE_ZAP ? 'Fale com o nosso suporte no WhatsApp.' : 'Confira sua internet e toque em ACESSAR de novo.', suporte: n >= LIMITE_ZAP })
    } finally {
      setEnviando(false)
    }
  }

  async function acessarCpf() {
    if (!nome1.trim()) {
      setQuadro({ titulo: 'Falta o nome', erro: 'Você não digitou seu primeiro nome.', correcao: 'Digite o primeiro nome de quem fez o pagamento. Ex.: Maria', campo: 'nome1' })
      return
    }
    if (cpf4.length !== 4) {
      setQuadro({ titulo: 'Faltam os números', erro: cpf4 ? `Você digitou só ${cpf4.length} número(s).` : 'Você não digitou os números do CPF.', correcao: 'Digite os 4 ÚLTIMOS números do CPF de quem pagou. Ex.: se o CPF é 123.456.789-01, digite 8901.', campo: 'cpf4' })
      return
    }
    setEnviando(true)
    try {
      const r = await fetch('/api/acessar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: 'cpf', nome: nome1, cpf4 }),
      })
      const j = await r.json().catch(() => ({ erro: `Erro ${r.status}.` }))
      if (r.ok && j.links?.length) {
        try { localStorage.removeItem(CHAVE_FALHAS) } catch {}
        if (j.links.length === 1) { window.location.href = j.links[0]; return }
        setNomes(j.nomes || [])
        setLinks(j.links)
        return
      }
      const codigo = String(j.codigo || '')
      const deVez = codigo === 'reembolsado' || codigo === 'muitas_tentativas'
      const n = contarFalha(deVez)
      const suporte = deVez || n >= LIMITE_ZAP
      if (codigo === 'cpf_nao_encontrado') {
        setQuadro({
          titulo: 'Compra não encontrada',
          erro: `Não achamos compra no nome "${nome1.trim()}" com CPF terminado em ${cpf4}.`,
          correcao: 'Use o primeiro nome e o CPF de QUEM PAGOU (se outra pessoa pagou pra você, use os dados dela). Se ainda não der, toque em "Entrar com e-mail e celular" logo abaixo do botão.',
          campo: 'nome1',
          suporte,
        })
      } else if (codigo === 'reembolsado') {
        setQuadro({ titulo: 'Compra cancelada', erro: 'Essa compra aparece como cancelada ou reembolsada.', correcao: 'Se você acha que é um engano, fale com o nosso suporte.', suporte: true })
      } else if (codigo === 'muitas_tentativas') {
        setQuadro({ titulo: 'Muitas tentativas', erro: 'Foram muitas tentativas erradas seguidas e o acesso ficou pausado por 1 hora.', correcao: 'Tente entrar com e-mail e celular, ou fale com o nosso suporte.', suporte: true })
      } else {
        setQuadro({ titulo: 'Não deu certo', erro: j.erro || 'Não foi possível acessar agora.', correcao: 'Confira sua internet e toque em ACESSAR de novo.', suporte })
      }
    } catch {
      contarFalha()
      setQuadro({ titulo: 'Sem conexão', erro: 'Não conseguimos falar com o site agora.', correcao: 'Confira sua internet e toque em ACESSAR de novo.' })
    } finally {
      setEnviando(false)
    }
  }

  async function mandarPorEmail() {
    if (mandando) return
    setMandando(true)
    try {
      const r = await fetch('/api/acessar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, enviarEmail: true }),
      })
      const j = await r.json().catch(() => ({}))
      if (r.ok && j.enviado) {
        setQuadro(null)
        setEnviadoPara(String(j.email || email.trim()))
        try { localStorage.removeItem(CHAVE_FALHAS) } catch {}
        setFalhas(0)
        return
      }
      const n = contarFalha(j.codigo === 'reembolsado')
      setQuadro({
        titulo: 'Não deu pra mandar',
        erro: j.erro || 'Não conseguimos mandar o e-mail agora.',
        correcao: n >= LIMITE_ZAP ? 'Fale com o nosso suporte no WhatsApp que a gente resolve.' : 'Confira o e-mail digitado e tente de novo.',
        campo: 'email',
        suporte: n >= LIMITE_ZAP,
      })
    } catch {
      setQuadro({ titulo: 'Sem conexão', erro: 'Não conseguimos falar com o site agora.', correcao: 'Confira sua internet e tente de novo.' })
    } finally {
      setMandando(false)
    }
  }

  return (
    <main className="pagina">
      <h1 className="logo">DNA<span>TRICOLOR</span></h1>
      <p className="selo">ÁREA DO TORCEDOR 💙❤️</p>
      <h2 className="pergunta">Acesse seu certificado</h2>
      <p className="texto">{modo === 'cpf' ? 'Digite o primeiro nome e os 4 últimos números do CPF de quem fez o pagamento.' : 'Digite o e-mail e os 4 últimos números do celular que você usou no pagamento.'}</p>

      {CONFIG.videoTutorial && (
        <details style={{ width: '100%', maxWidth: 420, margin: '0 auto 16px', textAlign: 'center' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 15, padding: '10px 0', listStyle: 'none' }}>▶️ Veja em 30 segundos como acessar</summary>
          <video src={CONFIG.videoTutorial} controls playsInline preload="metadata" style={{ width: '100%', borderRadius: 14, marginTop: 8, background: '#000' }} />
        </details>
      )}

      {modo === 'cpf' ? (
        <div className="cartao">
          <label htmlFor="nome1">Primeiro nome de quem pagou</label>
          <input
            id="nome1" autoComplete="given-name" autoCapitalize="words"
            value={nome1} onChange={(e) => setNome1(e.target.value.slice(0, 40))} placeholder="Ex.: Maria"
          />
          <label htmlFor="cpf4">4 últimos números do CPF de quem pagou</label>
          <input
            id="cpf4" inputMode="numeric" maxLength={4} autoComplete="off"
            value={cpf4} onChange={(e) => setCpf4(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="Ex.: 8901"
            onKeyDown={(e) => { if (e.key === 'Enter') acessar() }}
          />
          <p style={{ fontSize: 12, opacity: 0.75, margin: '6px 0 0', lineHeight: 1.4 }}>🔒 Só os 4 últimos números, para achar sua compra. Não pedimos o CPF inteiro.</p>
        </div>
      ) : (
      <div className="cartao">
        <label htmlFor="email">E-mail da compra</label>
        <input
          id="email" type="email" inputMode="email" autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seuemail@exemplo.com"
        />
        <label htmlFor="digitos">4 últimos números do celular</label>
        <input
          id="digitos" inputMode="numeric" maxLength={4} autoComplete="off"
          value={digitos} onChange={(e) => setDigitos(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="Ex.: 5766"
          onKeyDown={(e) => { if (e.key === 'Enter') acessar() }}
        />
      </div>
      )}

      <button className="botao" disabled={enviando} onClick={acessar}>
        {enviando ? 'PROCURANDO...' : 'ACESSAR MEU CERTIFICADO →'}
      </button>

      <p style={{ textAlign: 'center', margin: '14px 0 0' }}>
        <button
          type="button"
          onClick={() => { setModo(modo === 'cpf' ? 'email' : 'cpf'); setQuadro(null) }}
          style={{ background: 'none', border: 'none', textDecoration: 'underline', color: 'inherit', opacity: 0.85, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}
        >
          {modo === 'cpf' ? 'Entrar com e-mail e celular' : 'Entrar com nome e CPF'}
        </button>
      </p>

      {links.length > 1 && (
        <div className="botoes" style={{ marginTop: 18 }}>
          {links.map((l, i) => (
            <a key={l} className="botao secundario" href={l}>{nomes[i] ? `${i + 1}. ${nomes[i]}` : `CERTIFICADO ${i + 1}`}</a>
          ))}
        </div>
      )}

      {enviadoPara && (
        <div style={{ marginTop: 20, background: '#ecfdf3', border: '1px solid #bbf7d0', borderRadius: 14, padding: '14px 16px', color: '#166534', textAlign: 'left', maxWidth: 420, marginLeft: 'auto', marginRight: 'auto' }}>
          <p style={{ margin: '0 0 6px', fontWeight: 800, fontSize: 16 }}>📩 Pronto! Mandamos o link para {enviadoPara}</p>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>Abra seu e-mail e toque no botão do certificado. Se não aparecer em 2 minutos, olhe também em <b>Spam</b> e <b>Promoções</b>.</p>
        </div>
      )}

      {liberado && !!CONFIG.whatsappSuporte && (
        <div style={{ marginTop: 26, textAlign: 'center' }}>
          <p className="texto" style={{ fontSize: 14, marginBottom: 10 }}>Já pagou e não está conseguindo entrar? Fale com a gente:</p>
          <a href={linkZap} hidden={!CONFIG.whatsappSuporte} target="_blank" rel="noreferrer" style={estiloZap}>
            <IconeZap />
            FALAR NO WHATSAPP
          </a>
        </div>
      )}
      <p className="texto" style={{ fontSize: 13, marginTop: 22, opacity: 0.8, textAlign: 'center' }}>
        Dúvidas: <a className="link" href={`mailto:${CONFIG.emailSuporte}`}>{CONFIG.emailSuporte}</a>
      </p>

      {quadro && (
        <div
          role="dialog" aria-modal="true"
          onClick={() => irParaCampo(quadro.campo)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.55)',
            display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '24px 16px', overflowY: 'auto',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff', borderRadius: 16, width: '100%', maxWidth: 400, marginTop: '8vh',
              boxShadow: '0 20px 50px rgba(0,0,0,.35)', overflow: 'hidden', textAlign: 'left',
              fontFamily: 'inherit', animation: 'quadroEntra .18s ease-out',
            }}
          >
            <style>{'@keyframes quadroEntra{from{transform:translateY(-12px);opacity:0}to{transform:none;opacity:1}}'}</style>
            <div style={{ background: '#dc2626', color: '#fff', padding: '12px 18px', fontWeight: 800, fontSize: 17, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span aria-hidden="true">❌</span> {quadro.titulo}
            </div>
            <div style={{ padding: '16px 18px 18px' }}>
              <p style={{ margin: 0, color: '#b91c1c', fontSize: 16, fontWeight: 700, lineHeight: 1.4 }}>{quadro.erro}</p>
              <div style={{ marginTop: 14, background: '#ecfdf3', border: '1px solid #bbf7d0', borderRadius: 12, padding: '12px 14px' }}>
                <p style={{ margin: '0 0 4px', color: '#15803d', fontWeight: 800, fontSize: 13, letterSpacing: 0.3 }}>✅ COMO CORRIGIR</p>
                <p style={{ margin: 0, color: '#166534', fontSize: 15, lineHeight: 1.45, fontWeight: 600 }}>{quadro.correcao}</p>
              </div>

              {quadro.mandarEmail && (
                <button
                  onClick={mandarPorEmail}
                  disabled={mandando}
                  style={{ display: 'block', width: '100%', marginTop: 16, padding: '14px', borderRadius: 999, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer' }}
                >
                  {mandando ? 'MANDANDO...' : '📩 RECEBER NO MEU E-MAIL'}
                </button>
              )}
              {quadro.suporte ? (
                <>
                  <a href={linkZap} hidden={!CONFIG.whatsappSuporte} target="_blank" rel="noreferrer" style={{ ...estiloZap, marginTop: 16, maxWidth: 'none' }}>
                    <IconeZap />
                    FALAR COM O SUPORTE
                  </a>
                  <button
                    onClick={() => irParaCampo(quadro.campo)}
                    style={{ display: 'block', width: '100%', marginTop: 10, padding: '12px', borderRadius: 999, border: '1px solid #d4d4d8', background: '#fff', color: '#3f3f46', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}
                  >
                    Tentar de novo
                  </button>
                </>
              ) : (
                <button
                  onClick={() => irParaCampo(quadro.campo)}
                  style={quadro.mandarEmail
                    ? { display: 'block', width: '100%', marginTop: 10, padding: '12px', borderRadius: 999, border: '1px solid #d4d4d8', background: '#fff', color: '#3f3f46', fontWeight: 700, fontSize: 14, cursor: 'pointer' }
                    : { display: 'block', width: '100%', marginTop: 16, padding: '14px', borderRadius: 999, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer' }}
                >
                  {quadro.campo === 'email' ? 'CORRIGIR O E-MAIL' : quadro.campo === 'digitos' || quadro.campo === 'cpf4' ? 'CORRIGIR OS NÚMEROS' : quadro.campo === 'nome1' ? 'CORRIGIR' : 'ENTENDI'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

const estiloZap: React.CSSProperties = {
  display: CONFIG.whatsappSuporte ? 'inline-flex' : 'none', alignItems: 'center', justifyContent: 'center', gap: 10,
  background: '#25D366', color: '#fff', fontWeight: 800, fontSize: 16, letterSpacing: 0.3,
  padding: '14px 22px', borderRadius: 999, textDecoration: 'none', boxShadow: '0 6px 18px rgba(37,211,102,.35)',
  width: '100%', maxWidth: 360, boxSizing: 'border-box',
}

function IconeZap() {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="#fff" aria-hidden="true"><path d="M16.04 3C8.86 3 3.05 8.8 3.05 15.97c0 2.29.6 4.52 1.74 6.49L3 29l6.72-1.76a12.9 12.9 0 0 0 6.31 1.62h.01c7.17 0 12.98-5.8 12.98-12.97C29.02 8.8 23.21 3 16.04 3zm0 23.68h-.01a10.7 10.7 0 0 1-5.46-1.5l-.39-.23-3.99 1.05 1.06-3.89-.25-.4a10.67 10.67 0 0 1-1.64-5.74c0-5.9 4.8-10.7 10.7-10.7 5.9 0 10.69 4.8 10.69 10.7 0 5.9-4.8 10.71-10.71 10.71zm5.87-8.02c-.32-.16-1.9-.94-2.2-1.05-.29-.11-.5-.16-.72.16-.21.32-.83 1.05-1.01 1.26-.19.21-.37.24-.69.08-.32-.16-1.36-.5-2.59-1.6-.96-.85-1.6-1.91-1.79-2.23-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66 0 1.57 1.14 3.09 1.3 3.3.16.21 2.25 3.43 5.45 4.81.76.33 1.36.53 1.82.67.77.24 1.46.21 2.01.13.61-.09 1.9-.78 2.16-1.53.27-.75.27-1.39.19-1.53-.08-.13-.29-.21-.61-.37z"/></svg>
  )
}
