// Dados do RG Tricolor usados no site e no servidor (sem sharp aqui, pode ir pro navegador).

// Mesmas frases da pergunta 3 do quiz
export const LEMAS_RG = [
  'Aqui é Fluminense, hoje e sempre!',
  'Uma paixão que atravessa gerações.',
  'Nunca abandono, sempre acredito.',
  'Fluminense, minha vida, minha história, meu amor!',
]

export const ANO_FUNDACAO = 1902 // fundação do Fluminense

export function formatarRegistro(numero: number): string {
  return `BAH-${String(numero).padStart(6, '0')}`
}

export function anoValido(ano: string, anoAtual: number): boolean {
  const n = Number(ano)
  return /^\d{4}$/.test(ano) && n >= ANO_FUNDACAO && n <= anoAtual
}
