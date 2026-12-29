// Tudo o que acontece depois do pagamento: numeração, data, e-mail e arquivo.
import crypto from 'crypto'
import { CONFIG } from './config'
import { acharModelo, MODELOS } from './modelos'
import sharp from 'sharp'
import { gerarFrente, gerarVerso } from './rg'
import { ANO_FUNDACAO, LEMAS_RG, anoValido, formatarRegistro } from './rgDados'
import * as banco from './banco'
import {
  anoBrasil, dataHojeBrasil, formatarEdicao, gerarCertificadoFinal, gerarPdf,
  limparNome, nomeNoCertificado, primeiroNome,
} from './certificado'

const TRINTA_DIAS = 60 * 60 * 24 * 30

export type Lead = {
  id: string
  nome: string
  modelo: string
  respostas: string[]
  sessao?: string // código aleatório da sessão (métricas do funil)
  variante?: string // variante do experimento comercial
  maisUmDe?: string // "mais um certificado": token do certificado de quem já era cliente
  criadoEm: string
}

export type Entrega = {
  token: string
  vendaId: string
  email: string
  nome: string // vazio enquanto o cliente não confirmar o nome
  modelo: string
  edicao: string
  data: string
  status: 'aguardando_dados' | 'pronto' | 'revogado'
  colecao?: boolean // comprou o order bump "Coleção Completa dos 4 Certificados"
  telefone?: string // só dígitos, vem da Absolen; trava da página /meu-certificado
  cpf4?: string // 4 últimos do CPF de quem pagou (login por nome + CPF)
  nome1?: string // primeiro nome de quem pagou, sem acento e minúsculo
  lema?: string // frase escolhida na pergunta 3 do quiz (vai no verso do RG)
  rg?: boolean // comprou o order bump "RG Tricolor"
  rgRegistro?: string // COR-000123, criado quando o RG é liberado
  rgDesde?: string // "torcedor desde" (ano)
  rgLema?: string // lema escolhido no formulário do RG
  rgFoto?: boolean // a foto fica guardada à parte em rgfoto:<token>
  rgEdicoes?: number
  raiz?: string // "mais um certificado": token do primeiro certificado do cliente
  correcoes: number
  emailEnviadoEm?: string
  criadoEm: string
}

export function novoId(prefixo: string, tamanho = 12): string {
  const letras = 'abcdefghijkmnpqrstuvwxyz23456789'
  const bytes = crypto.randomBytes(tamanho)
  let s = ''
  for (let i = 0; i < tamanho; i++) s += letras[bytes[i] % letras.length]
  return `${prefixo}_${s}`
}

// ── Lead (quem fez o quiz) ───────────────────────────────────
export async function salvarLead(dados: Omit<Lead, 'id' | 'criadoEm'>): Promise<Lead> {
  const lead: Lead = { ...dados, id: novoId('dna'), criadoEm: new Date().toISOString() }
  await banco.gravar(`lead:${lead.id}`, lead, TRINTA_DIAS)
  return lead
}

export async function lerLead(id: string): Promise<Lead | null> {
  if (!/^dna_[a-z0-9]{12}$/.test(id)) return null
  return banco.ler<Lead>(`lead:${id}`)
}

// ── Entrega ──────────────────────────────────────────────────
export async function lerEntrega(token: string): Promise<Entrega | null> {
  if (!/^cert_[a-z0-9]{24}$/.test(token)) return null
  return banco.ler<Entrega>(`entrega:${token}`)
}

async function salvarEntrega(e: Entrega) {
  await banco.gravar(`entrega:${e.token}`, e)
}

