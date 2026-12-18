// Painel do administrador (/admin): buscar clientes, liberar acesso na mão,
// corrigir nome/modelo, liberar RG e Coleção, reenviar e-mail e cancelar.
// Senha: variável ADMIN_SENHA na Vercel (se não existir, vale o ABSOLEN_WEBHOOK_TOKEN).
import crypto from 'crypto'
import * as banco from './banco'
import { criarEntregaDaVenda, lerEntrega, novoId, type Entrega } from './entrega'
import { acharModelo } from './modelos'
import { limparNome } from './certificado'
import { formatarRegistro } from './rgDados'

export function senhaDoAdmin(): string {
  return process.env.ADMIN_SENHA || process.env.ABSOLEN_WEBHOOK_TOKEN || ''
}

export function senhaConfere(recebida: string): boolean {
  const esperada = senhaDoAdmin()
  if (!esperada || !recebida) return false
  const a = crypto.createHash('sha256').update(recebida).digest()
  const b = crypto.createHash('sha256').update(esperada).digest()
  return crypto.timingSafeEqual(a, b)
}

async function salvar(e: Entrega) {
  await banco.gravar(`entrega:${e.token}`, e)
}

export function resumoDaEntrega(e: Entrega) {
  return {
    token: e.token,
    vendaId: e.vendaId,
    email: e.email,
    telefone: e.telefone || '',
    nome: e.nome,
    modelo: e.modelo,
    edicao: e.edicao,
    data: e.data,
    status: e.status,
    rg: !!e.rg,
    rgRegistro: e.rgRegistro || '',
    rgMontado: !!e.rgFoto,
    colecao: !!e.colecao,
    correcoes: e.correcoes,
    emailEnviadoEm: e.emailEnviadoEm || '',
    criadoEm: e.criadoEm,
    link: `/certificado/${e.token}`,
  }
}

// Todas as entregas de um e-mail (inclusive canceladas, para o admin ver)
export async function buscarPorEmail(email: string): Promise<Entrega[]> {
  const tokens = await banco.lerConjunto(`email:${email.toLowerCase().trim()}`)
  const achadas: Entrega[] = []
  for (const t of tokens.slice(0, 30)) {
    const e = await lerEntrega(t)
    if (e) achadas.push(e)
  }
  return achadas.sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : -1))
}

export async function buscarPorVenda(vendaId: string): Promise<Entrega | null> {
  const limpo = vendaId.trim()
  for (const chave of [limpo, `wiapy_${limpo}`]) {
    const token = await banco.ler<string>(`venda:${chave}`)
    const e = token ? await lerEntrega(token) : null
    if (e) return e
  }
  return null
}

// Acesso criado na mão (cliente que não chegou pelo webhook, cortesia, troca...)
export async function criarManual(d: {
  email: string
  telefone: string
  nome: string
  modelo: string
  rg: boolean
  colecao: boolean
}): Promise<Entrega> {
  const vendaId = novoId('manual', 12)
  const { entrega } = await criarEntregaDaVenda({
    vendaId,
    email: d.email,
    leadId: null,
    rg: d.rg,
    colecao: d.colecao,
    telefone: d.telefone.replace(/\D/g, ''),
  })
  const nome = limparNome(d.nome || '')
  const modelo = acharModelo(d.modelo) ? d.modelo : entrega.modelo
  if ((nome.match(/\p{L}/gu) || []).length >= 2) {
    entrega.nome = nome
    entrega.modelo = modelo
    entrega.status = 'pronto'
  } else {
    entrega.modelo = modelo
  }
  await salvar(entrega)
  await banco.guardarNaLista('admin:manuais', entrega.token, 200)
  return entrega
}

export async function atualizar(token: string, m: {
  nome?: string
  modelo?: string
  rg?: boolean
  colecao?: boolean
  telefone?: string
  email?: string
  zerarCorrecoes?: boolean
  status?: 'ativo' | 'revogado'
}): Promise<{ ok: true; entrega: Entrega } | { ok: false; erro: string }> {
  const e = await lerEntrega(token)
  if (!e) return { ok: false, erro: 'Certificado não encontrado.' }

  if (typeof m.nome === 'string') {
    const n = limparNome(m.nome)
    if (n && (n.match(/\p{L}/gu) || []).length < 2) return { ok: false, erro: 'Nome inválido.' }
    e.nome = n
  }
  if (typeof m.modelo === 'string' && m.modelo) {
    if (!acharModelo(m.modelo)) return { ok: false, erro: 'Modelo inválido.' }
    e.modelo = m.modelo
  }
  if (typeof m.colecao === 'boolean') e.colecao = m.colecao
  if (typeof m.rg === 'boolean') {
    e.rg = m.rg
    if (m.rg && !e.rgRegistro) e.rgRegistro = formatarRegistro(await banco.somar('rg:numero'))
  }
  if (typeof m.telefone === 'string') e.telefone = m.telefone.replace(/\D/g, '') || undefined
  if (typeof m.email === 'string') {
    const novo = m.email.toLowerCase().trim()
    if (novo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novo)) return { ok: false, erro: 'E-mail inválido.' }
    if (novo && novo !== e.email) {
      e.email = novo
      await banco.adicionarNoConjunto(`email:${novo}`, e.token)
    }
  }
  if (m.zerarCorrecoes) e.correcoes = 0

  if (m.status === 'revogado') e.status = 'revogado'
  else if (e.status !== 'revogado' || m.status === 'ativo') e.status = e.nome ? 'pronto' : 'aguardando_dados'

  await salvar(e)
  return { ok: true, entrega: e }
}

export async function ultimosManuais(): Promise<Entrega[]> {
  const tokens = (await banco.lerLista('admin:manuais', 30)) as string[]
  const lista: Entrega[] = []
  for (const t of tokens) {
    const e = await lerEntrega(String(t))
    if (e) lista.push(e)
  }
  return lista
}
