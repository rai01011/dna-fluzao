// Recebe os eventos do funil enviados pelo navegador (lib/rastreio.ts > registrar).
import { NextRequest, NextResponse } from 'next/server'
import { eventoValido, registrarMetrica, sessaoValida, varianteValida } from '@/lib/metricas'

export const runtime = 'nodejs'

// eventos que só o servidor pode registrar (vêm do webhook da Absolen)
const SO_SERVIDOR = new Set(['checkout_iniciado', 'compra_confirmada'])

export async function POST(req: NextRequest) {
  try {
    const corpo = JSON.parse(await req.text())
    const { evento, sessao, variante, ms } = corpo || {}
    if (!eventoValido(evento) || SO_SERVIDOR.has(evento) || !sessaoValida(sessao) || !varianteValida(variante)) {
      return new NextResponse(null, { status: 204 })
    }
    await registrarMetrica(evento, sessao, variante, typeof ms === 'number' ? ms : undefined)
  } catch (e) {
    console.error('evento:', e)
  }
  return new NextResponse(null, { status: 204 })
}
