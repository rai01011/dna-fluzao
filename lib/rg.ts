// Monta o RG Tricolor (order bump): arte da frente e do verso + foto + textos.
// Mesma ideia do certificado: tudo no servidor, com sharp, sem IA.
import path from 'path'
import fs from 'fs'
import sharp from 'sharp'
import opentype from 'opentype.js'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { CONFIG } from './config'

const PASTA = path.join(process.cwd(), 'assets')
// Posições medidas na arte assets/rg (1579 x 996). Trocou a arte? Meça de novo os campos abaixo.
const LARGURA = 1579 // tamanho da arte
const ALTURA = 996
const ESCALA = 2 // sai com o dobro da resolução, pra imprimir nítido
const TEXTO = '#111111' // preto, nos campos claros da arte

let fonte: opentype.Font | null = null
function carregarFonte() {
  if (!fonte) {
    const buf = fs.readFileSync(path.join(PASTA, 'fontes', 'montserrat-800.ttf'))
    fonte = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
  }
  return fonte
}

// texto centralizado em (cx, cy), diminui até caber na largura
// Troca letras que a fonte não tem (ex.: Ė, Ł) pela letra sem acento, pra não sair quadradinho.
function soGlifosDaFonte(f: opentype.Font, t: string): string {
  return Array.from(String(t || '').normalize('NFC')).map(ch => {
    if (ch === ' ' || f.charToGlyphIndex(ch) > 0) return ch
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    return Array.from(base).every(c => f.charToGlyphIndex(c) > 0) ? base : ''
  }).join('')
}

function texto(t: string, cx: number, cy: number, largura: number, tamanho: number, cor = TEXTO): string {
  const f = carregarFonte()
  t = soGlifosDaFonte(f, t)
  if (!t) return ''
  let tam = tamanho
  while (tam > 14 && f.getAdvanceWidth(t, tam) > largura) tam -= 1
  const w = f.getAdvanceWidth(t, tam)
  const p = f.getPath(t, (cx - w / 2) * ESCALA, (cy + tam * 0.36) * ESCALA, tam * ESCALA)
  return `<path d="${p.toPathData(2)}" fill="${cor}"/>`
}

// divide o lema em 2 linhas equilibradas (a arte tem 2 linhas pra preencher)
function linhasDoLema(lema: string, tamanho: number): string[] {
  const f = carregarFonte()
  const palavras = lema.split(' ')
  if (palavras.length < 2) return [lema]
  let melhor = [lema]
  let menorDiferenca = Infinity
  for (let i = 1; i < palavras.length; i++) {
    const a = palavras.slice(0, i).join(' ')
    const b = palavras.slice(i).join(' ')
    const d = Math.abs(f.getAdvanceWidth(a, tamanho) - f.getAdvanceWidth(b, tamanho))
    if (d < menorDiferenca) { menorDiferenca = d; melhor = [a, b] }
  }
  return melhor
}

export type DadosRg = {
  nome: string
  registro: string
  desde: string
  data: string
  lema: string
  foto: Buffer | null // jpg já recortado no formato 3x4
}

// Espaço da foto na arte: x 67 a 451, y 334 a 826, cantos arredondados
const FOTO = { x: 72, y: 372, l: 328, a: 448, raio: 22 }

async function fotoArredondada(foto: Buffer): Promise<Buffer> {
  const l = FOTO.l * ESCALA
  const a = FOTO.a * ESCALA
  const mascara = Buffer.from(`<svg width="${l}" height="${a}"><rect width="${l}" height="${a}" rx="${FOTO.raio * ESCALA}" ry="${FOTO.raio * ESCALA}"/></svg>`)
  return sharp(foto)
    .rotate() // respeita a orientação da câmera
    .resize(l, a, { fit: 'cover', position: 'centre' })
    .composite([{ input: mascara, blend: 'dest-in' }])
    .png()
    .toBuffer()
}

export async function gerarFrente(d: DadosRg): Promise<Buffer> {
  const l = LARGURA * ESCALA
  const a = ALTURA * ESCALA
  const svg = `<svg width="${l}" height="${a}" xmlns="http://www.w3.org/2000/svg">
    ${texto(d.nome.toUpperCase(), 988, 456, 1000, 50)}
    ${texto(d.registro, 704, 617, 450, 42)}
    ${texto(d.desde, 1262, 617, 470, 42)}
    ${texto(d.data, 704, 776, 450, 42)}
    ${texto('TRICOLOR RAIZ', 1262, 776, 470, 36)}
  </svg>`
  const camadas: sharp.OverlayOptions[] = []
  if (d.foto) camadas.push({ input: await fotoArredondada(d.foto), left: FOTO.x * ESCALA, top: FOTO.y * ESCALA })
  camadas.push({ input: Buffer.from(svg), left: 0, top: 0 })
  return sharp(path.join(PASTA, 'rg', 'frente.webp'))
    .resize(l, a, { kernel: 'lanczos3' })
    .composite(camadas)
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer()
}

