// ─────────────────────────────────────────────────────────────
// OS MODELOS DE CERTIFICADO
// Cada modelo = uma arte em assets/modelos + onde escrever cada campo.
// Posições em pixels na arte original (1536 x 1024):
//   x, y = centro do texto | largura = espaço máximo | tamanho = fonte máxima
// Se o texto for longo, a fonte diminui sozinha até caber na largura.
//   partes  = (só na data) centro de cada espaço ___/___/____ da arte:
//             o dia, o mês e o ano entram cada um no seu espaço.
//   prefixo = texto antes do valor (ex.: 'Nº ' nas artes sem o rótulo "Nº da Edição").
//   soNumero = escreve só o número da edição (CO-2026-000123 vira 000123), para espaços pequenos.
// ─────────────────────────────────────────────────────────────

export type Campo = { x: number; y: number; largura: number; tamanho: number; partes?: number[]; prefixo?: string; soNumero?: boolean; cor?: string } // cor = só neste campo (ex.: data em fundo escuro)

export type Modelo = {
  id: string
  numero: string
  nome: string
  descricao: string
  arquivo: string
  cor: string
  campos: { nome: Campo; data: Campo; edicao: Campo }
}

export const LARGURA_ARTE = 1536
export const ALTURA_ARTE = 1024

export const MODELOS: Modelo[] = [
  {
    id: 'classico',
    numero: '01',
    nome: 'Padrão',
    descricao: 'Orgulho de ser Fluminense, clássico e elegante.',
    arquivo: 'classico.webp',
    cor: '#3a0a12',
    campos: {
      nome: { x: 768, y: 527, largura: 800, tamanho: 56 },
      data: { x: 316, y: 842, largura: 300, tamanho: 24, partes: [240, 316, 392] },
      edicao: { x: 1191, y: 838, largura: 230, tamanho: 26 },
    },
  },
  {
    id: 'bicampeao',
    numero: '02',
    nome: 'Libertadores',
    descricao: 'A glória eterna da Libertadores.',
    arquivo: 'bicampeao.webp',
    cor: '#3a0a12',
    campos: {
      nome: { x: 768, y: 590, largura: 780, tamanho: 56 },
      data: { x: 290, y: 889, largura: 280, tamanho: 24, partes: [207, 285, 375] },
      edicao: { x: 1212, y: 886, largura: 230, tamanho: 26 },
    },
  },
  {
    id: 'torcedor-raiz',
    numero: '03',
    nome: 'Guerreiro',
    descricao: 'O Time de Guerreiros em campo.',
    arquivo: 'torcedor-raiz.webp',
    cor: '#3a0a12',
    campos: {
      nome: { x: 820, y: 597, largura: 780, tamanho: 54 },
      data: { x: 320, y: 877, largura: 280, tamanho: 24, partes: [235, 320, 418] },
      edicao: { x: 1208, y: 874, largura: 250, tamanho: 26 },
    },
  },
  {
    id: 'paixao-eterna',
    numero: '04',
    nome: 'Paixão Eterna',
    descricao: 'O Maracanã tricolor em festa.',
    arquivo: 'paixao-eterna.webp',
    cor: '#3a0a12',
    campos: {
      nome: { x: 768, y: 538, largura: 760, tamanho: 54 },
      data: { x: 365, y: 909, largura: 280, tamanho: 24, partes: [283, 360, 450] },
      edicao: { x: 1160, y: 903, largura: 240, tamanho: 26 },
    },
  },
]

// Divide um campo em pedaços: a data vira dia, mês e ano (um em cada espaço da arte)
export function pedacosDoCampo(texto: string, campo: Campo): { texto: string; campo: Campo }[] {
  if (!texto) return []
  if (campo.partes && campo.partes.length) {
    const partes = texto.split('/')
    if (partes.length === campo.partes.length) {
      return partes.map((t, i) => ({ texto: t, campo: { ...campo, x: campo.partes![i], partes: undefined } }))
    }
  }
  const valor = campo.soNumero ? texto.split('-').pop() || texto : texto
  return [{ texto: (campo.prefixo || '') + valor, campo }]
}

export function acharModelo(id: string | null | undefined): Modelo | undefined {
  return MODELOS.find((m) => m.id === id)
}