// ── Segurança do nome vindo do quiz ──────────────────────────
// O código do quiz (?src=dna_...) viaja no link do checkout. Se alguém copia esse link e
// repassa, a compra de outra pessoa chegaria com o quiz (e o nome) de quem mandou.
// Por isso o nome do quiz só gera o certificado direto quando dá pra confiar nele:
//  - quiz já usado em outra compra: ignora (o cliente digita o nome dele);
//  - nome do comprador não tem nenhuma palavra em comum com o do quiz (presente ou link
//    repassado): o nome vem só preenchido e o cliente confirma antes de gerar.
const PARTICULAS = new Set(['das', 'dos', 'del', 'van', 'von'])
function palavras(nome: string): string[] {
  return String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z]+/).filter((p) => p.length >= 3 && !PARTICULAS.has(p))
}
export function nomesBatem(a: string, b: string): boolean {
  const pa = new Set(palavras(a))
  return palavras(b).some((p) => pa.has(p))
}
async function usoDoLead(lead: Lead | null, nomeComprador?: string): Promise<'pronto' | 'sugestao' | 'ignorar'> {
  if (!lead) return 'ignorar'
  if (await banco.ler<string>(`lead:${lead.id}:entrega`)) return 'ignorar'
  if (lead.maisUmDe) return 'pronto' // o cliente digitou o nome da outra pessoa de propósito
  if (nomeComprador && palavras(nomeComprador).length && !nomesBatem(nomeComprador, lead.nome)) return 'sugestao'
  return 'pronto'
}

// Chamado pelo webhook quando a venda é aprovada.
// Gera o número de edição e a data NA HORA DO PAGAMENTO (horário de Brasília).
export async function criarEntregaDaVenda(v: {
  vendaId: string
  email: string
  leadId: string | null
  colecao?: boolean
  rg?: boolean
  telefone?: string
  nomeComprador?: string
}): Promise<{ entrega: Entrega; nova: boolean }> {
  // Nunca processa a mesma venda 2 vezes (a Absolen pode reenviar o aviso)
  const token = novoId('cert', 24)
  const primeira = await banco.gravarSeNaoExiste(`venda:${v.vendaId}`, token)
  if (!primeira) {
    // Outro aviso da mesma venda já está sendo processado: espera e devolve o mesmo
    for (let i = 0; i < 4; i++) {
      const existente = await banco.ler<string>(`venda:${v.vendaId}`)
      const e = existente ? await lerEntrega(existente) : null
      if (e) return { entrega: e, nova: false }
      await new Promise((r) => setTimeout(r, 700))
    }
    throw new Error(`Venda ${v.vendaId} em processamento, tente de novo`)
  }

  const doQuiz = v.leadId ? await lerLead(v.leadId) : null
  const uso = await usoDoLead(doQuiz, v.nomeComprador)
  const lead = uso === 'ignorar' ? null : doQuiz
  const ano = anoBrasil()
  const numero = await banco.somar(`edicao:${ano}`)

  const entrega: Entrega = {
    token,
    vendaId: v.vendaId,
    email: v.email.toLowerCase().trim(),
    nome: lead ? limparNome(lead.nome) : '',
    modelo: lead && acharModelo(lead.modelo) ? lead.modelo : 'bicampeao',
    edicao: formatarEdicao(ano, numero),
    data: dataHojeBrasil(),
    status: lead && uso === 'pronto' ? 'pronto' : 'aguardando_dados',
    colecao: !!v.colecao,
    telefone: v.telefone || undefined,
    lema: lead && LEMAS_RG.includes(lead.respostas?.[2]) ? lead.respostas[2] : undefined,
    rg: !!v.rg,
    rgRegistro: v.rg ? await novoRegistroRg() : undefined,
    raiz: lead?.maisUmDe || undefined,
    correcoes: 0,
    criadoEm: new Date().toISOString(),
  }
  await salvarEntrega(entrega)
  if (entrega.raiz) await banco.adicionarNoConjunto(`filhos:${entrega.raiz}`, token)
  if (entrega.email) await banco.adicionarNoConjunto(`email:${entrega.email}`, token)
  if (lead) await banco.gravar(`lead:${lead.id}:entrega`, token, TRINTA_DIAS)
  return { entrega, nova: true }
}

async function novoRegistroRg(): Promise<string> {
  return formatarRegistro(await banco.somar('rg:numero'))
}

