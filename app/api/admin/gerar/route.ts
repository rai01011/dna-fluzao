// Gerador avulso do painel /admin: cria os arquivos na hora, sem criar acesso de cliente.
// POST (cabeçalho x-admin-senha) { tipo, nome, data?, edicao?, modelo?, formato?, rg? }
//   tipo: 'certificado' (um modelo, PDF ou JPG) | 'rg' (lado: 'pdf' | 'frente' | 'verso')
// Edição e registro do RG vazios = número novo. Volta nos cabeçalhos X-Edicao e X-Registro.
// Um arquivo por chamada (a Vercel limita a resposta a 4,5 MB); o ZIP é montado no navegador.
import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import * as banco from '@/lib/banco'
import { senhaConfere } from '@/lib/admin'
import { anoBrasil, dataHojeBrasil, formatarEdicao, gerarCertificadoFinal, gerarPdf, limparNome, nomeNoCertificado } from '@/lib/certificado'
import { acharModelo, MODELOS } from '@/lib/modelos'
import { gerarFrente, gerarPdfRg, gerarVerso } from '@/lib/rg'
import { formatarRegistro, LEMAS_RG } from '@/lib/rgDados'
import { CONFIG } from '@/lib/config'

export const runtime = 'nodejs'
export const maxDuration = 60

function erro(msg: string, status = 400) {
  return NextResponse.json({ erro: msg }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function slug(t: string) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export async function POST(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'sem-ip'
  const bloqueio = `limite:admin:${ip}`
  if ((Number(await banco.ler<number>(bloqueio)) || 0) >= 10) return erro('Muitas tentativas erradas. Aguarde 1 hora.', 429)
  if (!senhaConfere(req.headers.get('x-admin-senha') || '')) {
    await banco.somar(bloqueio, 3600)
    return erro('Senha errada.', 401)
  }

  const c = await req.json().catch(() => ({} as Record<string, any>)) // eslint-disable-line @typescript-eslint/no-explicit-any
  const tipo = String(c.tipo || '')
  if (!['certificado', 'rg'].includes(tipo)) return erro('Escolha o que gerar.')

  const nome = limparNome(String(c.nome || ''))
  if ((nome.match(/\p{L}/gu) || []).length < 2) return erro('Digite o nome do cliente.')
  const data = /^\d{2}\/\d{2}\/\d{4}$/.test(String(c.data || '')) ? String(c.data) : dataHojeBrasil()
  let edicao = String(c.edicao || '').trim().slice(0, 40)
  if (!edicao && tipo !== 'rg') {
    const ano = anoBrasil()
    edicao = formatarEdicao(ano, await banco.somar(`edicao:${ano}`))
  }
  const modelo = acharModelo(String(c.modelo || '')) || MODELOS[0]
  const formato = c.formato === 'jpg' ? 'jpg' : 'pdf'
  const base = slug(CONFIG.nomeOferta)

  async function certificado(m: typeof modelo) {
    const jpg = await gerarCertificadoFinal({ modelo: m, nome, data, edicao })
    return formato === 'pdf' ? gerarPdf(jpg) : jpg
  }

  let registro = ''
  async function rg() {
    const r = c.rg || {}
    const lema = LEMAS_RG.includes(String(r.lema)) ? String(r.lema) : LEMAS_RG[0]
    const desde = /^\d{4}$/.test(String(r.desde || '')) ? String(r.desde) : String(anoBrasil())
    registro = String(r.registro || '').trim().slice(0, 30) || formatarRegistro(await banco.somar('rg:numero'))
    let foto: Buffer | null = null
    const m = String(r.foto || '').match(/^data:image\/(jpeg|png|webp);base64,(.+)$/)
    if (m) {
      const bruta = Buffer.from(m[2], 'base64')
      if (bruta.length > 6 * 1024 * 1024) throw new Error('Foto muito grande.')
      foto = await sharp(bruta).rotate().resize(740, 1010, { fit: 'cover' }).jpeg({ quality: 88 }).toBuffer()
    }
    const dados = { nome: nomeNoCertificado(nome), registro, desde, data, lema, foto }
    const [frente, verso] = await Promise.all([gerarFrente(dados), gerarVerso(dados)])
    return { frente, verso, pdf: await gerarPdfRg(frente, verso) }
  }

  try {
    let saida: Buffer
    let nomeArquivo: string
    let tipoArquivo: string
    const quem = slug(nome)

    if (tipo === 'certificado') {
      saida = await certificado(modelo)
      nomeArquivo = `Certificado-${base}-${quem}-${slug(modelo.nome)}.${formato}`
      tipoArquivo = formato === 'pdf' ? 'application/pdf' : 'image/jpeg'
    } else {
      const r = await rg()
      const lado = c.lado === 'frente' || c.lado === 'verso' ? c.lado : 'pdf'
      saida = lado === 'pdf' ? r.pdf : r[lado as 'frente' | 'verso']
      nomeArquivo = lado === 'pdf' ? `RG-${base}-${quem}-para-imprimir.pdf` : `RG-${base}-${quem}-${lado}.jpg`
      tipoArquivo = lado === 'pdf' ? 'application/pdf' : 'image/jpeg'
    }

    return new Response(new Uint8Array(saida), {
      headers: {
        'Content-Type': tipoArquivo,
        'Content-Disposition': `attachment; filename="${nomeArquivo}"`,
        'Cache-Control': 'no-store',
        'X-Edicao': edicao,
        'X-Registro': registro,
        'X-Arquivo': nomeArquivo,
      },
    })
  } catch (e) {
    console.error('admin gerar:', e)
    return erro((e as Error).message === 'Foto muito grande.' ? 'Foto muito grande.' : 'Não deu para gerar. Tente de novo.', 500)
  }
}
