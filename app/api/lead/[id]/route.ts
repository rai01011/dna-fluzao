// Usado pela página /obrigado: descobre se a venda desse lead já foi aprovada.
// GET /api/lead/dna_xxxxxxxxxxxx  ->  { entrega: "cert_..." } ou { entrega: null }
import { NextRequest, NextResponse } from 'next/server'
import * as banco from '@/lib/banco'

export const runtime = 'nodejs'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^dna_[a-z0-9]{12}$/.test(id)) return NextResponse.json({ entrega: null })
  const token = await banco.ler<string>(`lead:${id}:entrega`)
  return NextResponse.json({ entrega: token || null }, { headers: { 'Cache-Control': 'no-store' } })
}
