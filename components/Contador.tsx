'use client'

// Contador regressivo até o fim REAL da promoção (lib/config.ts > promocao.fimEm).
// O fim é o mesmo pra todo mundo (23:59:59 de Brasília) e não reinicia ao atualizar.
import { useEffect, useState } from 'react'

type Props = { fim: number; onExpirar: () => void }

function formatar(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const seg = s % 60
  return [h, m, seg].map((n) => String(n).padStart(2, '0')).join(':')
}

export default function Contador({ fim, onExpirar }: Props) {
  const [agora, setAgora] = useState(() => Date.now())

  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now()
      setAgora(n)
      if (n >= fim) { clearInterval(t); onExpirar() }
    }, 1000)
    return () => clearInterval(t)
  }, [fim, onExpirar])

  const restante = fim - agora
  return (
    <span className="contador-tempo" role="timer" aria-label={`Expira em ${formatar(restante).replace(/:/g, ' ')}`}>
      {formatar(restante)}
    </span>
  )
}