export async function gerarVerso(d: DadosRg): Promise<Buffer> {
  const l = LARGURA * ESCALA
  const a = ALTURA * ESCALA
  const tamanhoLema = 38
  const linhas = linhasDoLema(d.lema, tamanhoLema)
  // as linhas da arte ficam em y 424 e 487: o texto senta logo acima delas
  const lema = linhas.map((t, i) => texto(t, 790, i === 0 ? 423 : 463, 1120, 28)).join('')
  const svg = `<svg width="${l}" height="${a}" xmlns="http://www.w3.org/2000/svg">
    ${lema}
    ${texto('LARANJEIRAS', 318, 678, 270, 36)}
    ${texto(d.registro, 1255, 678, 270, 34)}
  </svg>`
  return sharp(path.join(PASTA, 'rg', 'verso.webp'))
    .resize(l, a, { kernel: 'lanczos3' })
    .composite([{ input: Buffer.from(svg), left: 0, top: 0 }])
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer()
}

// PDF A4 em pé: frente e verso no tamanho real de cartão (85,6 x 54 mm),
// um embaixo do outro, com marcas de corte. É só recortar, colar e plastificar.
export async function gerarPdfRg(frente: Buffer, verso: Buffer): Promise<Buffer> {
  const mm = 72 / 25.4
  const pdf = await PDFDocument.create()
  pdf.setTitle('RG Tricolor')
  pdf.setAuthor(CONFIG.nomeOferta)
  const A4 = { l: 210 * mm, a: 297 * mm }
  const pagina = pdf.addPage([A4.l, A4.a])
  const fonteTexto = await pdf.embedFont(StandardFonts.HelveticaBold)
  const fonteFina = await pdf.embedFont(StandardFonts.Helvetica)
  const cartao = { l: 85.6 * mm, a: 54 * mm }
  const x = (A4.l - cartao.l) / 2
  const yFrente = A4.a - 60 * mm - cartao.a
  const yVerso = yFrente - 18 * mm - cartao.a

  pagina.drawText('RG TRICOLOR', { x: x, y: A4.a - 28 * mm, size: 16, font: fonteTexto, color: rgb(0.05, 0.05, 0.05) })
  const instrucoes = [
    'Imprima em tamanho real (100%, sem "ajustar à página").',
    'Recorte a frente e o verso nas marcas, cole um no outro e plastifique.',
  ]
  instrucoes.forEach((t, i) => pagina.drawText(t, { x, y: A4.a - (36 + i * 6) * mm, size: 9.5, font: fonteFina, color: rgb(0.2, 0.2, 0.2) }))

  for (const [img, y, rotulo] of [[frente, yFrente, 'FRENTE'], [verso, yVerso, 'VERSO']] as const) {
    const imagem = await pdf.embedJpg(img)
    pagina.drawImage(imagem, { x, y, width: cartao.l, height: cartao.a })
    pagina.drawText(rotulo, { x, y: y + cartao.a + 2.5 * mm, size: 8, font: fonteFina, color: rgb(0.4, 0.4, 0.4) })
    // marcas de corte nos 4 cantos
    const t = 4 * mm
    const g = 1.5 * mm
    const cor = rgb(0.3, 0.3, 0.3)
    for (const [cx, cy, sx, sy] of [[x, y, -1, -1], [x + cartao.l, y, 1, -1], [x, y + cartao.a, -1, 1], [x + cartao.l, y + cartao.a, 1, 1]]) {
      pagina.drawLine({ start: { x: cx + sx * g, y: cy }, end: { x: cx + sx * (g + t), y: cy }, thickness: 0.5, color: cor })
      pagina.drawLine({ start: { x: cx, y: cy + sy * g }, end: { x: cx, y: cy + sy * (g + t) }, thickness: 0.5, color: cor })
    }
  }
  pagina.drawText('Item comemorativo, sem validade documental. Produto independente, sem vínculo oficial com o Fluminense Football Club.', {
    x: 15 * mm, y: 15 * mm, size: 7.5, font: fonteFina, color: rgb(0.45, 0.45, 0.45),
  })
  return Buffer.from(await pdf.save())
}
