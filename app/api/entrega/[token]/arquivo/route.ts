// Arquivo final, sem marca d'água. Só para certificados pagos e com nome confirmado.
// GET /api/entrega/cert_xxx/arquivo?formato=pdf   (ou formato=jpg)
//     acrescente &ver=1 para abrir na tela em vez de baixar
//     &modelo=classico (só para quem comprou a Coleção Completa; sem ela, sai sempre o modelo escolhido)
import { NextRequest } from 'next/server'
import { arquivoDoCertificado, lerEntrega, modelosLiberados } from '@/lib/entrega'
import { acharModelo } from '@/lib/modelos'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const e = await lerEntrega(token)
  if (!e || e.status !== 'pronto') return new Response('Certificado não disponível.', { status: 404 })

  const formato = req.nextUrl.searchParams.get('formato') === 'jpg' ? 'jpg' : 'pdf'
  const ver = req.nextUrl.searchParams.get('ver') === '1'
  const pedido = req.nextUrl.searchParams.get('modelo') || ''
  const modeloId = modelosLiberados(e).includes(pedido) ? pedido : e.modelo
  const arquivo = await arquivoDoCertificado(e, formato, modeloId)
  const sufixo = e.colecao ? `-${acharModelo(modeloId)!.nome.replace(/\s+/g, '-')}` : ''
  const nomeArquivo = `Certificado-Tricolor-Raiz-${e.edicao}${sufixo}.${formato}`

  return new Response(new Uint8Array(arquivo), {
    headers: {
      'Content-Type': formato === 'pdf' ? 'application/pdf' : 'image/jpeg',
      'Content-Disposition': `${ver ? 'inline' : 'attachment'}; filename="${nomeArquivo}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
