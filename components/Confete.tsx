'use client'

// Chuva de confete vermelho, dourado e branco (leve, some sozinha em ~3 s).
// Não roda para quem pediu "reduzir movimento" no celular.
import { useEffect, useRef } from 'react'

const CORES = ['#ebebeb', '#ebebeb', '#e5c367', '#f3dc8e', '#ffffff']

export default function Confete({ ativo }: { ativo: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!ativo) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const W = window.innerWidth
    const H = window.innerHeight
    c.width = W * dpr
    c.height = H * dpr
    ctx.scale(dpr, dpr)

    const pecas = Array.from({ length: 120 }, (_, i) => {
      const daEsquerda = i % 2 === 0
      return {
        x: daEsquerda ? W * 0.15 : W * 0.85,
        y: H * 0.42,
        vx: (daEsquerda ? 1 : -1) * (2 + Math.random() * 5) + (Math.random() - 0.5) * 2,
        vy: -(7 + Math.random() * 7),
        giro: Math.random() * Math.PI,
        vg: (Math.random() - 0.5) * 0.3,
        w: 6 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        cor: CORES[i % CORES.length],
      }
    })

    const inicio = performance.now()
    let quadro = 0
    const desenhar = (agora: number) => {
      const t = agora - inicio
      ctx.clearRect(0, 0, W, H)
      for (const p of pecas) {
        p.vy += 0.28
        p.vx *= 0.99
        p.x += p.vx
        p.y += p.vy
        p.giro += p.vg
        ctx.save()
        ctx.globalAlpha = Math.max(0, 1 - t / 3000)
        ctx.translate(p.x, p.y)
        ctx.rotate(p.giro)
        ctx.fillStyle = p.cor
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.giro * 2)) + 1)
        ctx.restore()
      }
      if (t < 3000) quadro = requestAnimationFrame(desenhar)
      else ctx.clearRect(0, 0, W, H)
    }
    quadro = requestAnimationFrame(desenhar)
    return () => cancelAnimationFrame(quadro)
  }, [ativo])

  return <canvas ref={ref} className="confete" aria-hidden="true" />
}
