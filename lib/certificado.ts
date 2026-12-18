// Monta o certificado: arte do modelo + nome + data + número de edição.
// Tudo no próprio servidor, sem IA e sem n8n. Leva menos de 1 segundo.
import path from 'path'
import fs from 'fs'
import sharp from 'sharp'
import opentype from 'opentype.js'
import { PDFDocument } from 'pdf-lib'
import { CONFIG } from './config'
import { Campo, Modelo, LARGURA_ARTE, ALTURA_ARTE, pedacosDoCampo } from './modelos'

const PASTA_MODELOS = path.join(process.cwd(), 'assets', 'modelos')
const ARQUIVO_FONTE = path.join(process.cwd(), 'assets', 'fontes', 'merriweather-900.woff')

// A fonte vira desenho (path) dentro do SVG. Assim não depende de
// fonte instalada no servidor da Vercel e sai igual em qualquer lugar.
let fonte: opentype.Font | null = null
function carregarFonte() {
  if (!fonte) {
    const buf = fs.readFileSync(ARQUIVO_FONTE)
    fonte = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
  }
  return fonte
}

// Formatos (nome, data, edição) ficam em lib/formatos.ts, compartilhados com o navegador
export {
  limparNome, nomeValido, nomeNoCertificado, primeiroNome,
  dataHojeBrasil, anoBrasil, formatarEdicao, edicaoDaPrevia,
} from './formatos'
import { nomeNoCertificado } from './formatos'

// Troca letras que a fonte não tem (ex.: Ė, Ł) pela letra sem acento, pra não sair quadradinho.
function soGlifosDaFonte(f: opentype.Font, t: string): string {
  return Array.from(String(t || '').normalize('NFC')).map(ch => {
    if (ch === ' ' || f.charToGlyphIndex(ch) > 0) return ch
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    return Array.from(base).every(c => f.charToGlyphIndex(c) > 0) ? base : ''
  }).join('')
}

// ── Desenho ──────────────────────────────────────────────────
function textoSvg(textoOriginal: string, campoOriginal: Campo, cor: string, escala: number): string {
  const f = carregarFonte()
  const pedacos = pedacosDoCampo(soGlifosDaFonte(f, textoOriginal), campoOriginal)
  if (!pedacos.length) return ''
  // diminui a fonte até caber na largura do campo (o mesmo tamanho em todos os pedaços)
  let tamanho = campoOriginal.tamanho
  while (tamanho > 12 && pedacos.some(({ texto, campo }) => f.getAdvanceWidth(texto, tamanho) > campo.largura)) tamanho -= 1
  return pedacos.map(({ texto, campo }) => {
    const largura = f.getAdvanceWidth(texto, tamanho)
    const x = (campo.x - largura / 2) * escala
    const y = (campo.y + tamanho * 0.36) * escala
    const p = f.getPath(texto, x, y, tamanho * escala)
    return `<path d="${p.toPathData(2)}" fill="${cor}"/>`
  }).join('')
}

function marcaDaguaSvg(l: number, a: number): string {
  const f = carregarFonte()
  const tamanho = l / 20
  const largura = f.getAdvanceWidth('PRÉVIA', tamanho)
  const d = f.getPath('PRÉVIA', -largura / 2, tamanho * 0.36, tamanho).toPathData(1)
  const copias: string[] = []
  const passoX = l / 2.6
  const passoY = a / 3.6
  for (let r = 0; r < 5; r++) {
    for (let c = -1; c < 4; c++) {
      const x = c * passoX + (r % 2) * (passoX / 2) + passoX / 2
      const y = r * passoY + passoY / 3
      copias.push(`<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(-22)" d="${d}"/>`)
    }
  }
  return `<g fill="#ffffff" fill-opacity="0.42" stroke="#000000" stroke-opacity="0.35" stroke-width="${(l / 700).toFixed(2)}">${copias.join('')}</g>`
}

type Dados = { modelo: Modelo; nome: string; data: string; edicao: string }

// Final: dobro da resolução da arte (2896 x 2172), texto bem nítido pra imprimir.
export async function gerarCertificadoFinal(d: Dados): Promise<Buffer> {
  const escala = 2
  const l = LARGURA_ARTE * escala
  const a = ALTURA_ARTE * escala
  const svg = `<svg width="${l}" height="${a}" xmlns="http://www.w3.org/2000/svg">
    ${textoSvg(nomeNoCertificado(d.nome), d.modelo.campos.nome, d.modelo.cor, escala)}
    ${textoSvg(d.data, d.modelo.campos.data, d.modelo.campos.data.cor || d.modelo.cor, escala)}
    ${textoSvg(d.edicao, d.modelo.campos.edicao, d.modelo.cor, escala)}
  </svg>`
  return sharp(path.join(PASTA_MODELOS, d.modelo.arquivo))
    .resize(l, a, { kernel: 'lanczos3' })
    .composite([{ input: Buffer.from(svg), left: 0, top: 0 }])
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer()
}