// Libera os order bumps (Coleção Completa e/ou RG) numa venda que já existe
// (aviso repetido ou liberação manual). Devolve a entrega só se mudou alguma coisa.
export async function liberarExtras(vendaId: string, extras: { colecao?: boolean; rg?: boolean }): Promise<Entrega | null> {
  const token = await banco.ler<string>(`venda:${vendaId}`)
  const e = token ? await lerEntrega(token) : null
  if (!e || e.status === 'revogado') return null
  let mudou = false
  if (extras.colecao && !e.colecao) { e.colecao = true; mudou = true }
  if (extras.rg && !e.rg) {
    e.rg = true
    e.rgRegistro = e.rgRegistro || await novoRegistroRg()
    mudou = true
  }
  if (!mudou) return null
  await salvarEntrega(e)
  return e
}

// ── RG Tricolor ───────────────────────────────────────────
// O cliente manda o ano, o lema e a foto (jpg já recortado no navegador).
export async function salvarRg(
  token: string, dados: { desde: string; lema: string; foto: Buffer | null }
): Promise<{ ok: true; entrega: Entrega } | { ok: false; erro: string }> {
  const e = await lerEntrega(token)
  if (!e || e.status !== 'pronto' || !e.rg) return { ok: false, erro: 'RG não disponível para este pedido.' }
  if (!anoValido(dados.desde, Number(anoBrasil()))) return { ok: false, erro: `Digite um ano entre ${ANO_FUNDACAO} e ${anoBrasil()}.` }
  if (!LEMAS_RG.includes(dados.lema)) return { ok: false, erro: 'Escolha um lema.' }
  if ((e.rgEdicoes || 0) >= 10) return { ok: false, erro: `Você já alterou o RG várias vezes. Fale com o suporte: ${CONFIG.emailSuporte}` }
  if (!dados.foto && !e.rgFoto) return { ok: false, erro: 'Escolha uma foto.' }
  if (dados.foto) {
    // guarda pequena (3x4 em 740 x 1010) pra caber no banco
    const foto = await sharp(dados.foto).rotate().resize(740, 1010, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer()
    await banco.gravar(`rgfoto:${token}`, foto.toString('base64'))
    e.rgFoto = true
  }
  e.rgDesde = dados.desde
  e.rgLema = dados.lema
  e.rgEdicoes = (e.rgEdicoes || 0) + 1
  await salvarEntrega(e)
  return { ok: true, entrega: e }
}

export function rgMontado(e: Entrega): boolean {
  return !!(e.rg && e.rgFoto && e.rgDesde && e.rgLema)
}

export async function arquivosDoRg(e: Entrega): Promise<{ frente: Buffer; verso: Buffer }> {
  const base64 = await banco.ler<string>(`rgfoto:${e.token}`)
  const dados = {
    nome: nomeNoCertificado(e.nome),
    registro: e.rgRegistro || '',
    desde: e.rgDesde || '',
    data: e.data,
    lema: e.rgLema || e.lema || LEMAS_RG[0],
    foto: base64 ? Buffer.from(base64, 'base64') : null,
  }
  const [frente, verso] = await Promise.all([gerarFrente(dados), gerarVerso(dados)])
  return { frente, verso }
}

// Venda que chegou sem o código do quiz (ficou "aguardando_dados"): completa com o nome
// e o modelo do quiz. Devolve a entrega só se mudou alguma coisa.
export async function completarComLead(vendaId: string, leadId: string, nomeComprador?: string): Promise<Entrega | null> {
  const token = await banco.ler<string>(`venda:${vendaId}`)
  const e = token ? await lerEntrega(token) : null
  const lead = await lerLead(leadId)
  if (!e || !lead || e.status !== 'aguardando_dados') return null
  const uso = await usoDoLead(lead, nomeComprador)
  if (uso === 'ignorar') return null
  e.nome = limparNome(lead.nome)
  if (acharModelo(lead.modelo)) e.modelo = lead.modelo
  if (LEMAS_RG.includes(lead.respostas?.[2])) e.lema = lead.respostas[2]
  await banco.gravar(`lead:${lead.id}:entrega`, e.token, TRINTA_DIAS)
  if (uso === 'sugestao') { await salvarEntrega(e); return null } // só preenche; o cliente confirma
  e.status = 'pronto'
  await salvarEntrega(e)
  return e
}

// Guarda o celular numa venda que já existia sem ele (aviso repetido).
export async function guardarTelefone(vendaId: string, telefone: string): Promise<void> {
  if (!telefone) return
  const token = await banco.ler<string>(`venda:${vendaId}`)
  const e = token ? await lerEntrega(token) : null
  if (!e || e.telefone) return
  e.telefone = telefone
  await salvarEntrega(e)
}

// Página /meu-certificado: e-mail da compra + 4 últimos dígitos do celular do checkout.
// Vendas antigas, de antes de guardarmos o celular, abrem só com o e-mail.
export async function acharPorEmailETelefone(email: string, digitos: string): Promise<Entrega[]> {
  const tokens = await banco.lerConjunto(`email:${email.toLowerCase().trim()}`)
  const achadas: Entrega[] = []
  for (const t of tokens.slice(0, 10)) {
    const e = await lerEntrega(t)
    if (!e || e.status === 'revogado') continue
    if (e.telefone && !e.telefone.endsWith(digitos)) continue
    achadas.push(e)
  }
  return achadas
}

// Reembolso / chargeback: bloqueia o download.
export async function revogarVenda(vendaId: string): Promise<boolean> {
  const token = await banco.ler<string>(`venda:${vendaId}`)
  const e = token ? await lerEntrega(token) : null
  if (!e) return false
  e.status = 'revogado'
  await salvarEntrega(e)
  return true
}

// Junta os certificados extras ("mais um certificado") de quem entrou na área do cliente,
// mesmo que tenham sido pagos com outro CPF ou e-mail.
export async function comExtrasDaConta(lista: Entrega[]): Promise<Entrega[]> {
  const todas = new Map(lista.map((e) => [e.token, e]))
  for (const e of lista) {
    for (const t of (await banco.lerConjunto(`filhos:${e.token}`)).slice(0, 30)) {
      if (todas.has(t)) continue
      const filho = await lerEntrega(t)
      if (filho && filho.status !== 'revogado') todas.set(t, filho)
    }
  }
  return [...todas.values()].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

// Correção de nome: aceita erro de digitação e sobrenome a mais ou a menos,
// mas não a troca para outra pessoa (pra isso existe o "mais um certificado").
function parecidas(a: string, b: string): boolean {
  if (Array.from(a).sort().join('') === Array.from(b).sort().join('')) return true // letras trocadas de lugar
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const nova = [i]
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    linha = nova
  }
  return linha[b.length] <= Math.max(1, Math.floor(Math.max(a.length, b.length) / 3))
}
export function mesmaPessoa(antigo: string, novo: string): boolean {
  const separar = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean)
  const a = separar(antigo)
  const b = separar(novo)
  if (!a.length || !b.length || a.join('') === b.join('')) return true
  return b.some((p) => parecidas(a[0], p)) || a.some((p) => parecidas(b[0], p))
}

