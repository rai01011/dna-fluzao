// Página do certificado (/certificado/[token]) conversa com esta rota.
// GET  -> situação do certificado
// POST -> { nome, modelo } confirma ou corrige os dados (gera na hora e manda por e-mail)
import { NextRequest, NextResponse } from 'next/server'
import { CONFIG } from '@/lib/config'
import { confirmarDados, enviarEmailEntrega, lerEntrega, rgMontado } from '@/lib/entrega'
import { nomeNoCertificado } from '@/lib/certificado'
import * as banco from '@/lib/banco'

export const runtime = 'nodejs'
export const maxDuration = 60

type Params = { params: Promise<{ token: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const { token } = await params
  const e = await lerEntrega(token)
  if (!e || e.status === 'revogado') return NextResponse.json({ erro: 'Certificado não encontrado.' }, { status: 404 })
  return NextResponse.json(
    {
      status: e.status,
      nome: e.nome,
      nomeCertificado: e.nome ? nomeNoCertificado(e.nome) : '',
      modelo: e.modelo,
      colecao: !!e.colecao,
      rg: e.rg
        ? {
            registro: e.rgRegistro || '',
            desde: e.rgDesde || '',
            lema: e.rgLema || e.lema || '',
            montado: rgMontado(e),
            edicoesRestantes: Math.max(0, 10 - (e.rgEdicoes || 0)),
          }
        : null,
      edicao: e.edicao,
      data: e.data,
      correcoesRestantes: Math.max(0, CONFIG.correcoesPermitidas - e.correcoes),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function POST(req: NextRequest, { params }: Params) {
  const { token } = await params
  // trava simples contra cliques repetidos / abuso: 10 envios por hora por certificado
  const tentativas = await banco.somar(`limite:confirmar:${token}`, 3600)
  if (tentativas > 10) return NextResponse.json({ erro: 'Muitas tentativas. Aguarde um pouco.' }, { status: 429 })

  const corpo = await req.json().catch(() => ({}))
  const r = await confirmarDados(token, String(corpo?.nome || ''), String(corpo?.modelo || ''))
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 })

  // manda o PDF por e-mail (sem travar a resposta se o e-mail falhar)
  await enviarEmailEntrega(r.entrega).catch((e) => console.error('Falha no e-mail:', e))
  return NextResponse.json({ ok: true })
}
