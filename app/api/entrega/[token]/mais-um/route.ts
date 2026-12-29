// "Faça mais um certificado": quem já comprou manda o nome e o modelo novos e recebe o link
// do checkout com desconto. O link com desconto fica só aqui no servidor.
// POST { nome, modelo } -> { url, lead }
import { NextRequest, NextResponse } from 'next/server'
import { CONFIG } from '@/lib/config'
import { acharModelo } from '@/lib/modelos'
import { limparNome, nomeValido } from '@/lib/certificado'
import { lerEntrega, salvarLead } from '@/lib/entrega'
import * as banco from '@/lib/banco'

export const runtime = 'nodejs'

// Oferta "Mais um certificado (área de membros)" do mesmo produto, na Wiapy
const CHECKOUT_MAIS_UM = 'https://pay.wiapy.com/nuyo7vyNhS'
// UTMs fixas: na UTMify a venda aparece como área de membros, e não como do anúncio
const UTMS = { utm_source: 'area-de-membros', utm_medium: 'site', utm_campaign: 'segundo-certificado', utm_content: 'fluminense' }

type Params = { params: Promise<{ token: string }> }

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { token } = await params
    const e = await lerEntrega(token)
    if (!e || e.status !== 'pronto') return NextResponse.json({ erro: 'Certificado não encontrado.' }, { status: 404 })
    const vezes = await banco.somar(`limite:mais-um:${token}`, 3600)
    if (vezes > 30) return NextResponse.json({ erro: 'Muitas tentativas. Aguarde um pouco.' }, { status: 429 })

    const corpo = await req.json().catch(() => ({}))
    const nome = String(corpo?.nome || '')
    const modelo = String(corpo?.modelo || '')
    if (!nomeValido(nome)) return NextResponse.json({ erro: 'Digite o nome que vai no certificado.' }, { status: 400 })
    if (!acharModelo(modelo)) return NextResponse.json({ erro: 'Escolha um modelo.' }, { status: 400 })

    const lead = await salvarLead({ nome: limparNome(nome), modelo, respostas: [], maisUmDe: e.raiz || e.token })
    const url = new URL(CHECKOUT_MAIS_UM)
    for (const [k, v] of Object.entries(UTMS)) url.searchParams.set(k, v)
    url.searchParams.set(CONFIG.parametroLead, lead.id)
    return NextResponse.json({ url: url.toString(), lead: lead.id })
  } catch (err) {
    console.error('mais-um:', err)
    return NextResponse.json({ erro: 'Não deu certo agora. Tente de novo.' }, { status: 500 })
  }
}