// Cliente confirma (ou corrige) o nome e o modelo na página do certificado.
export async function confirmarDados(
  token: string, nome: string, modelo: string
): Promise<{ ok: true; entrega: Entrega } | { ok: false; erro: string }> {
  const e = await lerEntrega(token)
  if (!e || e.status === 'revogado') return { ok: false, erro: 'Certificado não encontrado.' }
  if (!acharModelo(modelo)) return { ok: false, erro: 'Modelo inválido.' }
  const n = limparNome(nome)
  if ((n.match(/\p{L}/gu) || []).length < 2) return { ok: false, erro: 'Digite um nome válido.' }

  if (e.status === 'pronto') {
    if (e.correcoes >= CONFIG.correcoesPermitidas) {
      return { ok: false, erro: `Você já usou as ${CONFIG.correcoesPermitidas} correções. Fale com o suporte: ${CONFIG.emailSuporte}` }
    }
    if (CONFIG.maisUm.ativo && !mesmaPessoa(e.nome, n)) {
      return { ok: false, erro: `A correção é só para erro de digitação. Para colocar o nome de outra pessoa, volte e toque em "Fazer mais um certificado", por ${CONFIG.maisUm.preco}. Se foi engano, escreva para ${CONFIG.emailSuporte}` }
    }
    e.correcoes += 1
  }
  e.nome = n
  e.modelo = modelo
  e.status = 'pronto'
  await salvarEntrega(e)
  return { ok: true, entrega: e }
}

