// Recebe os erros que acontecem no celular do cliente (área do cliente e página do certificado).
import { NextRequest, NextResponse } from 'next/server'
import * as banco from '@/lib/banco'
import { registrarErro, resumoAparelho } from '@/lib/diagnostico'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'sem-ip'
  if ((await banco.somar(`limite:diag:${ip}`, 3600)) > 40) return new NextResponse(null, { status: 204 })
  const texto = await req.text().catch(() => '')
  let c: Record<string, unknown> = {}
  try { c = JSON.parse(texto.slice(0, 4000)) } catch {}
  await registrarErro({
    pagina: String(c.pagina || '').slice(0, 120),
    tipo: String(c.tipo || 'erro').slice(0, 40),
    mensagem: String(c.mensagem || '').slice(0, 400),
    aparelho: resumoAparelho(req.headers.get('user-agent') || ''),
  })
  return new NextResponse(null, { status: 204 })
}
