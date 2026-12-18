// Diagnóstico da área do cliente: guarda as tentativas de acesso (o que a pessoa digitou e por que
// não entrou) e os erros que aconteceram no celular dela. Aparece no painel /admin.
import * as banco from './banco'

export type Tentativa = {
  em: string
  email: string
  digitos: string
  resultado: 'ok' | 'email_nao_encontrado' | 'celular_nao_bate' | 'reembolsado' | 'email_corrigido' | 'muitas_tentativas' | 'email_invalido' | 'digitos_invalidos' | 'email_enviado'
  detalhe?: string
  aparelho: string
}

export type ErroCliente = {
  em: string
  pagina: string
  tipo: string
  mensagem: string
  aparelho: string
}

// Resume o "user agent" em algo legível: Android 10 · Chrome 90 · app do Instagram
export function resumoAparelho(ua: string): string {
  const u = ua || ''
  const partes: string[] = []
  const android = u.match(/Android\s([\d.]+)/)
  const ios = u.match(/(?:iPhone|iPad).*?OS\s([\d_]+)/)
  if (android) partes.push(`Android ${android[1]}`)
  else if (ios) partes.push(`iPhone iOS ${ios[1].replace(/_/g, '.')}`)
  else if (/Windows/.test(u)) partes.push('Windows')
  else if (/Mac OS X/.test(u)) partes.push('Mac')
  if (/Instagram/.test(u)) partes.push('app do Instagram')
  else if (/FBAN|FBAV|FB_IAB/.test(u)) partes.push('app do Facebook')
  else if (/WhatsApp/.test(u)) partes.push('WhatsApp')
  else if (/SamsungBrowser\/([\d.]+)/.test(u)) partes.push(`Samsung Internet ${u.match(/SamsungBrowser\/(\d+)/)![1]}`)
  else if (/CriOS\/(\d+)/.test(u)) partes.push(`Chrome ${u.match(/CriOS\/(\d+)/)![1]}`)
  else if (/Chrome\/(\d+)/.test(u)) partes.push(`Chrome ${u.match(/Chrome\/(\d+)/)![1]}`)
  else if (/Firefox\/(\d+)/.test(u)) partes.push(`Firefox ${u.match(/Firefox\/(\d+)/)![1]}`)
  else if (/Safari/.test(u)) partes.push('Safari')
  if (/; wv\)/.test(u)) partes.push('navegador interno')
  return partes.join(' · ') || u.slice(0, 80) || 'desconhecido'
}

export async function registrarTentativa(t: Omit<Tentativa, 'em'>) {
  try {
    await banco.guardarNaLista('diag:tentativas', JSON.stringify({ em: new Date().toISOString(), ...t }), 400)
  } catch {}
}

export async function registrarErro(e: Omit<ErroCliente, 'em'>) {
  try {
    await banco.guardarNaLista('diag:erros', JSON.stringify({ em: new Date().toISOString(), ...e }), 300)
  } catch {}
}

function lerItens<T>(lista: unknown[]): T[] {
  return lista
    .map((x) => { try { return (typeof x === 'string' ? JSON.parse(x) : x) as T } catch { return null } })
    .filter(Boolean) as T[]
}

export async function lerDiagnostico() {
  const [t, e] = await Promise.all([banco.lerLista('diag:tentativas', 400), banco.lerLista('diag:erros', 300)])
  return { tentativas: lerItens<Tentativa>(t as unknown[]), erros: lerItens<ErroCliente>(e as unknown[]) }
}

// Erros comuns de digitação no domínio do e-mail
const DOMINIOS: Record<string, string> = {
  'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.comm': 'gmail.com',
  'gmai.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com', 'gmail.com.br': 'gmail.com', 'gmeil.com': 'gmail.com', 'gimail.com': 'gmail.com', 'gmail.c': 'gmail.com',
  'hotmail.con': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'hotamil.com': 'hotmail.com', 'hormail.com': 'hotmail.com', 'homail.com': 'hotmail.com', 'hotmeil.com': 'hotmail.com', 'hotmail.cm': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'outloo.com': 'outlook.com',
  'yahoo.con': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.com.b': 'yahoo.com.br', 'yahoo.combr': 'yahoo.com.br',
  'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com', 'bol.com': 'bol.com.br', 'bol.con.br': 'bol.com.br',
}

export function emailsParecidos(email: string): string[] {
  const [user, dom] = email.split('@')
  if (!user || !dom) return []
  const saida = new Set<string>()
  const d = dom.replace(/\s/g, '').replace(/,/g, '.').replace(/\.+$/, '')
  if (d !== dom) saida.add(`${user}@${d}`)
  if (DOMINIOS[d]) saida.add(`${user}@${DOMINIOS[d]}`)
  saida.delete(email)
  return [...saida]
}