// Modelos que esse cliente pode baixar: o escolhido ou, com a Coleção, os 4.
export function modelosLiberados(e: Entrega): string[] {
  return e.colecao ? MODELOS.map((m) => m.id) : [e.modelo]
}

export async function arquivoDoCertificado(e: Entrega, formato: 'jpg' | 'pdf', modeloId?: string): Promise<Buffer> {
  const id = modeloId && modelosLiberados(e).includes(modeloId) ? modeloId : e.modelo
  const modelo = acharModelo(id)!
  const jpg = await gerarCertificadoFinal({ modelo, nome: e.nome, data: e.data, edicao: e.edicao })
  return formato === 'pdf' ? gerarPdf(jpg) : jpg
}

export function linkDoCertificado(token: string): string {
  return `${CONFIG.siteUrl}/certificado/${token}`
}

// ── E-mail (Resend) ──────────────────────────────────────────
export async function enviarEmailEntrega(e: Entrega): Promise<boolean> {
  const chave = process.env.RESEND_API_KEY
  if (!chave || !e.email) {
    console.warn('E-mail não enviado (sem RESEND_API_KEY ou sem e-mail):', e.token)
    return false
  }

  const link = linkDoCertificado(e.token)
  const pronto = e.status === 'pronto'
  const ola = e.nome && pronto ? `Olá, ${primeiroNome(e.nome)}!` : 'Olá, tricolor!'
  const assunto = pronto
    ? '💙❤️ Seu Certificado de Tricolor Raiz chegou!'
    : '💙❤️ Falta só um passo para o seu Certificado de Tricolor Raiz'
  const texto = pronto && e.colecao
    ? `Sua <b>Coleção Completa</b> já está pronta: os 4 modelos do certificado <b>${e.edicao}</b>, em nome de <b>${nomeNoCertificado(e.nome)}</b>. Os 4 PDFs em alta qualidade vão anexados neste e-mail e você também pode baixar pelo botão abaixo.`
    : pronto
    ? `Seu certificado <b>${e.edicao}</b> já está pronto, em nome de <b>${nomeNoCertificado(e.nome)}</b>. O PDF em alta qualidade vai anexado neste e-mail e você também pode baixar pelo botão abaixo.`
    : 'Seu pagamento foi confirmado! Agora é só clicar no botão abaixo, conferir o nome e escolher o modelo. Seu certificado fica pronto na hora.'
  const botao = pronto
    ? (e.colecao ? 'VER E BAIXAR MEUS 4 CERTIFICADOS' : 'VER E BAIXAR MEU CERTIFICADO')
    : 'PERSONALIZAR MEU CERTIFICADO'
  const avisoRg = e.rg
    ? `<p style="margin:0 0 22px;padding:12px 14px;background:#f3ecd9;color:#1a1a1a;border-left:4px solid #c9a43a;border-radius:10px">🪪 <b>Seu RG Tricolor também está liberado!</b> ${pronto ? 'Na mesma página do certificado' : 'Assim que gerar o certificado, na mesma página'} você coloca sua foto e o ano em que virou tricolor, e ele sai na hora, pronto para imprimir e plastificar.</p>`
    : ''

  const html = `
  <div style="background:#0c0c0c;padding:28px 12px;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:520px;margin:0 auto;background:#fffaf0;border-radius:14px;overflow:hidden;border:3px solid #d4af37">
      <div style="background:#111111;color:#ffffff;text-align:center;padding:18px;font-weight:900;letter-spacing:2px;font-size:20px;border-bottom:6px solid #D7192A">DNA FLUZÃO</div>
      <div style="padding:26px 24px;color:#1a1a1a;font-size:16px;line-height:1.55">
        <p style="margin:0 0 12px;font-size:19px;font-weight:700">${ola}</p>
        <p style="margin:0 0 22px">${texto}</p>
        ${avisoRg}
        <p style="text-align:center;margin:0 0 22px">
          <a href="${link}" style="display:inline-block;background:#111111;color:#fff;text-decoration:none;font-weight:900;padding:16px 26px;border-radius:10px">${botao}</a>
        </p>
        <p style="margin:0;font-size:13px;color:#6d5d60">Guarde este e-mail: o botão acima sempre leva ao seu certificado.<br>Dúvidas? Responda este e-mail ou escreva para ${CONFIG.emailSuporte}</p>
      </div>
      <div style="background:#6b1022;color:#e3e3e3;text-align:center;padding:12px;font-size:12px">Vamos, Flu! Aqui é Fluminense!<br>Produto comemorativo independente, sem vínculo oficial com o Fluminense Football Club.</div>
    </div>
  </div>`

  const anexos: { filename: string; content: string }[] = []
  if (pronto) {
    for (const id of modelosLiberados(e)) {
      const pdf = await arquivoDoCertificado(e, 'pdf', id)
      const sufixo = e.colecao ? `-${acharModelo(id)!.nome.replace(/\s+/g, '-')}` : ''
      anexos.push({ filename: `Certificado-Tricolor-Raiz-${e.edicao}${sufixo}.pdf`, content: pdf.toString('base64') })
    }
  }

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: CONFIG.emailRemetente,
      to: [e.email],
      reply_to: CONFIG.emailSuporte,
      subject: assunto,
      html,
      attachments: anexos,
    }),
  })
  if (!r.ok) {
    console.error('Resend recusou o e-mail:', r.status, await r.text())
    return false
  }
  e.emailEnviadoEm = new Date().toISOString()
  await salvarEntrega(e)
  return true
}

