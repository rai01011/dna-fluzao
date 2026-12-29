// Página /meu-certificado: o cliente abre o certificado sem depender do e-mail.
// POST { email, digitos } -> { links: ["/certificado/cert_..."] }
// Trava: e-mail da compra + 4 últimos dígitos do celular informado no checkout.
// Toda tentativa fica registrada (o que foi digitado e por que não entrou) no painel /admin.
import { NextRequest, NextResponse } from 'next/server'
import * as banco from '@/lib/banco'
import { acharPorNomeECpf, comExtrasDaConta, enviarEmailEntrega, lerEntrega, nomeChave, type Entrega } from '@/lib/entrega'
import { emailsParecidos, registrarTentativa, resumoAparelho, type Tentativa } from '@/lib/diagnostico'

export const runtime = 'nodejs'
export const maxDuration = 60

async function comprasDoEmail(email: string): Promise<Entrega[]> {
  const tokens = await banco.lerConjunto(`email:${email}`)
  const lista: Entrega[] = []
  for (const t of tokens.slice(0, 40)) {
    const e = await lerEntrega(t)
    if (e) lista.push(e)
  }
  return lista
}

export async function POST(req: NextRequest) {
  const corpo = await req.json().catch(() => ({}))

  // Login novo: primeiro nome + 4 últimos do CPF de quem pagou
  if (corpo?.modo === 'cpf') {
    const nomeDigitado = String(corpo?.nome || '').slice(0, 80)
    const cpf4 = String(corpo?.cpf4 || '').replace(/\D/g, '')
    const aparelhoCpf = resumoAparelho(req.headers.get('user-agent') || '')
    const anotarCpf = (resultado: Tentativa['resultado'], detalhe?: string) =>
      registrarTentativa({ email: `[cpf] ${nomeDigitado}`.slice(0, 120), digitos: cpf4.slice(0, 12), resultado, detalhe, aparelho: aparelhoCpf })
    if (!nomeChave(nomeDigitado) || cpf4.length !== 4) {
      return NextResponse.json({ codigo: 'dados_incompletos', erro: 'Digite seu primeiro nome e os 4 últimos números do CPF.' }, { status: 400 })
    }
    const ipCpf = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'sem-ip'
    const chaveIpCpf = `limite:cpf-erro-ip:${ipCpf}`
    if ((Number(await banco.ler<number>(chaveIpCpf)) || 0) >= 30) {
      await anotarCpf('muitas_tentativas', 'login por CPF')
      return NextResponse.json({ codigo: 'muitas_tentativas', erro: 'Muitas tentativas erradas. Aguarde 1 hora.' }, { status: 429 })
    }
    const achadas = await acharPorNomeECpf(nomeDigitado, cpf4)
    const ativas = achadas.filter((e) => e.status !== 'revogado')
    if (!ativas.length) {
      await banco.somar(chaveIpCpf, 3600)
      await anotarCpf(achadas.length ? 'reembolsado' : 'email_nao_encontrado', 'login por nome + CPF')
      return NextResponse.json(achadas.length
        ? { codigo: 'reembolsado', erro: 'Essa compra foi cancelada ou reembolsada.' }
        : { codigo: 'cpf_nao_encontrado', erro: 'Não achamos compra com esse nome e CPF.' }, { status: 404 })
    }
    await anotarCpf('ok', 'entrou por nome + CPF')
    const minhas = (await comExtrasDaConta(ativas)).slice(0, 40)
    return NextResponse.json({ links: minhas.map((e) => `/certificado/${e.token}`), nomes: minhas.map((e) => e.nome) })
  }
  const digitado = String(corpo?.email || '')
  let email = digitado.toLowerCase().replace(/\s/g, '')
  const digitos = String(corpo?.digitos || '').replace(/\D/g, '')
  const aparelho = resumoAparelho(req.headers.get('user-agent') || '')
  const anotar = (resultado: Tentativa['resultado'], detalhe?: string) =>
    registrarTentativa({ email: digitado.slice(0, 120), digitos: String(corpo?.digitos || '').slice(0, 12), resultado, detalhe, aparelho })

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await anotar('email_invalido')
    return NextResponse.json({ codigo: 'email_invalido', erro: 'Digite o e-mail usado na compra (ex.: seunome@gmail.com).' }, { status: 400 })
  }
  // "Mandar o acesso pro meu e-mail": não precisa do celular, o link só chega pra dona do e-mail
  if (corpo?.enviarEmail) {
    const vezes = await banco.somar(`limite:envio-email:${email}`, 3600)
    if (vezes > 3) {
      await anotar('muitas_tentativas', 'pediu o e-mail mais de 3 vezes')
      return NextResponse.json({ codigo: 'muitas_tentativas', erro: 'Já mandamos o e-mail algumas vezes. Confira a caixa de entrada, Spam e Promoções.' }, { status: 429 })
    }
    let compras = await comprasDoEmail(email)
    if (!compras.length) {
      for (const parecido of emailsParecidos(email)) {
        const achadas = await comprasDoEmail(parecido)
        if (achadas.length) { compras = achadas; email = parecido; break }
      }
    }
    const ativas = compras.filter((e) => e.status !== 'revogado').slice(0, 3)
    if (!ativas.length) {
      await anotar(compras.length ? 'reembolsado' : 'email_nao_encontrado', 'pediu envio por e-mail')
      return NextResponse.json(compras.length
        ? { codigo: 'reembolsado', erro: 'Essa compra foi cancelada ou reembolsada.' }
        : { codigo: 'email_nao_encontrado', erro: 'Não achamos nenhuma compra com esse e-mail.' }, { status: 404 })
    }
    let ok = 0
    for (const e of ativas) if (await enviarEmailEntrega(e)) ok++
    await anotar('email_enviado', ok ? `mandado para ${email}` : 'o e-mail não saiu')
    if (!ok) return NextResponse.json({ codigo: 'falha_envio', erro: 'Não conseguimos mandar o e-mail agora.' }, { status: 500 })
    return NextResponse.json({ enviado: true, email })
  }

  if (digitos.length !== 4) {
    await anotar('digitos_invalidos')
    return NextResponse.json({ codigo: 'digitos_invalidos', erro: 'Digite só os 4 últimos números do seu celular.' }, { status: 400 })
  }

  // contra quem tenta adivinhar: só conta ERRO (nunca quem entrou certo).
  // 10 erros de celular no mesmo e-mail em 30 min, ou 80 erros na mesma rede em 1 hora
  // (no 4G muita gente divide o mesmo IP, por isso o limite por rede é alto).
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'sem-ip'
  const chaveEmail = `limite:acessar-erro:${email}`
  const chaveIp = `limite:acessar-erro-ip:${ip}`
  const errosEmail = Number(await banco.ler<number>(chaveEmail)) || 0
  const errosIp = Number(await banco.ler<number>(chaveIp)) || 0
  if (errosEmail >= 10 || errosIp >= 80) {
    await anotar('muitas_tentativas', errosEmail >= 10 ? `${errosEmail} erros neste e-mail` : `${errosIp} erros nesta rede`)
    return NextResponse.json({ codigo: 'muitas_tentativas', erro: 'Muitas tentativas erradas. Aguarde 30 minutos ou chame a gente no WhatsApp abaixo.' }, { status: 429 })
  }
  const errou = async () => {
    await banco.somar(chaveEmail, 1800)
    await banco.somar(chaveIp, 3600)
  }

  let compras = await comprasDoEmail(email)
  let corrigido = ''
  if (!compras.length) {
    // e-mail com erro de digitação comum (gmail.con, hotmal.com...)
    for (const parecido of emailsParecidos(email)) {
      const achadas = await comprasDoEmail(parecido)
      if (achadas.length) { compras = achadas; corrigido = parecido; email = parecido; break }
    }
  }

  if (!compras.length) {
    await banco.somar(chaveIp, 3600)
    await anotar('email_nao_encontrado')
    return NextResponse.json({
      codigo: 'email_nao_encontrado',
      erro: 'Não achamos nenhuma compra com esse e-mail. Confira se digitou igual ao que usou no pagamento. Se já pagou, chame a gente no WhatsApp abaixo.',
    }, { status: 404 })
  }

  const ativas = compras.filter((e) => e.status !== 'revogado')
  if (!ativas.length) {
    await anotar('reembolsado', 'compra reembolsada/cancelada')
    return NextResponse.json({ codigo: 'reembolsado', erro: 'Essa compra foi cancelada ou reembolsada. Se acha que é um engano, chame a gente no WhatsApp abaixo.' }, { status: 404 })
  }

  const certas = ativas.filter((e) => !e.telefone || e.telefone.endsWith(digitos))
  if (!certas.length) {
    const finais = [...new Set(ativas.map((e) => (e.telefone || '').slice(-4)).filter(Boolean))].join(', ')
    await errou()
    await anotar('celular_nao_bate', `cadastrado termina em ${finais}`)
    return NextResponse.json({
      codigo: 'celular_nao_bate',
      erro: 'Achamos sua compra, mas esses 4 números não batem com o celular que você colocou no pagamento. Tente os 4 últimos números do celular usado na compra.',
    }, { status: 404 })
  }

  await banco.apagar(chaveEmail) // entrou certo: zera os erros desse e-mail
  await anotar(corrigido ? 'email_corrigido' : 'ok', corrigido ? `entrou como ${corrigido}` : undefined)
  const minhas = (await comExtrasDaConta(certas)).slice(0, 40)
  return NextResponse.json({ links: minhas.map((e) => `/certificado/${e.token}`), nomes: minhas.map((e) => e.nome) })
}
