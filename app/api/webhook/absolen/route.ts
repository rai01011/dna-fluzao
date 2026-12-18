// Formato da Wiapy: payment.id, payment.status, customer.email, customer.mobile_phone,
// checkout.id = produto, checkout.orderbump[] = bumps comprados, tracking.utm_*.
// O token vai no cabeçalho "Authorization: Bearer" (mesmo valor de ABSOLEN_WEBHOOK_TOKEN).
// Webhook da Absolen: avisa quando uma venda é aprovada (ou reembolsada).
// URL pra cadastrar na Absolen:  https://SEU-SITE/api/webhook/absolen
// Eventos: pedido_pago e reembolso. Token: o mesmo de ABSOLEN_WEBHOOK_TOKEN.
//
// Como ainda não vimos o formato exato do aviso da Absolen, este código
// procura os dados de forma flexível (e-mail, id do pedido, código do lead)
// e guarda os últimos 30 avisos crus em "webhook:log" pra conferência.
import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import * as banco from '@/lib/banco'
import { completarComLead, criarEntregaDaVenda, enviarEmailEntrega, guardarTelefone, lerLead, liberarExtras, revogarVenda, guardarCpf } from '@/lib/entrega'
import { registrarMetrica, sessaoValida, varianteValida } from '@/lib/metricas'

export const runtime = 'nodejs'
export const maxDuration = 60

type Obj = Record<string, unknown>

// Liga o evento da Absolen à sessão do quiz (para medir compra por sessão e por variante)
// Order bump "Coleção Completa dos 4 Certificados": procura pelo id do produto na Absolen ou pelo nome
// Order bump "LEVE TODOS OS ITENS ACIMA" (pacote): libera a Coleção e o RG juntos
const ID_PRODUTO_PACOTE = '6b24cb0c14bbf1ee845b6a64'
const ID_ABSOLEN_PACOTE = '[sem Absolen]' // mesmo bump na Absolen

