// "Não recebi meu certificado": reenvia o e-mail de todos os certificados daquele e-mail.
// A resposta é sempre a mesma, pra ninguém descobrir quais e-mails compraram.
import { NextRequest, NextResponse } from 'next/server'
import * as banco from '@/lib/banco'
import { enviarEmailEntrega, lerEntrega } from '@/lib/entrega'

export const runtime = 'nodejs'
export const maxDuration = 60

const RESPOSTA = 'Se existir uma compra com esse e-mail, reenviamos o certificado agora. Confira a caixa de entrada e o spam.'

export async function POST(req: NextRequest) {
  const corpo = await req.json().catch(() => ({}))
  const email = String(corpo?.email || '').toLowerCase().trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ erro: 'Digite um e-mail válido.' }, { status: 400 })
  }

  // no máximo 3 reenvios por hora pro mesmo e-mail
  const vezes = await banco.somar(`limite:reenvio:${email}`, 3600)
  if (vezes > 3) return NextResponse.json({ mensagem: RESPOSTA })

  const tokens = await banco.lerConjunto(`email:${email}`)
  for (const t of tokens.slice(0, 10)) {
    const e = await lerEntrega(t)
    if (e && e.status !== 'revogado') await enviarEmailEntrega(e).catch(() => {})
  }
  return NextResponse.json({ mensagem: RESPOSTA })
}
