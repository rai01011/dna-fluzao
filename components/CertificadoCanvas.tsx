'use client'

// Desenha o certificado no navegador: arte original (com marca d'água) + nome,
// data e número escritos por cima, NA HORA em que a pessoa digita.
// Usa as mesmas posições (lib/modelos.ts) e a mesma fonte do certificado final.
import { useEffect, useRef } from 'react'
import { Campo, Modelo, LARGURA_ARTE, ALTURA_ARTE, pedacosDoCampo } from '@/lib/modelos'
import { dataHojeBrasil, edicaoDaPrevia, nomeNoCertificado, nomeValido } from '@/lib/formatos'

const bases = new Map<string, Promise<HTMLImageElement>>()

// Baixa a arte do modelo uma vez só (fica guardada pra todos os desenhos)
export function carregarBase(id: string): Promise<HTMLImageElement> {
  if (!bases.has(id)) {
    bases.set(
      id,
      new Promise((ok, falha) => {
        const img = new Image()
        img.decoding = 'async'
        img.onload = () => ok(img)
        img.onerror = () => { bases.delete(id); falha(new Error('arte não carregou')) }
        img.src = `/api/previa?modelo=${id}&base=1&v=2`
      })
    )
  }
  return bases.get(id)!
}

let fonte: Promise<string> | null = null
function carregarFonte(): Promise<string> {
  if (!fonte) {
    fonte = (async () => {
      const familia = getComputedStyle(document.documentElement).getPropertyValue('--fonte-titulo').trim() || 'Georgia, serif'
      try { await document.fonts.load(`900 40px ${familia}`, 'AÉÇÃÕ 0123') } catch {}
      return familia
    })()
  }
  return fonte
}

type Props = {
  modelo: Modelo
  nome: string
  largura?: number
  className?: string
  onImagem?: (dataUrl: string) => void
}

export default function CertificadoCanvas({ modelo, nome, largura = 1200, className, onImagem }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const avisar = useRef(onImagem)
  avisar.current = onImagem

  useEffect(() => {
    let cancelado = false
    ;(async () => {
      try {
        const [img, familia] = await Promise.all([carregarBase(modelo.id), carregarFonte()])
        const c = ref.current
        if (cancelado || !c) return
        const k = largura / LARGURA_ARTE
        c.width = largura
        c.height = Math.round(ALTURA_ARTE * k)
        const ctx = c.getContext('2d')!
        ctx.drawImage(img, 0, 0, c.width, c.height)
        ctx.fillStyle = modelo.cor
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'

        const escrever = (textoOriginal: string, campoOriginal: Campo) => {
          ctx.fillStyle = campoOriginal.cor || modelo.cor
          const pedacos = pedacosDoCampo(textoOriginal, campoOriginal)
          let tamanho = campoOriginal.tamanho
          ctx.font = `900 ${tamanho * k}px ${familia}`
          // diminui a fonte até caber (igual ao certificado final), mesmo tamanho em todos os pedaços
          while (tamanho > 12 && pedacos.some(({ texto, campo }) => ctx.measureText(texto).width > campo.largura * k)) {
            tamanho -= 1
            ctx.font = `900 ${tamanho * k}px ${familia}`
          }
          for (const { texto, campo } of pedacos) {
            const w = ctx.measureText(texto).width
            ctx.fillText(texto, campo.x * k - w / 2, (campo.y + tamanho * 0.36) * k)
          }
        }

        escrever(nomeValido(nome) ? nomeNoCertificado(nome) : 'SEU NOME AQUI', modelo.campos.nome)
        escrever(dataHojeBrasil(), modelo.campos.data)
        escrever(edicaoDaPrevia(), modelo.campos.edicao)
        if (avisar.current) avisar.current(c.toDataURL('image/jpeg', 0.86))
      } catch {}
    })()
    return () => { cancelado = true }
  }, [modelo, nome, largura])

  return (
    <canvas
      ref={ref}
      className={className}
      width={largura}
      height={Math.round(ALTURA_ARTE * (largura / LARGURA_ARTE))}
      aria-label={
        nomeValido(nome)
          ? `Prévia do certificado modelo ${modelo.nome}, com o nome ${nomeNoCertificado(nome)}`
          : `Prévia do certificado modelo ${modelo.nome}, ainda sem nome`
      }
      role="img"
      style={{ width: '100%', height: 'auto', display: 'block', aspectRatio: `${LARGURA_ARTE} / ${ALTURA_ARTE}` }}
    />
  )
}
