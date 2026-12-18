// Prévias com marca d'água.
// GET /api/previa?modelo=classico&base=1             -> só a arte (o navegador escreve o nome ao vivo)
// GET /api/previa?modelo=classico&nome=Haiku         -> prévia pronta com nome (página do certificado)
// GET /api/previa?modelo=classico&nome=Haiku&moldura=1 -> prévia num quadro
import { NextRequest } from 'next/server'
import { acharModelo } from '@/lib/modelos'
import { dataHojeBrasil, edicaoDaPrevia, gerarBase, gerarPrevia, nomeValido } from '@/lib/certificado'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams
  const modelo = acharModelo(p.get('modelo'))
  if (!modelo) return new Response('Modelo inválido', { status: 400 })

  if (p.get('base') === '1') {
    const img = await gerarBase(modelo)
    return new Response(new Uint8Array(img), {
      headers: {
        'Content-Type': 'image/jpeg',
        // a arte não muda: fica no cache do navegador e da Vercel
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      },
    })
  }

  const nome = (p.get('nome') || '').slice(0, 60)
  const img = await gerarPrevia(
    {
      modelo,
      nome: nomeValido(nome) ? nome : 'SEU NOME AQUI',
      data: dataHojeBrasil(),
      edicao: edicaoDaPrevia(),
    },
    { moldura: p.get('moldura') === '1' }
  )

  return new Response(new Uint8Array(img), {
    headers: {
      'Content-Type': 'image/jpeg',
      // mesma prévia é servida do cache por 1h (a data muda de um dia pro outro)
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