// Prévia: tamanho menor + marca d'água gravada na imagem (não dá pra tirar).
export async function gerarPrevia(d: Dados, opcoes: { moldura?: boolean } = {}): Promise<Buffer> {
  const l = 960
  const escala = l / LARGURA_ARTE
  const a = Math.round(ALTURA_ARTE * escala)
  const svg = `<svg width="${l}" height="${a}" xmlns="http://www.w3.org/2000/svg">
    ${textoSvg(nomeNoCertificado(d.nome), d.modelo.campos.nome, d.modelo.cor, escala)}
    ${textoSvg(d.data, d.modelo.campos.data, d.modelo.cor, escala)}
    ${textoSvg(d.edicao, d.modelo.campos.edicao, d.modelo.cor, escala)}
    ${marcaDaguaSvg(l, a)}
  </svg>`
  const cert = await sharp(path.join(PASTA_MODELOS, d.modelo.arquivo))
    .resize(l, a)
    .composite([{ input: Buffer.from(svg), left: 0, top: 0 }])
    .png()
    .toBuffer()

  if (!opcoes.moldura) return sharp(cert).jpeg({ quality: 78 }).toBuffer()
  return emoldurar(cert, l, a)
}

// Base da prévia ao vivo: só a arte + marca d'água, SEM texto.
// O navegador escreve o nome por cima enquanto a pessoa digita.
export async function gerarBase(modelo: Modelo): Promise<Buffer> {
  const l = 1200
  const a = Math.round(ALTURA_ARTE * (l / LARGURA_ARTE))
  const svg = `<svg width="${l}" height="${a}" xmlns="http://www.w3.org/2000/svg">${marcaDaguaSvg(l, a)}</svg>`
  return sharp(path.join(PASTA_MODELOS, modelo.arquivo))
    .resize(l, a)
    .composite([{ input: Buffer.from(svg), left: 0, top: 0 }])
    .jpeg({ quality: 74, mozjpeg: true })
    .toBuffer()
}

// Mockup: certificado num quadro com moldura dourada na parede.
async function emoldurar(cert: Buffer, l: number, a: number): Promise<Buffer> {
  const pp = 34 // passe-partout
  const mol = 30 // moldura
  const qL = l + 2 * (pp + mol)
  const qA = a + 2 * (pp + mol)
  const W = qL + 200
  const H = qA + 220
  const qx = (W - qL) / 2
  const qy = 70
  const fundo = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="parede" cx="50%" cy="35%" r="80%">
        <stop offset="0" stop-color="#f4efe4"/><stop offset="1" stop-color="#d9cfbb"/>
      </radialGradient>
      <linearGradient id="ouro" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#8a6a1f"/><stop offset="0.3" stop-color="#e9cf7a"/>
        <stop offset="0.55" stop-color="#a87f26"/><stop offset="0.8" stop-color="#f1dc93"/>
        <stop offset="1" stop-color="#7d5e18"/>
      </linearGradient>
      <filter id="sombra" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="22" stdDeviation="22" flood-color="#000" flood-opacity="0.35"/>
      </filter>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#parede)"/>
    <rect x="${qx}" y="${qy}" width="${qL}" height="${qA}" fill="url(#ouro)" filter="url(#sombra)"/>
    <rect x="${qx + 8}" y="${qy + 8}" width="${qL - 16}" height="${qA - 16}" fill="none" stroke="#5f470f" stroke-width="3"/>
    <rect x="${qx + mol}" y="${qy + mol}" width="${qL - 2 * mol}" height="${qA - 2 * mol}" fill="#fbf8f0"/>
    <rect x="${qx + mol}" y="${qy + mol}" width="${qL - 2 * mol}" height="${qA - 2 * mol}" fill="none" stroke="#4d3a0c" stroke-opacity="0.5" stroke-width="4"/>
  </svg>`
  return sharp(Buffer.from(fundo))
    .composite([{ input: cert, left: Math.round(qx + mol + pp), top: Math.round(qy + mol + pp) }])
    .jpeg({ quality: 80 })
    .toBuffer()
}

// PDF A4 deitado, pronto pra imprimir e emoldurar.
export async function gerarPdf(imagemJpg: Buffer): Promise<Buffer> {
  const pdf = await PDFDocument.create()
  pdf.setTitle('Certificado de Tricolor Raiz')
  pdf.setAuthor(CONFIG.nomeOferta)
  const pagina = pdf.addPage([841.89, 595.28])
  const img = await pdf.embedJpg(imagemJpg)
  const margem = 14
  const maxL = 841.89 - margem * 2
  const maxA = 595.28 - margem * 2
  const k = Math.min(maxL / img.width, maxA / img.height)
  const w = img.width * k
  const h = img.height * k
  pagina.drawImage(img, { x: (841.89 - w) / 2, y: (595.28 - h) / 2, width: w, height: h })
  return Buffer.from(await pdf.save())
}
