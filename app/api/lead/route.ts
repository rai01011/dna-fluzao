// Salva quem terminou o quiz (nome + modelo + respostas) e devolve o código do lead.
// Esse código vai no link do checkout (?src=) pra amarrar a venda ao certificado.
import { NextRequest, NextResponse } from 'next/server'
import { acharModelo } from '@/lib/modelos'
import { limparNome, nomeValido } from '@/lib/certificado'
import { salvarLead } from '@/lib/entrega'
import { sessaoValida, varianteValida } from '@/lib/metricas'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const corpo = await req.json()
    const nome = String(corpo?.nome || '')
    const modelo = String(corpo?.modelo || '')
    const respostas = Array.isArray(corpo?.respostas)
      ? corpo.respostas.slice(0, 5).map((r: unknown) => String(r).slice(0, 120))
      : []

    if (!nomeValido(nome)) return NextResponse.json({ erro: 'Digite um nome válido.' }, { status: 400 })
    if (!acharModelo(modelo)) return NextResponse.json({ erro: 'Modelo inválido.' }, { status: 400 })

    const sessao = sessaoValida(corpo?.sessao) ? corpo.sessao : undefined
    const variante = varianteValida(corpo?.variante) ? corpo.variante : 'padrao'
    const lead = await salvarLead({ nome: limparNome(nome), modelo, respostas, sessao, variante })
    return NextResponse.json({ id: lead.id })
  } catch (e) {
    console.error('Erro ao salvar lead:', e)
    return NextResponse.json({ erro: 'Não foi possível salvar agora. Tente de novo.' }, { status: 500 })
  }
}
