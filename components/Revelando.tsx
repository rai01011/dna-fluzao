'use client'

// Passagem visual curta entre a última pergunta e o resultado.
// O resultado é calculado na hora (no próprio aparelho), então a tela dura só
// 4 s, com o GIF escolhido em lib/config.ts (ou 0,5 s com "reduzir movimento").
// Não finge análise: só retoma as respostas da pessoa.
// O leitor de tela não lê esta tela; quem anuncia é o título do resultado.
import { useEffect, useRef, useState } from 'react'
import SeloDna from './SeloDna'
import { CONFIG } from '@/lib/config'

type Props = { respostas: string[]; reduzido: boolean; onFim: () => void }

export const DURACAO_REVELACAO = 4000
export const DURACAO_REVELACAO_REDUZIDA = 500

// partículas douradas com posições fixas (sem sorteio, sem pulo de layout)
const PARTICULAS = Array.from({ length: 18 }, (_, i) => ({
  esquerda: (i * 37) % 100,
  atraso: (i * 0.29) % 1.6,
  duracao: 1.8 + ((i * 7) % 10) / 8,
  tamanho: 2 + (i % 4),
}))

function suavizar(t: number) {
  return 1 - Math.pow(1 - t, 3)
}

function semEmoji(t: string) {
  return t.replace(/[\p{Extended_Pictographic}‍️]/gu, '').trim()
}

export default function Revelando({ respostas, reduzido, onFim }: Props) {
  const [pct, setPct] = useState(0)
  const fim = useRef(onFim)
  fim.current = onFim

  useEffect(() => {
    if (reduzido) {
      const t = setTimeout(() => fim.current(), DURACAO_REVELACAO_REDUZIDA)
      return () => clearTimeout(t)
    }
    const inicio = performance.now()
    let quadro = 0
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / DURACAO_REVELACAO)
      setPct(Math.round(suavizar(t) * 100))
      if (t < 1) quadro = requestAnimationFrame(passo)
      else fim.current() // resultado pronto: mostra na hora
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [reduzido])

  if (reduzido) {
    return (
      <div className="revelando reduzido" aria-hidden="true">
        <SeloDna tamanho={120} />
      </div>
    )
  }

  const mensagens = [
    { titulo: 'A origem da sua paixão', detalhe: semEmoji(respostas[0] || '') },
    { titulo: 'Sua lealdade tricolor', detalhe: semEmoji(respostas[1] || '') },
    { titulo: 'O seu lema', detalhe: semEmoji(respostas[2] || '') },
  ]
  const indice = pct < 34 ? 0 : pct < 67 ? 1 : 2
  const msg = mensagens[indice]

  return (
    <div className="revelando" aria-hidden="true">
      <div className="particulas">
        {PARTICULAS.map((p, i) => (
          <span
            key={i}
            style={{
              left: `${p.esquerda}%`,
              width: p.tamanho,
              height: p.tamanho,
              animationDelay: `${p.atraso}s`,
              animationDuration: `${p.duracao}s`,
            }}
          />
        ))}
      </div>

      <p className="revelando-rotulo">REVELANDO SEU DNA FLUZÃO</p>

      {/* GIF do Tenor (lib/config.ts > gifRevelacao). Sem GIF: selo animado. */}
      <style>{`
        .revelando-gif { position: relative; width: min(64vw, 280px); aspect-ratio: ${CONFIG.gifProporcao || 1}; border-radius: 18px; overflow: hidden;
          background: rgba(255,255,255,.06); box-shadow: 0 16px 36px rgba(0,0,0,.5), 0 0 0 2px rgba(229,195,103,.6); }
        .revelando-gif iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; pointer-events: none; }
      `}</style>
      {CONFIG.gifRevelacao ? (
        <div className="revelando-gif">
          <iframe
            src={`https://tenor.com/embed/${CONFIG.gifRevelacao}`}
            title="GIF do Fluminense"
            tabIndex={-1}
            loading="eager"
            allow="autoplay"
          />
        </div>
      ) : (
        <div className="anel">
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r="112" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="6" />
            <circle cx="120" cy="120" r="112" fill="none" stroke="#e5c367" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 112} strokeDashoffset={2 * Math.PI * 112 * (1 - pct / 100)} transform="rotate(-90 120 120)" />
          </svg>
          <SeloDna tamanho={168} className="anel-selo" />
        </div>
      )}

      <p className="revelando-pct">{pct}%</p>
      <div className="revelando-msg" key={indice}>
        <strong>{msg.titulo}</strong>
        {msg.detalhe && <span>{msg.detalhe}</span>}
      </div>
    </div>
  )
}