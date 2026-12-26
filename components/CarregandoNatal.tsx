'use client'

// Carregamento entre a escolha do modelo e a oferta final.
// Com o sorteio liberado (lib/config.ts): 10 s com o banner do Ano Novo Fluzão inteiro.
// Sem o sorteio liberado: 3 s só com o selo (o banner divulga o sorteio, então só
// aparece quando ele tiver autorização e regulamento).
import { useEffect, useRef, useState } from 'react'
import SeloDna from './SeloDna'

type Props = { comSorteio: boolean; reduzido: boolean; onFim: () => void }

export const DURACAO_NATAL = 10000
export const DURACAO_SEM_SORTEIO = 3000
const SAIDA = 400 // os últimos 400 ms são o fade suave para a oferta

const PARTICULAS = Array.from({ length: 16 }, (_, i) => ({
  esquerda: (i * 41) % 100,
  atraso: (i * 0.61) % 5,
  duracao: 4 + ((i * 7) % 10) / 3,
  tamanho: 2 + (i % 3),
  floco: i % 4 === 0,
}))

export default function CarregandoNatal({ comSorteio, reduzido, onFim }: Props) {
  const duracao = comSorteio ? DURACAO_NATAL : DURACAO_SEM_SORTEIO
  const [pct, setPct] = useState(0)
  const [saindo, setSaindo] = useState(false)
  const fim = useRef(onFim)
  fim.current = onFim

  useEffect(() => {
    const inicio = performance.now()
    let quadro = 0
    let ultimoPct = -1
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao)
      const p = Math.floor(t * 100)
      if (p !== ultimoPct) { ultimoPct = p; setPct(p) }
      if (agora - inicio >= duracao - SAIDA) setSaindo(true)
      if (t < 1) quadro = requestAnimationFrame(passo)
      else fim.current()
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [duracao])

  const mensagens = comSorteio
    ? ['Personalizando seu certificado...', 'Registrando seu DNA Fluzão...', 'Preparando sua surpresa de Ano Novo...', 'Finalizando seu certificado...']
    : ['Personalizando seu certificado...', 'Registrando seu DNA Fluzão...', 'Finalizando seu certificado...']
  const indice = Math.min(mensagens.length - 1, Math.floor((pct / 100) * mensagens.length))

  return (
    <div className={`natal ${saindo ? 'natal-saindo' : ''}`}>
      {!reduzido && (
        <div className="natal-particulas" aria-hidden="true">
          {PARTICULAS.map((p, i) => (
            <span
              key={i}
              className={p.floco ? 'floco' : ''}
              style={{ left: `${p.esquerda}%`, width: p.tamanho, height: p.tamanho, animationDelay: `${p.atraso}s`, animationDuration: `${p.duracao}s` }}
            >
              {p.floco ? '❄' : ''}
            </span>
          ))}
        </div>
      )}

      <div className="natal-conteudo">
        {comSorteio ? (
          <img
            className="natal-banner"
            src="/images/ano-novo-banner.webp"
            alt="Sorteio de Ano Novo Fluzão: participe e concorra a uma camisa oficial do Fluminense mais o Kit Tricolor com caneca, garrafa e chaveiro"
            width={900}
            height={1104}
          />
        ) : (
          <div className="natal-selo"><SeloDna tamanho={150} /></div>
        )}

        <div className="natal-progresso">
          <div className="natal-linha">
            <span className="natal-msg" key={indice} aria-live="polite">{mensagens[indice]}</span>
            <span className="natal-pct" aria-hidden="true">{pct}%</span>
          </div>
          <div
            className="natal-barra"
            role="progressbar"
            aria-label="Preparando seu certificado"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
        </div>
      </div>
    </div>
  )
}