// Login por primeiro nome + 4 últimos do CPF de quem pagou
export function nomeChave(nome: string): string {
  return (nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s]/g, ' ').trim().split(/\s+/)[0] || ''
}

export async function guardarCpf(vendaId: string, cpf: string, nomeComprador: string): Promise<void> {
  const d = (cpf || '').replace(/\D/g, '')
  const n1 = nomeChave(nomeComprador)
  if (d.length < 4 || !n1) return
  const token = await banco.ler<string>(`venda:${vendaId}`)
  const e = token ? await lerEntrega(token) : null
  if (!e) return
  const cpf4 = d.slice(-4)
  if (e.cpf4 === cpf4 && e.nome1 === n1) return
  e.cpf4 = cpf4
  e.nome1 = n1
  await salvarEntrega(e)
  await banco.adicionarNoConjunto(`cpf4:${cpf4}`, e.token)
}

export async function acharPorNomeECpf(nome: string, cpf4: string): Promise<Entrega[]> {
  const n1 = nomeChave(nome)
  if (!n1 || !/^\d{4}$/.test(cpf4)) return []
  const tokens = await banco.lerConjunto(`cpf4:${cpf4}`)
  const achadas: Entrega[] = []
  for (const t of tokens.slice(0, 60)) {
    const e = await lerEntrega(t)
    if (e && e.cpf4 === cpf4 && e.nome1 === n1) achadas.push(e)
  }
  return achadas
}

// Vendas antigas: grava nome + CPF nas entregas do e-mail (importação pelo /admin)
export async function importarCpfPorEmail(email: string, cpf: string, nome: string): Promise<number> {
  const d = (cpf || '').replace(/\D/g, '')
  const n1 = nomeChave(nome)
  if (d.length < 4 || !n1) return 0
  const cpf4 = d.slice(-4)
  let n = 0
  for (const t of (await banco.lerConjunto(`email:${email.toLowerCase().trim()}`)).slice(0, 10)) {
    const e = await lerEntrega(t)
    if (!e || e.cpf4) continue
    e.cpf4 = cpf4
    e.nome1 = n1
    await salvarEntrega(e)
    await banco.adicionarNoConjunto(`cpf4:${cpf4}`, e.token)
    n++
  }
  return n
}