const ID_PRODUTO_COLECAO = '6b24cb0b422cc8b612595904'
const ID_ABSOLEN_COLECAO = '[sem Absolen]' // mesmo bump na Absolen
function comprouColecao(corpo: unknown): boolean {
  const texto = JSON.stringify(corpo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return temId(texto, ID_PRODUTO_COLECAO) || temId(texto, ID_ABSOLEN_COLECAO) || temId(texto, ID_PRODUTO_PACOTE) || temId(texto, ID_ABSOLEN_PACOTE) || texto.includes('colecao completa') || texto.includes('leve todos os itens')
}

// Order bump "RG Tricolor": pelo id do produto (vem em payload.order.order_items) ou pelo nome
const ID_PRODUTO_RG = '6b24cb0b9faddfe3f53f1634'
const ID_ABSOLEN_RG = '[sem Absolen]' // mesmo bump na Absolen
function comprouRg(corpo: unknown): boolean {
  const texto = JSON.stringify(corpo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return temId(texto, ID_PRODUTO_RG) || temId(texto, ID_ABSOLEN_RG) || temId(texto, ID_PRODUTO_PACOTE) || temId(texto, ID_ABSOLEN_PACOTE) || /rg tricolor|rg vascaino|rg fluzao|rg bahea|leve todos os itens/.test(texto)
}

// id do produto no texto do aviso (ignora enquanto o id ainda não foi colado, ex.: '[ID DO BUMP...]')
function temId(texto: string, id: string): boolean {
  return !id.startsWith('[') && texto.includes(id.toLowerCase())
}

async function metricaDoLead(leadId: string | null, evento: 'checkout_iniciado' | 'compra_confirmada') {
  try {
    const lead = leadId ? await lerLead(leadId) : null
    if (!lead || !sessaoValida(lead.sessao)) return
    await registrarMetrica(evento, lead.sessao, varianteValida(lead.variante) ? lead.variante : 'padrao')
  } catch (e) {
    console.error('métrica do webhook:', e)
  }
}

// Percorre o JSON inteiro e devolve [caminho, valor] de cada campo
function campos(o: unknown, caminho = ''): [string, unknown][] {
  if (o === null || typeof o !== 'object') return [[caminho, o]]
  const saida: [string, unknown][] = []
  for (const [k, v] of Object.entries(o as Obj)) {
    const c = caminho ? `${caminho}.${k}` : k
    if (v !== null && typeof v === 'object') saida.push(...campos(v, c))
    else saida.push([c, v])
  }
  return saida
}

function acharEmail(todos: [string, unknown][]): string {
  const emails = todos.filter(([, v]) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
  // prefere o e-mail do cliente/comprador
  const doCliente = emails.find(([c]) => /(cliente|customer|comprador|buyer|aluno)/i.test(c))
  return String((doCliente || emails[0] || ['', ''])[1] || '')
}

// celular do comprador (a Absolen manda em payload.order.phone, ex.: 5592991325766)
// nome de quem pagou (Wiapy: customer.name), pra conferir com o nome do quiz
function acharNomeComprador(todos: [string, unknown][]): string {
  const achado = todos.find(([c, v]) =>
    typeof v === 'string' && /[A-Za-zÀ-ú]{2}/.test(v) && !v.includes('@') &&
    /(customer|cliente|comprador|buyer|payer)/i.test(c) && /(^|[._])(name|nome|full_?name|nome_?completo)$/i.test(c) &&
    !/(product|produto|item|offer|oferta|plan|checkout|bump|company|empresa)/i.test(c))
  return achado ? String(achado[1]) : ''
}

// CPF de quem pagou (Wiapy: customer.document)
function acharCpf(todos: [string, unknown][]): string {
  const achado = todos.find(([c, v]) => /(document|documento|cpf|tax_?id)/i.test(c) && v !== null && String(v).replace(/\D/g, '').length === 11)
  return achado ? String(achado[1]).replace(/\D/g, '') : ''
}

function acharTelefone(todos: [string, unknown][]): string {
  const achado = todos.find(([c, v]) => /(phone|telefone|celular|whatsapp)/i.test(c) && v !== null && String(v).replace(/\D/g, '').length >= 10)
  return achado ? String(achado[1]).replace(/\D/g, '') : ''
}

function acharIdVenda(todos: [string, unknown][], bruto: string): string {
  // Wiapy: o id da venda é payment.id (checkout.orderbump.N.id é do bump, não da venda)
  const wiapy = todos.find(([c, v]) => c === 'payment.id' && v)
  if (wiapy) return `wiapy_${wiapy[1]}`
  const preferidos = [/pedido.*id|id.*pedido/i, /order.*id|id.*order/i, /venda.*id|id.*venda/i, /transa/i, /^(data\.)?id$/i, /codigo|code/i]
  // ignora os itens do pedido (order_items[].product_id): o id do produto do bump não é o id da venda
  const doPedido = todos.filter(([c]) => !/(items?|produto|product)/i.test(c))
  for (const re of preferidos) {
    const achado = doPedido.find(([c, v]) => re.test(c) && (typeof v === 'string' || typeof v === 'number') && String(v).length > 0)
    if (achado) return String(achado[1])
  }
  // sem id no aviso: usa uma impressão digital do conteúdo
  return 'hash_' + crypto.createHash('sha256').update(bruto).digest('hex').slice(0, 24)
}

function tipoDoEvento(todos: [string, unknown][]): 'pago' | 'reembolso' | 'pendente' | 'outro' {
  const textos = todos
    .filter(([c]) => /(event|evento|tipo|type|status|situacao)/i.test(c))
    .map(([, v]) => String(v).toLowerCase())
    .join(' ')
  if (/(reembols|refund|chargeback|estorn|cancelad)/.test(textos)) return 'reembolso'
  // "unpaid" (Wiapy) tem "paid" dentro: precisa vir antes do teste de pago
  if (/unpaid|waiting_payment/.test(textos)) return 'pendente' // também pega payment_unpaid
  if (/(pedido_pago|pago|paid|aprovad|approved|complete)/.test(textos)) return 'pago'
  // pedido criado / PIX ou boleto gerado = a pessoa realmente abriu e preencheu o checkout
  if (/(pendente|pending|pix_gerado|boleto_gerado|aguardando|waiting)/.test(textos)) return 'pendente'
  return 'outro'
}

// Conferência: GET /api/webhook/absolen?token=SEU_TOKEN mostra os últimos avisos recebidos
export async function GET(req: NextRequest) {
  const esperado = process.env.ABSOLEN_WEBHOOK_TOKEN
  if (!esperado || req.nextUrl.searchParams.get('token') !== esperado) {
    return NextResponse.json({ erro: 'não autorizado' }, { status: 401 })
  }
  return NextResponse.json(await banco.lerLista('webhook:log', 30), { headers: { 'Cache-Control': 'no-store' } })
}

function tokenConfere(req: NextRequest, bruto: string, esperado: string): boolean {
  const candidatos: string[] = []
  for (const nome of ['authorization', 'x-token', 'x-webhook-token', 'x-wiapy-token', 'x-api-key', 'token']) {
    const v = req.headers.get(nome)
    if (v) candidatos.push(v.replace(/^(Bearer|Token)\s+/i, '').trim())
  }
  const daUrl = req.nextUrl.searchParams.get('token')
  if (daUrl) candidatos.push(daUrl)
  try {
    const corpo = JSON.parse(bruto) as Obj
    if (corpo && typeof corpo.token === 'string') candidatos.push(corpo.token)
  } catch {}
  const a = Buffer.from(esperado)
  return candidatos.some((c) => {
    const b = Buffer.from(c)
    return a.length === b.length && crypto.timingSafeEqual(a, b)
  })
}

export async function POST(req: NextRequest) {
  const bruto = await req.text()

  // Confere o token cadastrado na plataforma (Wiapy ou Absolen). Aceita nos formatos mais comuns:
  // "Authorization: Bearer TOKEN", cabeçalhos x-token / x-webhook-token / token, ?token= no link
  // ou o campo "token" no corpo do aviso.
  // Aceita a senha da Wiapy (ABSOLEN_WEBHOOK_TOKEN) e a da Absolen (ABSOLEN_WEBHOOK_TOKEN_2)
  const aceitos = [process.env.ABSOLEN_WEBHOOK_TOKEN, process.env.ABSOLEN_WEBHOOK_TOKEN_2].filter((t): t is string => !!t)
  if (aceitos.length && !aceitos.some((t) => tokenConfere(req, bruto, t))) {
    return NextResponse.json({ erro: 'não autorizado' }, { status: 401 })
  }
  let corpo: unknown
  try { corpo = JSON.parse(bruto) } catch { return NextResponse.json({ erro: 'JSON inválido' }, { status: 400 }) }

  await banco.guardarNaLista('webhook:log', JSON.stringify({ recebidoEm: new Date().toISOString(), corpo }), 30)

  const todos = campos(corpo)
  const tipo = tipoDoEvento(todos)
  const vendaId = acharIdVenda(todos, bruto)

  if (tipo === 'reembolso') {
    const ok = await revogarVenda(vendaId)
    return NextResponse.json({ ok: true, acao: ok ? 'revogado' : 'venda não encontrada' })
  }
  // o código do lead viaja no link do checkout (?src=dna_xxxxxxxxxxxx)
  let leadId = (bruto.match(/dna_[a-z0-9]{12}/) || [null])[0]
  const email = acharEmail(todos)
  const chaveEmailLead = email ? `email-lead:${email.toLowerCase().trim()}` : ''

  if (tipo === 'pendente') {
    await metricaDoLead(leadId, 'checkout_iniciado')
    // guarda o quiz desse e-mail: se o pagamento vier depois por outro pedido sem o src, ainda acha o nome
    if (leadId && chaveEmailLead) await banco.gravar(chaveEmailLead, leadId, 60 * 60 * 24 * 3)
    return NextResponse.json({ ok: true, acao: 'checkout iniciado registrado' })
  }
  if (tipo !== 'pago') return NextResponse.json({ ok: true, acao: 'ignorado' })

  // pagou por um pedido sem o src (gerou outro PIX, voltou depois): usa o quiz do mesmo e-mail
  if (!leadId && chaveEmailLead) leadId = await banco.ler<string>(chaveEmailLead)
  await metricaDoLead(leadId, 'checkout_iniciado') // cartão aprovado direto também conta como início
  await metricaDoLead(leadId, 'compra_confirmada')

  try {
    const colecao = comprouColecao(corpo)
    const rg = comprouRg(corpo)
    const telefone = acharTelefone(todos)
    const nomeComprador = acharNomeComprador(todos)
    const { entrega, nova } = await criarEntregaDaVenda({ vendaId, email, leadId, colecao, rg, telefone, nomeComprador })
    await guardarCpf(vendaId, acharCpf(todos), nomeComprador).catch((e) => console.error('cpf:', e))
    if (nova) await enviarEmailEntrega(entrega)
    // aviso reenviado de venda antiga (mais de 1 dia): só completa telefone/CPF, sem mandar e-mail de novo
    const antiga = !nova && Date.now() - new Date(entrega.criadoEm).getTime() > 86400000
    if (antiga) await guardarTelefone(vendaId, telefone)
    if (!nova && !antiga) {
      await guardarTelefone(vendaId, telefone)
      // venda que já existia esperando o nome e agora veio com o código do quiz: completa e manda o certificado
      const completada = leadId ? await completarComLead(vendaId, leadId, nomeComprador) : null
      // venda que já existia e agora veio com a Coleção e/ou o RG: libera
      const comExtras = colecao || rg ? await liberarExtras(vendaId, { colecao, rg }) : null
      const atualizada = comExtras || completada
      if (atualizada) await enviarEmailEntrega(atualizada)
    }
    return NextResponse.json({ ok: true, entrega: entrega.token, status: entrega.status, nova, colecao, rg })
  } catch (e) {
    console.error('Erro no webhook:', e)
    // 500 faz a Absolen tentar de novo
    return NextResponse.json({ erro: 'falha ao processar' }, { status: 500 })
  }
}