// Painel simples do funil: GET /api/metricas?token=SEU_TOKEN&dias=7
// Token = METRICAS_TOKEN (ou, se não existir, o ABSOLEN_WEBHOOK_TOKEN).
import { NextRequest, NextResponse } from 'next/server'
import { resumo } from '@/lib/metricas'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const esperado = process.env.METRICAS_TOKEN || process.env.ABSOLEN_WEBHOOK_TOKEN
  if (!esperado || req.nextUrl.searchParams.get('token') !== esperado) {
    return NextResponse.json({ erro: 'não autorizado' }, { status: 401 })
  }
  const dias = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get('dias')) || 7))
  return NextResponse.json(await resumo(dias), { headers: { 'Cache-Control': 'no-store' } })
}
