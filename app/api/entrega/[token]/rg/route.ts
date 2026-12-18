// RG Tricolor (order bump) de um pedido.
// POST { desde, lema, foto }  -> salva (foto = data URL de um jpg 3x4 recortado no navegador)
// GET  ?lado=frente|verso      -> imagem (acrescente &ver=1 pra abrir na tela)
// GET  ?formato=pdf            -> PDF A4 com frente e verso no tamanho real, pra imprimir
import { NextRequest, NextResponse } from 'next/server'
import * as banco from '@/lib/banco'
import { arquivosDoRg, lerEntrega, rgMontado, salvarRg } from '@/lib/entrega'
import { gerarPdfRg } from '@/lib/rg'

export const runtime = 'nodejs'
export const maxDuration = 60

type Params = { params: Promise<{ token: string }> }

export async function POST(req: NextRequest, { params }: Params) {
  const { token } = await params
  const tentativas = await banco.somar(`limite:rg:${token}`, 3600)
  if (tentativas > 20) return NextResponse.json({ erro: 'Muitas tentativas. Aguarde um pouco.' }, { status: 429 })

  const corpo = await req.json().catch(() => ({}))
  let foto: Buffer | null = null
  const dataUrl = String(corpo?.foto || '')
  if (dataUrl) {
    const m = dataUrl.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/)
    if (!m) return NextResponse.json({ erro: 'Foto inválida. Tente outra.' }, { status: 400 })
    foto = Buffer.from(m[2], 'base64')
    if (foto.length > 3 * 1024 * 1024) return NextResponse.json({ erro: 'Foto muito grande. Tente outra.' }, { status: 400 })
  }

  const r = await salvarRg(token, { desde: String(corpo?.desde || ''), lema: String(corpo?.lema || ''), foto })
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 })
  return NextResponse.json({ ok: true })
}

export async function GET(req: NextRequest, { params }: Params) {
  const { token } = await params
  const e = await lerEntrega(token)
  if (!e || e.status !== 'pronto' || !rgMontado(e)) return new Response('RG não disponível.', { status: 404 })

  const { frente, verso } = await arquivosDoRg(e)
  const ver = req.nextUrl.searchParams.get('ver') === '1'
  const base = `RG-Tricolor-Raiz-${e.rgRegistro}`

  if (req.nextUrl.searchParams.get('formato') === 'pdf') {
    const pdf = await gerarPdfRg(frente, verso)
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${ver ? 'inline' : 'attachment'}; filename="${base}-para-imprimir.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    })
  }

  const lado = req.nextUrl.searchParams.get('lado') === 'verso' ? 'verso' : 'frente'
  return new Response(new Uint8Array(lado === 'verso' ? verso : frente), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Disposition': `${ver ? 'inline' : 'attachment'}; filename="${base}-${lado}.jpg"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
