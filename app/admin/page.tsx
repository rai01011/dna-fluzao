'use client'
// Painel do administrador: /admin
// Buscar cliente, criar acesso na mão, corrigir nome/modelo, liberar RG e Coleção,
// reenviar e-mail, cancelar ou reativar. A senha fica só nesta aba do navegador.
import { useEffect, useState } from 'react'

type Modelo = { id: string; nome: string }
type Entrega = {
  token: string; vendaId: string; email: string; telefone: string; nome: string; modelo: string
  edicao: string; data: string; status: 'aguardando_dados' | 'pronto' | 'revogado'
  rg: boolean; rgRegistro: string; rgMontado: boolean; colecao: boolean; correcoes: number
  emailEnviadoEm: string; criadoEm: string; link: string
}

const S = {
  pagina: { minHeight: '100vh', background: '#f4f4f5', color: '#18181b', fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif', padding: '16px' } as React.CSSProperties,
  caixa: { maxWidth: 760, margin: '0 auto' } as React.CSSProperties,
  card: { background: '#fff', border: '1px solid #e4e4e7', borderRadius: 12, padding: 16, marginBottom: 14 } as React.CSSProperties,
  titulo: { fontSize: 20, fontWeight: 700, margin: '4px 0 14px' } as React.CSSProperties,
  sub: { fontSize: 15, fontWeight: 700, margin: '0 0 10px' } as React.CSSProperties,
  input: { width: '100%', padding: '10px 12px', border: '1px solid #d4d4d8', borderRadius: 8, fontSize: 15, boxSizing: 'border-box', background: '#fff', color: '#18181b' } as React.CSSProperties,
  rotulo: { display: 'block', fontSize: 12, color: '#52525b', margin: '8px 0 4px' } as React.CSSProperties,
  botao: { padding: '10px 14px', borderRadius: 8, border: 'none', background: '#18181b', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer' } as React.CSSProperties,
  botaoLeve: { padding: '8px 12px', borderRadius: 8, border: '1px solid #d4d4d8', background: '#fff', color: '#18181b', fontSize: 13, fontWeight: 600, cursor: 'pointer', textDecoration: 'none', display: 'inline-block' } as React.CSSProperties,
  linha: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } as React.CSSProperties,
  erro: { background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', padding: '8px 12px', borderRadius: 8, fontSize: 14, margin: '8px 0' } as React.CSSProperties,
  ok: { background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', padding: '8px 12px', borderRadius: 8, fontSize: 14, margin: '8px 0' } as React.CSSProperties,
  pequeno: { fontSize: 13, color: '#52525b' } as React.CSSProperties,
}

const STATUS: Record<Entrega['status'], { texto: string; cor: string }> = {
  pronto: { texto: 'Pronto', cor: '#16a34a' },
  aguardando_dados: { texto: 'Esperando o nome', cor: '#d97706' },
  revogado: { texto: 'Cancelado', cor: '#dc2626' },
}

export default function Admin() {
  const [senha, setSenha] = useState('')
  const [logado, setLogado] = useState(false)
  const [oferta, setOferta] = useState('')
  const [modelos, setModelos] = useState<Modelo[]>([])
  const [extras, setExtras] = useState({ lemas: [] as string[], anoFundacao: 1900, hoje: '', checkout: '', preco: '' })
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<Entrega[] | null>(null)
  const [manuais, setManuais] = useState<Entrega[]>([])
  const [novo, setNovo] = useState({ email: '', telefone: '', nome: '', modelo: '', rg: false, colecao: false, enviarEmail: true })

  async function chamar(acao: string, dados: Record<string, unknown> = {}, s = senha) {
    setErro('')
    const r = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-senha': s },
      body: JSON.stringify({ acao, ...dados }),
    })
    const j = await r.json().catch(() => ({ erro: 'Resposta inválida do servidor.' }))
    if (!r.ok) {
      if (r.status === 401) { setLogado(false); try { sessionStorage.removeItem('admin-senha') } catch {} }
      throw new Error(j.erro || 'Erro.')
    }
    return j
  }

  async function entrar(s = senha) {
    setCarregando(true)
    try {
      const j = await chamar('entrar', {}, s)
      setOferta(j.oferta); setModelos(j.modelos); setLogado(true)
      setExtras({ lemas: j.lemas || [], anoFundacao: j.anoFundacao || 1900, hoje: j.hoje || '', checkout: j.checkout || '', preco: j.preco || '' })
      setNovo((n) => ({ ...n, modelo: n.modelo || j.modelos[0]?.id || '' }))
      try { sessionStorage.setItem('admin-senha', s) } catch {}
      const m = await chamar('manuais', {}, s); setManuais(m.entregas)
    } catch (e) { setErro((e as Error).message) }
    setCarregando(false)
  }

  useEffect(() => {
    let salva = ''
    try { salva = sessionStorage.getItem('admin-senha') || '' } catch {}
    if (salva) { setSenha(salva); entrar(salva) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function buscar() {
    setCarregando(true); setAviso('')
    try { const j = await chamar('buscar', { q: busca }); setResultados(j.entregas) }
    catch (e) { setErro((e as Error).message) }
    setCarregando(false)
  }

  async function criar() {
    setCarregando(true); setAviso('')
    try {
      const j = await chamar('criar', novo)
      setResultados([j.entrega]); setBusca(j.entrega.email)
      setAviso(novo.enviarEmail ? 'Acesso criado e e-mail enviado ao cliente.' : 'Acesso criado.')
      setNovo({ email: '', telefone: '', nome: '', modelo: modelos[0]?.id || '', rg: false, colecao: false, enviarEmail: true })
      const m = await chamar('manuais'); setManuais(m.entregas)
    } catch (e) { setErro((e as Error).message) }
    setCarregando(false)
  }

  function trocar(e: Entrega) {
    setResultados((l) => (l || []).map((x) => (x.token === e.token ? e : x)))
    setManuais((l) => l.map((x) => (x.token === e.token ? e : x)))
  }

  if (!logado) {
    return (
      <main style={S.pagina}>
        <div style={{ ...S.caixa, maxWidth: 380, paddingTop: 60 }}>
          <div style={S.card}>
            <h1 style={S.titulo}>Painel do administrador</h1>
            <label style={S.rotulo}>Senha</label>
            <input style={S.input} type="password" value={senha} autoFocus
              onChange={(e) => setSenha(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && entrar()} />
            {erro && <div style={S.erro}>{erro}</div>}
            <div style={{ marginTop: 12 }}>
              <button style={S.botao} disabled={carregando || !senha} onClick={() => entrar()}>{carregando ? 'Entrando...' : 'Entrar'}</button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main style={S.pagina}>
      <div style={S.caixa}>
        <div style={{ ...S.linha, justifyContent: 'space-between' }}>
          <h1 style={S.titulo}>Admin · {oferta}</h1>
          <button style={S.botaoLeve} onClick={() => { try { sessionStorage.removeItem('admin-senha') } catch {}; setLogado(false); setSenha('') }}>Sair</button>
        </div>

        {erro && <div style={S.erro}>{erro}</div>}
        {aviso && <div style={S.ok}>{aviso}</div>}

        <Checkout link={extras.checkout} preco={extras.preco} oferta={oferta} />

        <Funil chamar={chamar} />

        <Gerador senha={senha} oferta={oferta} modelos={modelos} lemas={extras.lemas} anoFundacao={extras.anoFundacao} hoje={extras.hoje} />

        <div style={S.card}>
          <h2 style={S.sub}>Buscar cliente</h2>
          <div style={S.linha}>
            <input style={{ ...S.input, flex: 1, minWidth: 200 }} placeholder="E-mail do cliente ou id da venda"
              value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && buscar()} />
            <button style={S.botao} disabled={carregando || !busca.trim()} onClick={buscar}>Buscar</button>
          </div>
          {resultados && resultados.length === 0 && (
            <p style={S.pequeno}>Nada encontrado. Se o cliente pagou, crie o acesso abaixo.</p>
          )}
        </div>

        {(resultados || []).map((e) => (
          <CartaoEntrega key={e.token} e={e} modelos={modelos} chamar={chamar} trocar={trocar} />
        ))}

        <div style={S.card}>
          <h2 style={S.sub}>Criar acesso na mão</h2>
          <p style={S.pequeno}>Para cliente que não recebeu, cortesia ou troca. Com o nome preenchido, o certificado já sai pronto.</p>
          <label style={S.rotulo}>E-mail do cliente</label>
          <input style={S.input} value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} />
          <label style={S.rotulo}>Celular (é a senha dele na área do cliente: 4 últimos números)</label>
          <input style={S.input} value={novo.telefone} placeholder="(21) 99999-9999" onChange={(e) => setNovo({ ...novo, telefone: e.target.value })} />
          <label style={S.rotulo}>Nome no certificado (pode deixar vazio para o cliente preencher)</label>
          <input style={S.input} value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
          <label style={S.rotulo}>Modelo</label>
          <select style={S.input} value={novo.modelo} onChange={(e) => setNovo({ ...novo, modelo: e.target.value })}>
            {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
          <div style={{ ...S.linha, marginTop: 10, gap: 16 }}>
            <label><input type="checkbox" checked={novo.rg} onChange={(e) => setNovo({ ...novo, rg: e.target.checked })} /> RG</label>
            <label><input type="checkbox" checked={novo.colecao} onChange={(e) => setNovo({ ...novo, colecao: e.target.checked })} /> Coleção (4 modelos)</label>
            <label><input type="checkbox" checked={novo.enviarEmail} onChange={(e) => setNovo({ ...novo, enviarEmail: e.target.checked })} /> Enviar e-mail ao cliente</label>
          </div>
          <div style={{ marginTop: 12 }}>
            <button style={S.botao} disabled={carregando} onClick={criar}>{carregando ? 'Criando...' : 'Criar acesso'}</button>
          </div>
        </div>

        <Diagnostico chamar={chamar} />

        <Importar chamar={chamar} />
        <ImportarCpf chamar={chamar} />

        {manuais.length > 0 && (
          <div style={S.card}>
            <h2 style={S.sub}>Criados na mão (últimos)</h2>
            {manuais.map((e) => (
              <div key={e.token} style={{ ...S.linha, justifyContent: 'space-between', borderTop: '1px solid #f4f4f5', padding: '8px 0' }}>
                <span style={S.pequeno}><b>{e.nome || '(sem nome)'}</b> · {e.email} · {STATUS[e.status].texto}</span>
                <button style={S.botaoLeve} onClick={() => { setResultados([e]); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Abrir</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

function CartaoEntrega({ e, modelos, chamar, trocar }: {
  e: Entrega
  modelos: Modelo[]
  chamar: (acao: string, dados?: Record<string, unknown>) => Promise<{ entrega?: Entrega }>
  trocar: (e: Entrega) => void
}) {
  const [f, setF] = useState({ nome: e.nome, modelo: e.modelo, rg: e.rg, colecao: e.colecao, telefone: e.telefone, email: e.email })
  const [msg, setMsg] = useState('')
  const [falha, setFalha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const origem = typeof window !== 'undefined' ? window.location.origin : ''
  const link = `${origem}${e.link}`
  const nomeModelo = modelos.find((m) => m.id === e.modelo)?.nome || e.modelo

  useEffect(() => { setF({ nome: e.nome, modelo: e.modelo, rg: e.rg, colecao: e.colecao, telefone: e.telefone, email: e.email }) }, [e])

  async function acao(nome: string, dados: Record<string, unknown>, ok: string) {
    setOcupado(true); setMsg(''); setFalha('')
    try { const j = await chamar(nome, { token: e.token, ...dados }); if (j.entrega) trocar(j.entrega); setMsg(ok) }
    catch (x) { setFalha((x as Error).message) }
    setOcupado(false)
  }

  async function copiar(texto: string, ok: string) {
    try { await navigator.clipboard.writeText(texto); setMsg(ok) } catch { setFalha('Não deu para copiar. Selecione e copie na mão: ' + texto) }
  }

  const mensagem = `Olá! Seu certificado está pronto. É só acessar:\n👉 ${link}\n\nLá você confere o nome e baixa o PDF em alta qualidade, pronto pra imprimir. Qualquer dúvida é só chamar!`

  return (
    <div style={{ ...S.card, borderLeft: `4px solid ${STATUS[e.status].cor}` }}>
      <div style={{ ...S.linha, justifyContent: 'space-between' }}>
        <b style={{ fontSize: 16 }}>{e.nome || '(nome ainda não preenchido)'}</b>
        <span style={{ color: STATUS[e.status].cor, fontWeight: 700, fontSize: 13 }}>{STATUS[e.status].texto}</span>
      </div>
      <div style={{ ...S.pequeno, lineHeight: 1.6, marginTop: 6 }}>
        {e.email} · cel. {e.telefone ? `final ${e.telefone.slice(-4)}` : 'sem celular'}<br />
        Modelo: <b>{nomeModelo}</b> · Edição {e.edicao} · {e.data}<br />
        RG: {e.rg ? `sim (${e.rgRegistro}${e.rgMontado ? ', já montado' : ', ainda não montado'})` : 'não'} · Coleção: {e.colecao ? 'sim' : 'não'} · Correções usadas: {e.correcoes}<br />
        Venda: {e.vendaId} · Criado em {new Date(e.criadoEm).toLocaleString('pt-BR')}
        {e.emailEnviadoEm && <> · E-mail enviado em {new Date(e.emailEnviadoEm).toLocaleString('pt-BR')}</>}
      </div>

      <div style={{ ...S.linha, marginTop: 10 }}>
        <a style={S.botaoLeve} href={e.link} target="_blank" rel="noreferrer">Abrir página</a>
        {e.status === 'pronto' && <a style={S.botaoLeve} href={`/api/entrega/${e.token}/arquivo?formato=pdf`}>Baixar PDF</a>}
        {e.status === 'pronto' && e.colecao && modelos.filter((m) => m.id !== e.modelo).map((m) => (
          <a key={m.id} style={S.botaoLeve} href={`/api/entrega/${e.token}/arquivo?formato=pdf&modelo=${m.id}`}>PDF {m.nome}</a>
        ))}
        <button style={S.botaoLeve} onClick={() => copiar(link, 'Link copiado.')}>Copiar link</button>
        <button style={S.botaoLeve} onClick={() => copiar(mensagem, 'Mensagem copiada.')}>Copiar mensagem</button>
      </div>

      <details style={{ marginTop: 12 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Editar</summary>
        <label style={S.rotulo}>Nome no certificado</label>
        <input style={S.input} value={f.nome} onChange={(x) => setF({ ...f, nome: x.target.value })} />
        <label style={S.rotulo}>Modelo</label>
        <select style={S.input} value={f.modelo} onChange={(x) => setF({ ...f, modelo: x.target.value })}>
          {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
        <label style={S.rotulo}>E-mail</label>
        <input style={S.input} value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} />
        <label style={S.rotulo}>Celular</label>
        <input style={S.input} value={f.telefone} onChange={(x) => setF({ ...f, telefone: x.target.value })} />
        <div style={{ ...S.linha, marginTop: 10, gap: 16 }}>
          <label><input type="checkbox" checked={f.rg} onChange={(x) => setF({ ...f, rg: x.target.checked })} /> RG</label>
          <label><input type="checkbox" checked={f.colecao} onChange={(x) => setF({ ...f, colecao: x.target.checked })} /> Coleção</label>
        </div>
        <div style={{ ...S.linha, marginTop: 12 }}>
          <button style={S.botao} disabled={ocupado} onClick={() => acao('atualizar', { mudancas: f }, 'Salvo.')}>Salvar</button>
        </div>
      </details>

      <div style={{ ...S.linha, marginTop: 12 }}>
        <button style={S.botaoLeve} disabled={ocupado || e.status === 'revogado'} onClick={() => acao('reenviar', {}, 'E-mail reenviado.')}>Reenviar e-mail</button>
        <button style={S.botaoLeve} disabled={ocupado || e.correcoes === 0} onClick={() => acao('atualizar', { mudancas: { zerarCorrecoes: true } }, 'Correções zeradas.')}>Zerar correções</button>
        {e.status === 'revogado'
          ? <button style={S.botaoLeve} disabled={ocupado} onClick={() => acao('atualizar', { mudancas: { status: 'ativo' } }, 'Acesso reativado.')}>Reativar acesso</button>
          : <button style={{ ...S.botaoLeve, color: '#b91c1c' }} disabled={ocupado} onClick={() => acao('atualizar', { mudancas: { status: 'revogado' } }, 'Acesso cancelado.')}>Cancelar acesso</button>}
      </div>
      {msg && <div style={S.ok}>{msg}</div>}
      {falha && <div style={S.erro}>{falha}</div>}
    </div>
  )
}

// Reduz a foto no navegador antes de mandar (fotos de celular passam de 5 MB)
function fotoReduzida(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo)
    const img = new Image()
    img.onload = () => {
      const lado = 1400
      const escala = Math.min(1, lado / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.9))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não deu para ler essa foto. Tente outra (JPG ou PNG).')) }
    img.src = url
  })
}

function Gerador({ senha, oferta, modelos, lemas, anoFundacao, hoje }: {
  senha: string; oferta: string; modelos: Modelo[]; lemas: string[]; anoFundacao: number; hoje: string
}) {
  const vazio = { nome: '', data: hoje, edicao: '', modelo: modelos[0]?.id || '', formato: 'pdf', desde: '', lema: lemas[0] || '', registro: '', foto: '' }
  const [g, setG] = useState(vazio)
  const [ocupado, setOcupado] = useState('')
  const [msg, setMsg] = useState('')
  const [falha, setFalha] = useState('')

  useEffect(() => {
    setG((x) => ({ ...x, data: x.data || hoje, modelo: x.modelo || modelos[0]?.id || '', lema: x.lema || lemas[0] || '' }))
  }, [hoje, modelos, lemas])

  async function escolherFoto(f: File | undefined) {
    if (!f) return
    setFalha('')
    try { const foto = await fotoReduzida(f); setG((x) => ({ ...x, foto })) } catch (e) { setFalha((e as Error).message) }
  }

  async function baixarArquivo(corpo: Record<string, unknown>) {
    const r = await fetch('/api/admin/gerar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-senha': senha },
      body: JSON.stringify(corpo),
    })
    if (!r.ok) {
      const j = await r.json().catch(() => ({ erro: 'Erro ao gerar.' }))
      throw new Error(j.erro || 'Erro ao gerar.')
    }
    return {
      dados: new Uint8Array(await r.arrayBuffer()),
      nome: r.headers.get('X-Arquivo') || 'arquivo',
      tipo: r.headers.get('Content-Type') || 'application/octet-stream',
      edicao: r.headers.get('X-Edicao') || '',
      registro: r.headers.get('X-Registro') || '',
    }
  }

  function salvarNoAparelho(dados: Uint8Array, nome: string, tipo: string) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([dados as BlobPart], { type: tipo }))
    a.download = nome
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }

  async function gerar(tipo: 'certificado' | 'colecao' | 'rg' | 'tudo', rotulo: string) {
    setOcupado(tipo); setMsg(''); setFalha('')
    try {
      if ((tipo === 'rg' || tipo === 'tudo') && !g.foto && !confirm('Gerar o RG sem foto?')) { setOcupado(''); return }
      let edicao = g.edicao
      let registro = g.registro
      const comum = { nome: g.nome, data: g.data, formato: g.formato }
      const rg = () => ({ desde: g.desde, lema: g.lema, registro, foto: g.foto })
      const arquivos: { nome: string; dados: Uint8Array }[] = []

      if (tipo === 'certificado') {
        const f = await baixarArquivo({ ...comum, tipo, edicao, modelo: g.modelo })
        edicao = f.edicao
        salvarNoAparelho(f.dados, f.nome, f.tipo)
      } else if (tipo === 'rg') {
        const f = await baixarArquivo({ ...comum, tipo: 'rg', lado: 'pdf', rg: rg() })
        registro = f.registro
        salvarNoAparelho(f.dados, f.nome, f.tipo)
      } else {
        for (let i = 0; i < modelos.length; i++) {
          setMsg(`Gerando certificado ${i + 1} de ${modelos.length}...`)
          const f = await baixarArquivo({ ...comum, tipo: 'certificado', edicao, modelo: modelos[i].id })
          edicao = f.edicao
          arquivos.push({ nome: f.nome, dados: f.dados })
        }
        if (tipo === 'tudo') {
          for (const lado of ['pdf', 'frente', 'verso']) {
            setMsg(`Gerando RG (${lado === 'pdf' ? 'para imprimir' : lado})...`)
            const f = await baixarArquivo({ ...comum, tipo: 'rg', lado, rg: rg() })
            registro = f.registro
            arquivos.push({ nome: f.nome, dados: f.dados })
          }
        }
        const quem = g.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')
        salvarNoAparelho(criarZip(arquivos), `${quem}-${tipo === 'tudo' ? 'completo' : 'colecao'}.zip`, 'application/zip')
      }
      setG((x) => ({ ...x, edicao: x.edicao || edicao, registro: x.registro || registro }))
      setMsg(`${rotulo} baixado.`)
    } catch (e) { setFalha((e as Error).message); setMsg('') }
    setOcupado('')
  }

  const pode = (g.nome.match(/\p{L}/gu) || []).length >= 2 && !ocupado
  const nomeRg = `RG ${oferta.replace(/^DNA\s*/i, '')}`.trim()

  return (
    <div style={{ ...S.card, borderTop: '4px solid #18181b' }}>
      <h2 style={S.sub}>Gerador de certificado e RG</h2>
      <p style={S.pequeno}>Gera os arquivos na hora para você mandar ao cliente. Não cria acesso nem manda e-mail.</p>

      <label style={S.rotulo}>Nome do cliente</label>
      <input style={S.input} value={g.nome} onChange={(e) => setG({ ...g, nome: e.target.value })} />

      <div style={{ ...S.linha, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 140 }}>
          <label style={S.rotulo}>Data</label>
          <input style={S.input} value={g.data} placeholder="dd/mm/aaaa" onChange={(e) => setG({ ...g, data: e.target.value })} />
        </div>
        <div style={{ flex: 1, minWidth: 140 }}>
          <label style={S.rotulo}>Nº da edição (vazio = número novo)</label>
          <input style={S.input} value={g.edicao} onChange={(e) => setG({ ...g, edicao: e.target.value })} />
        </div>
      </div>

      <div style={{ ...S.linha, alignItems: 'flex-start' }}>
        <div style={{ flex: 2, minWidth: 180 }}>
          <label style={S.rotulo}>Modelo</label>
          <select style={S.input} value={g.modelo} onChange={(e) => setG({ ...g, modelo: e.target.value })}>
            {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </div>
        <div style={{ flex: 1, minWidth: 100 }}>
          <label style={S.rotulo}>Formato</label>
          <select style={S.input} value={g.formato} onChange={(e) => setG({ ...g, formato: e.target.value })}>
            <option value="pdf">PDF</option>
            <option value="jpg">Imagem (JPG)</option>
          </select>
        </div>
      </div>

      <div style={{ ...S.linha, marginTop: 12 }}>
        <button style={S.botao} disabled={!pode} onClick={() => gerar('certificado', 'Certificado')}>{ocupado === 'certificado' ? 'Gerando...' : 'Baixar modelo escolhido'}</button>
        <button style={S.botao} disabled={!pode} onClick={() => gerar('colecao', 'ZIP com os 4 modelos')}>{ocupado === 'colecao' ? 'Gerando...' : 'Baixar os 4 (ZIP)'}</button>
      </div>

      <div style={{ borderTop: '1px solid #e4e4e7', marginTop: 16, paddingTop: 10 }}>
        <h3 style={{ ...S.sub, fontSize: 14 }}>{nomeRg}</h3>
        <label style={S.rotulo}>Foto 3x4 do cliente</label>
        <div style={S.linha}>
          <input type="file" accept="image/*" onChange={(e) => escolherFoto(e.target.files?.[0])} />
          {g.foto && <img src={g.foto} alt="" style={{ width: 54, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid #e4e4e7' }} />}
          {g.foto && <button style={S.botaoLeve} onClick={() => setG({ ...g, foto: '' })}>Tirar foto</button>}
        </div>
        <div style={{ ...S.linha, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 120 }}>
            <label style={S.rotulo}>Torcedor desde (ano)</label>
            <input style={S.input} inputMode="numeric" value={g.desde} placeholder={`${anoFundacao} a ${hoje.slice(-4)}`} onChange={(e) => setG({ ...g, desde: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
          </div>
          <div style={{ flex: 1, minWidth: 140 }}>
            <label style={S.rotulo}>Nº de registro (vazio = novo)</label>
            <input style={S.input} value={g.registro} onChange={(e) => setG({ ...g, registro: e.target.value })} />
          </div>
        </div>
        <label style={S.rotulo}>Lema</label>
        <select style={S.input} value={g.lema} onChange={(e) => setG({ ...g, lema: e.target.value })}>
          {lemas.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <div style={{ ...S.linha, marginTop: 12 }}>
          <button style={S.botao} disabled={!pode} onClick={() => gerar('rg', 'RG')}>{ocupado === 'rg' ? 'Gerando...' : `Baixar ${nomeRg} (PDF)`}</button>
          <button style={S.botao} disabled={!pode} onClick={() => gerar('tudo', 'ZIP completo')}>{ocupado === 'tudo' ? 'Gerando...' : 'Baixar tudo (4 certificados + RG)'}</button>
        </div>
      </div>

      <div style={{ ...S.linha, marginTop: 12 }}>
        <button style={S.botaoLeve} onClick={() => { setG({ ...vazio }); setMsg(''); setFalha('') }}>Limpar (próximo cliente)</button>
      </div>
      <p style={{ ...S.pequeno, marginTop: 8 }}>A edição e o registro ficam guardados depois do 1º download, então os outros arquivos do mesmo cliente saem com o mesmo número.</p>
      {msg && <div style={S.ok}>{msg}</div>}
      {falha && <div style={S.erro}>{falha}</div>}
    </div>
  )
}

// ZIP simples (sem compressão) montado no navegador
const TABELA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(b: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = TABELA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function criarZip(arquivos: { nome: string; dados: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder()
  const partes: Uint8Array[] = []
  const central: Uint8Array[] = []
  let posicao = 0
  const agora = new Date()
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | Math.floor(agora.getSeconds() / 2)
  const dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate()
  for (const a of arquivos) {
    const nome = enc.encode(a.nome)
    const crc = crc32(a.dados)
    const l = new DataView(new ArrayBuffer(30))
    l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint16(8, 0, true)
    l.setUint16(10, hora, true); l.setUint16(12, dia, true); l.setUint32(14, crc, true)
    l.setUint32(18, a.dados.length, true); l.setUint32(22, a.dados.length, true); l.setUint16(26, nome.length, true); l.setUint16(28, 0, true)
    partes.push(new Uint8Array(l.buffer), nome, a.dados)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true)
    c.setUint16(12, hora, true); c.setUint16(14, dia, true); c.setUint32(16, crc, true)
    c.setUint32(20, a.dados.length, true); c.setUint32(24, a.dados.length, true); c.setUint16(28, nome.length, true)
    c.setUint32(42, posicao, true)
    central.push(new Uint8Array(c.buffer), nome)
    posicao += 30 + nome.length + a.dados.length
  }
  const tamCentral = central.reduce((s, b) => s + b.length, 0)
  const f = new DataView(new ArrayBuffer(22))
  f.setUint32(0, 0x06054b50, true); f.setUint16(8, arquivos.length, true); f.setUint16(10, arquivos.length, true)
  f.setUint32(12, tamCentral, true); f.setUint32(16, posicao, true)
  const tudo = [...partes, ...central, new Uint8Array(f.buffer)]
  const saida = new Uint8Array(tudo.reduce((s, b) => s + b.length, 0))
  let p = 0
  for (const b of tudo) { saida.set(b, p); p += b.length }
  return saida
}

function Checkout({ link, preco, oferta }: { link: string; preco: string; oferta: string }) {
  const [msg, setMsg] = useState('')
  if (!link) return null
  const mensagem = `Olá! Tudo bem? Aqui é da equipe ${oferta}.\n\nSeu certificado já está funcionando certinho! Pra garantir o seu de novo é só finalizar por aqui${preco ? ` (${preco})` : ''}:\n👉 ${link}\n\nAssim que o pagamento cair, você recebe o acesso no e-mail na hora. Qualquer dúvida é só chamar!`
  async function copiar(texto: string, ok: string) {
    try { await navigator.clipboard.writeText(texto); setMsg(ok) } catch { setMsg('Não deu para copiar. Selecione o link e copie na mão.') }
    setTimeout(() => setMsg(''), 2500)
  }
  return (
    <div style={S.card}>
      <h2 style={S.sub}>Link do checkout {preco && <span style={{ fontWeight: 400, color: '#52525b' }}>· {preco}</span>}</h2>
      <input style={{ ...S.input, fontSize: 13 }} readOnly value={link} onFocus={(e) => e.target.select()} />
      <div style={{ ...S.linha, marginTop: 10 }}>
        <button style={S.botao} onClick={() => copiar(link, 'Link copiado.')}>Copiar link</button>
        <button style={S.botaoLeve} onClick={() => copiar(mensagem, 'Mensagem copiada.')}>Copiar mensagem pro cliente</button>
        <a style={S.botaoLeve} href={link} target="_blank" rel="noreferrer">Abrir checkout</a>
      </div>
      {msg && <div style={S.ok}>{msg}</div>}
    </div>
  )
}

type Tent = { em: string; email: string; digitos: string; resultado: string; detalhe?: string; aparelho: string }
type ErroC = { em: string; pagina: string; tipo: string; mensagem: string; aparelho: string }
const RESULTADO: Record<string, { texto: string; cor: string }> = {
  ok: { texto: 'Entrou', cor: '#16a34a' },
  email_corrigido: { texto: 'Entrou (e-mail corrigido)', cor: '#16a34a' },
  email_nao_encontrado: { texto: 'E-mail sem compra', cor: '#dc2626' },
  celular_nao_bate: { texto: 'Celular não bate', cor: '#d97706' },
  reembolsado: { texto: 'Compra reembolsada', cor: '#6b7280' },
  muitas_tentativas: { texto: 'Bloqueado (muitas tentativas)', cor: '#dc2626' },
  email_invalido: { texto: 'E-mail incompleto', cor: '#d97706' },
  digitos_invalidos: { texto: 'Números incompletos', cor: '#d97706' },
  email_enviado: { texto: 'Pediu o acesso por e-mail', cor: '#2563eb' },
}

const NOMES_ETAPA: Record<string, string> = {
  visita: 'Entrou na página',
  quiz_iniciado: 'Começou o quiz',
  pergunta_1: 'Respondeu a 1ª pergunta',
  pergunta_2: 'Respondeu a 2ª pergunta',
  pergunta_3: 'Respondeu a 3ª pergunta',
  resultado_visto: 'Viu o resultado',
  nome_validado: 'Digitou o nome',
  modelo_escolhido: 'Escolheu o modelo',
  oferta_vista: 'Viu a oferta',
  clique_cta: 'Clicou em comprar',
  checkout_iniciado: 'Gerou o Pix',
  compra_confirmada: 'Pagou',
}

function Funil({ chamar }: { chamar: (acao: string, dados?: Record<string, unknown>) => Promise<{ periodo?: string; etapas?: string[]; porEtapa?: Record<string, Record<string, number>> }> }) {
  const [dias, setDias] = useState(1)
  const [dados, setDados] = useState<{ periodo?: string; etapas?: string[]; porEtapa?: Record<string, Record<string, number>> } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  async function carregar(d = dias) {
    setOcupado(true)
    try { setDados(await chamar('funil', { dias: d })) } finally { setOcupado(false) }
  }
  const variantes = Object.keys(dados?.porEtapa || {})
  return (
    <div style={S.card}>
      <h2 style={S.sub}>Funil do quiz</h2>
      <div style={S.linha}>
        {[[1, 'Hoje'], [2, 'Ontem e hoje'], [7, '7 dias'], [30, '30 dias']].map(([d, t]) => (
          <button key={d} style={{ ...S.botaoLeve, ...(dias === d && dados ? { background: '#18181b', color: '#fff' } : {}) }} disabled={ocupado}
            onClick={() => { setDias(d as number); carregar(d as number) }}>{t}</button>
        ))}
      </div>
      {ocupado && <p style={S.pequeno}>Carregando...</p>}
      {dados && !variantes.length && <p style={S.pequeno}>Nenhum dado nesse período.</p>}
      {dados && variantes.map((v) => {
        const c = dados.porEtapa![v]
        const etapas = dados.etapas || []
        const topo = c.visita || 1
        return (
          <div key={v} style={{ marginTop: 12 }}>
            {variantes.length > 1 && <p style={{ ...S.pequeno, fontWeight: 700 }}>Versão {v === 'padrao' ? 'padrão' : v}</p>}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr style={{ textAlign: 'left', color: '#71717a' }}><th style={{ padding: '4px 0' }}>Etapa</th><th>Pessoas</th><th>Do total</th><th>Perdeu da anterior</th></tr></thead>
              <tbody>
                {etapas.map((e, i) => {
                  const n = c[e] || 0
                  const antes = i ? c[etapas[i - 1]] || 0 : 0
                  const perda = i && antes ? ((antes - n) / antes) * 100 : null
                  return (
                    <tr key={e} style={{ borderTop: '1px solid #f4f4f5' }}>
                      <td style={{ padding: '5px 0' }}>{NOMES_ETAPA[e] || e}</td>
                      <td>{n.toLocaleString('pt-BR')}</td>
                      <td>{((n / topo) * 100).toFixed(1)}%</td>
                      <td style={{ color: perda !== null && perda >= 40 ? '#b91c1c' : undefined, fontWeight: perda !== null && perda >= 40 ? 700 : undefined }}>{perda === null ? '' : `${perda.toFixed(1)}%`}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      })}
      {dados?.periodo && <p style={{ ...S.pequeno, marginTop: 8 }}>Período: {dados.periodo}. Em vermelho, as etapas onde 40% ou mais desistiram.</p>}
    </div>
  )
}

function Diagnostico({ chamar }: { chamar: (acao: string, dados?: Record<string, unknown>) => Promise<{ tentativas?: Tent[]; erros?: ErroC[] }> }) {
  const [aberto, setAberto] = useState(false)
  const [aba, setAba] = useState<'falhas' | 'todas' | 'erros'>('falhas')
  const [dados, setDados] = useState<{ tentativas: Tent[]; erros: ErroC[] } | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [filtro, setFiltro] = useState('')

  async function carregar() {
    setCarregando(true)
    try { const j = await chamar('diagnostico'); setDados({ tentativas: j.tentativas || [], erros: j.erros || [] }) } catch {}
    setCarregando(false)
  }

  const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const tent = (dados?.tentativas || []).filter((t) => (aba === 'todas' || !['ok', 'email_corrigido'].includes(t.resultado)) && (!filtro || t.email.toLowerCase().includes(filtro.toLowerCase())))
  const resumo = (dados?.tentativas || []).reduce<Record<string, number>>((m, t) => { m[t.resultado] = (m[t.resultado] || 0) + 1; return m }, {})

  return (
    <div style={S.card}>
      <div style={{ ...S.linha, justifyContent: 'space-between' }}>
        <h2 style={{ ...S.sub, margin: 0 }}>Diagnóstico de acesso dos clientes</h2>
        <button style={S.botaoLeve} onClick={() => { setAberto(true); carregar() }}>{carregando ? 'Carregando...' : aberto ? 'Atualizar' : 'Abrir'}</button>
      </div>
      {aberto && dados && (
        <>
          <p style={{ ...S.pequeno, marginTop: 8 }}>
            Últimas {dados.tentativas.length} tentativas: {Object.entries(resumo).map(([k, v]) => `${RESULTADO[k]?.texto || k}: ${v}`).join(' · ') || 'nenhuma ainda'}
          </p>
          <div style={{ ...S.linha, margin: '10px 0' }}>
            {([['falhas', 'Só quem não entrou'], ['todas', 'Todas'], ['erros', `Erros no celular (${dados.erros.length})`]] as const).map(([k, t]) => (
              <button key={k} style={{ ...S.botaoLeve, ...(aba === k ? { background: '#18181b', color: '#fff' } : {}) }} onClick={() => setAba(k)}>{t}</button>
            ))}
          </div>
          {aba !== 'erros' && <input style={{ ...S.input, marginBottom: 8 }} placeholder="Filtrar por e-mail" value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
          <div style={{ maxHeight: 460, overflowY: 'auto' }}>
            {aba !== 'erros' && tent.map((t, i) => (
              <div key={i} style={{ borderTop: '1px solid #f4f4f5', padding: '8px 0', fontSize: 13 }}>
                <div style={{ ...S.linha, justifyContent: 'space-between' }}>
                  <b style={{ wordBreak: 'break-all' }}>{t.email || '(vazio)'}</b>
                  <span style={{ color: RESULTADO[t.resultado]?.cor || '#52525b', fontWeight: 700 }}>{RESULTADO[t.resultado]?.texto || t.resultado}</span>
                </div>
                <div style={S.pequeno}>
                  {quando(t.em)} · digitou <b>{t.digitos || '(nada)'}</b>{t.detalhe ? ` · ${t.detalhe}` : ''} · {t.aparelho}
                </div>
              </div>
            ))}
            {aba !== 'erros' && !tent.length && <p style={S.pequeno}>Nada por aqui.</p>}
            {aba === 'erros' && dados.erros.map((e, i) => (
              <div key={i} style={{ borderTop: '1px solid #f4f4f5', padding: '8px 0', fontSize: 13 }}>
                <b>{e.tipo === 'nao_carregou' ? 'Página não carregou' : e.tipo === 'whatsapp_bloqueado' ? 'Clicou no WhatsApp sem tentar entrar' : e.tipo}</b> · {e.pagina}
                <div style={S.pequeno}>{quando(e.em)} · {e.aparelho}</div>
                <div style={{ ...S.pequeno, wordBreak: 'break-word' }}>{e.mensagem}</div>
              </div>
            ))}
            {aba === 'erros' && !dados.erros.length && <p style={S.pequeno}>Nenhum erro registrado.</p>}
          </div>
          <p style={{ ...S.pequeno, marginTop: 8 }}>
            Dica: &quot;Celular não bate&quot; mostra o final do celular cadastrado na compra. &quot;E-mail sem compra&quot; quase sempre é e-mail digitado diferente do pagamento; busque o cliente pelo nome na Wiapy e crie o acesso na mão.
          </p>
        </>
      )}
    </div>
  )
}

function Importar({ chamar }: { chamar: (acao: string, dados?: Record<string, unknown>) => Promise<{ resultado?: { linha: string; ok: boolean; msg: string }[] }> }) {
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [res, setRes] = useState<{ linha: string; ok: boolean; msg: string }[] | null>(null)
  const [falha, setFalha] = useState('')
  async function enviar() {
    setOcupado(true); setFalha(''); setRes(null)
    try { const j = await chamar('importar', { texto }); setRes(j.resultado || []) } catch (e) { setFalha((e as Error).message) }
    setOcupado(false)
  }
  const ok = (res || []).filter((r) => r.ok).length
  return (
    <div style={S.card}>
      <h2 style={S.sub}>Importar vendas que não chegaram</h2>
      <p style={S.pequeno}>Uma venda por linha: ID da venda na Wiapy, e-mail, celular e, se tiver, R (RG) e/ou C (Coleção). Ex.: <code>6b16c22... cliente@gmail.com 11999998888 RC</code>. Venda que já existe não duplica.</p>
      <textarea style={{ ...S.input, minHeight: 140, fontFamily: 'monospace', fontSize: 12 }} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div style={{ marginTop: 10 }}>
        <button style={S.botao} disabled={ocupado || !texto.trim()} onClick={enviar}>{ocupado ? 'Importando...' : 'Importar'}</button>
      </div>
      {falha && <div style={S.erro}>{falha}</div>}
      {res && (
        <div style={{ marginTop: 10 }}>
          <div style={S.ok}>{ok} de {res.length} ok.</div>
          {res.filter((r) => !r.ok).map((r, i) => <div key={i} style={S.erro}>{r.linha} · {r.msg}</div>)}
        </div>
      )}
    </div>
  )
}

function ImportarCpf({ chamar }: { chamar: (acao: string, dados?: Record<string, unknown>) => Promise<{ lidas?: number; atualizadas?: number }> }) {
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function enviar(arquivo: File) {
    setOcupado(true)
    try {
      const linhas = JSON.parse(await arquivo.text()) as unknown[]
      let lidas = 0, atualizadas = 0
      for (let i = 0; i < linhas.length; i += 300) {
        const r = await chamar('importarCpf', { linhas: linhas.slice(i, i + 300) })
        lidas += r.lidas || 0
        atualizadas += r.atualizadas || 0
        setMsg(`Importando... ${Math.min(i + 300, linhas.length)} de ${linhas.length}`)
      }
      setMsg(`Pronto: ${lidas} vendas lidas, ${atualizadas} certificados com login por CPF liberado.`)
    } catch {
      setMsg('Arquivo inválido. Use o arquivo .json que o Claude mandou para este site.')
    } finally {
      setOcupado(false)
    }
  }
  return (
    <div style={S.card}>
      <h2 style={S.sub}>Importar CPFs das vendas antigas</h2>
      <p style={S.pequeno}>Escolha o arquivo .json deste site. Libera o login por nome + CPF para quem comprou antes.</p>
      <input type="file" accept=".json,application/json" disabled={ocupado} onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])} />
      {msg && <p style={{ ...S.pequeno, marginTop: 8, fontWeight: 700 }}>{msg}</p>}
    </div>
  )
}
