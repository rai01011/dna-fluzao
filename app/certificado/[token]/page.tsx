'use client'

// Página de entrega: o link do e-mail cai aqui.
// Se o nome ainda não foi confirmado, o cliente confirma e o certificado sai na hora.
import { useEffect, useState } from 'react'
import { CONFIG } from '@/lib/config'
import { useParams } from 'next/navigation'
import { MODELOS } from '@/lib/modelos'
import { urlPrevia } from '@/lib/rastreio'
import MaisUm from '@/components/MaisUm'
import MontarRg, { InfoRg } from '@/components/MontarRg'

type Info = {
  status: 'aguardando_dados' | 'pronto'
  nome: string
  nomeCertificado: string
  modelo: string
  colecao: boolean
  rg: InfoRg | null
  edicao: string
  data: string
  correcoesRestantes: number
}

export default function PaginaCertificado() {
  const { token } = useParams<{ token: string }>()
  const [info, setInfo] = useState<Info | null>(null)
  const [erro, setErro] = useState('')
  const [editando, setEditando] = useState(false)
  const [nome, setNome] = useState('')
  const [modelo, setModelo] = useState('bicampeao')
  const [enviando, setEnviando] = useState(false)
  const [versao, setVersao] = useState(0)

  async function carregar() {
    const r = await fetch(`/api/entrega/${token}`, { cache: 'no-store' })
    const j = await r.json()
    if (!r.ok) {
      setErro(j.erro || 'Certificado não encontrado.')
      return
    }
    setInfo(j)
    if (j.status === 'aguardando_dados') {
      // mesmo aparelho do quiz: já preenche o que a pessoa escolheu
      let n = j.nome
      let m = j.modelo
      try {
        n = n || localStorage.getItem('dna_nome') || ''
        m = localStorage.getItem('dna_modelo') || m
      } catch {}
      setNome(n)
      setModelo(m)
      setEditando(true)
    } else {
      setNome(j.nome)
      setModelo(j.modelo)
    }
  }

  useEffect(() => {
    (window as unknown as { __siteCarregou?: boolean }).__siteCarregou = true
    carregar().catch((e) => {
      setErro('Não deu para abrir agora. Atualize a página ou chame a gente no WhatsApp.')
      try { (window as unknown as { __avisarErro?: (t: string, m: string) => void }).__avisarErro?.('api', String((e as Error)?.message || e)) } catch {}
    })
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    if (enviando) return
    setEnviando(true)
    try {
      const r = await fetch(`/api/entrega/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome, modelo }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro)
      setEditando(false)
      setVersao((v) => v + 1)
      await carregar()
    } catch (e) {
      try { (window as unknown as { __avisarErro?: (t: string, m: string) => void }).__avisarErro?.('salvar_nome', String((e as Error)?.message || e)) } catch {}
      alert((e as Error).message || 'Não foi possível salvar. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  if (erro) {
    return (
      <main className="pagina">
        <h1 className="logo">DNA<span>TRICOLOR</span></h1>
        <p className="texto">{erro}</p>
        <p className="texto">
          Precisa de ajuda? Envie um e-mail para{' '}
          <a className="link" href={`mailto:${CONFIG.emailSuporte}`}>{CONFIG.emailSuporte}</a>
        </p>
      </main>
    )
  }

  if (!info) {
    return <main className="pagina"><p className="texto">Carregando seu certificado...</p></main>
  }

  if (editando) {
    const primeiraVez = info.status === 'aguardando_dados'
    return (
      <main className="pagina">
        <h1 className="logo">DNA<span>TRICOLOR</span></h1>
        <p className="selo">{primeiraVez ? 'PAGAMENTO CONFIRMADO ✓' : 'CORRIGIR NOME'}</p>
        <h2 className="pergunta">{primeiraVez ? 'Falta só um passo!' : 'Corrigir meu certificado'}</h2>
        <p className="texto">
          {primeiraVez
            ? 'Confira o nome e escolha o modelo. Seu certificado fica pronto na hora.'
            : `Você ainda pode corrigir ${info.correcoesRestantes} vez(es)${CONFIG.maisUm.ativo ? ', só para erro de digitação' : ''}. O número de edição continua o mesmo.`}
        </p>
        {primeiraVez && (info.rg || info.colecao) && (
          <p className="texto" style={{ fontSize: 14, opacity: 0.9 }}>
            ✅ Seu pedido também inclui {[info.rg && 'o RG do torcedor', info.colecao && 'a Coleção com os 4 modelos'].filter(Boolean).join(' e ')}. Assim que você gerar o certificado, {info.rg ? 'a opção de montar o RG com a sua foto aparece logo abaixo dele' : 'os 4 modelos aparecem na tela'}.
          </p>
        )}
        <div className="cartao">
          <label htmlFor="nome">Nome no certificado</label>
          <input id="nome" value={nome} maxLength={50} onChange={(e) => setNome(e.target.value)} placeholder="Digite seu nome completo" />
          <label>Modelo</label>
          <div className="miniaturas">
            {MODELOS.map((m) => (
              <button key={m.id} className={modelo === m.id ? 'marcado' : ''} onClick={() => setModelo(m.id)}>
                <img src={urlPrevia(m.id, nome)} alt={m.nome} loading="lazy" />
                <span>{m.numero} · {m.nome}</span>
              </button>
            ))}
          </div>
        </div>
        <button className="botao" disabled={enviando} onClick={salvar}>
          {enviando ? 'GERANDO...' : 'GERAR MEU CERTIFICADO →'}
        </button>
        {!primeiraVez && <p style={{ marginTop: 14 }}><button className="link" onClick={() => setEditando(false)}>Cancelar</button></p>}
      </main>
    )
  }

  const base = `/api/entrega/${token}/arquivo`

  // Coleção Completa: mostra os 4 modelos, cada um com o seu download
  if (info.colecao) {
    return (
      <main className="pagina">
        <h1 className="logo">DNA<span>TRICOLOR</span></h1>
        <p className="selo">COLEÇÃO COMPLETA · {info.edicao}</p>
        <h2 className="pergunta">Seus 4 certificados estão prontos! 💙❤️</h2>
        <p className="texto">Emitidos em {info.data} para <b>{info.nomeCertificado}</b>. Também enviamos os 4 PDFs para o seu e-mail.</p>
        {MODELOS.map((m) => (
          <div key={m.id} style={{ marginBottom: 26 }}>
            <p className="selo" style={{ marginBottom: 8 }}>{m.numero} · {m.nome}</p>
            <img className="certificado-final" src={`${base}?formato=jpg&ver=1&modelo=${m.id}&v=${versao}`} alt={`Certificado modelo ${m.nome}`} loading="lazy" />
            <div className="botoes">
              <a className="botao" href={`${base}?formato=pdf&modelo=${m.id}`}>BAIXAR PDF PARA IMPRIMIR</a>
              <a className="botao secundario" href={`${base}?formato=jpg&modelo=${m.id}`}>BAIXAR IMAGEM</a>
            </div>
          </div>
        ))}
        <p className="texto" style={{ fontSize: 14 }}>Dica: imprima em papel fotográfico ou couché A4 e coloque numa moldura.</p>
        {info.correcoesRestantes > 0 && (
          <button className="link" onClick={() => setEditando(true)}>O nome saiu errado? Corrigir</button>
        )}
        {info.rg && <MontarRg token={token} rg={info.rg} onSalvo={carregar} />}
      <MaisUm token={token} />
        <p className="grito" style={{ marginTop: 22 }}>Vamos, Flu! 💚❤️</p>
      </main>
    )
  }

  return (
    <main className="pagina">
      <h1 className="logo">DNA<span>TRICOLOR</span></h1>
      <p className="selo">CERTIFICADO {info.edicao}</p>
      <h2 className="pergunta">Seu certificado está pronto! 💙❤️</h2>
      <p className="texto">Emitido em {info.data} para <b>{info.nomeCertificado}</b>. Também enviamos o PDF para o seu e-mail.</p>
      <img className="certificado-final" src={`${base}?formato=jpg&ver=1&v=${versao}`} alt="Seu Certificado de Tricolor Raiz" />
      <div className="botoes">
        <a className="botao" href={`${base}?formato=pdf`}>BAIXAR PDF PARA IMPRIMIR</a>
        <a className="botao secundario" href={`${base}?formato=jpg`}>BAIXAR IMAGEM PARA COMPARTILHAR</a>
      </div>
      <p className="texto" style={{ fontSize: 14 }}>Dica: imprima em papel fotográfico ou couché A4 e coloque numa moldura.</p>
      {info.correcoesRestantes > 0 && (
        <button className="link" onClick={() => setEditando(true)}>O nome saiu errado? Corrigir</button>
      )}
      {info.rg && <MontarRg token={token} rg={info.rg} onSalvo={carregar} />}
      <MaisUm token={token} />
      <p className="grito" style={{ marginTop: 22 }}>Vamos, Flu! 💚❤️</p>
    </main>
  )
}