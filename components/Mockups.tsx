'use client'

// Vitrine da oferta: o certificado da pessoa + simulações (emoldurado, impresso, no celular).
//
// Uma única fonte de estado (`atual`):
//  - clique ou teclado: muda a aba NA HORA e rola até o painel; enquanto a rolagem
//    acontece, os eventos de rolagem intermediários são ignorados;
//  - arrastar com o dedo: a aba só muda quando a rolagem TERMINA, no painel onde parou.
import { KeyboardEvent, useEffect, useRef, useState } from 'react'
import { primeiroNome } from '@/lib/formatos'

type Props = { imagem: string | null; nome: string; modelo: string }

const ABAS = ['Seu certificado', 'Emoldurado', 'Impresso', 'No celular']

export default function Mockups({ imagem, nome, modelo }: Props) {
  const trilho = useRef<HTMLDivElement>(null)
  const faixaAbas = useRef<HTMLDivElement>(null)
  const botoes = useRef<(HTMLButtonElement | null)[]>([])
  const [atual, setAtual] = useState(0)
  const alvo = useRef<number | null>(null)
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)

  // deixa a aba ativa visível dentro da faixa de abas, sem mexer na página
  useEffect(() => {
    const faixa = faixaAbas.current
    const b = botoes.current[atual]
    if (!faixa || !b) return
    const esquerda = b.offsetLeft - (faixa.clientWidth - b.offsetWidth) / 2
    faixa.scrollTo({ left: Math.max(0, esquerda), behavior: 'smooth' })
  }, [atual])

  function selecionar(i: number, focar = false) {
    const el = trilho.current
    setAtual(i) // a intenção vale imediatamente
    alvo.current = i
    if (focar) botoes.current[i]?.focus()
    if (!el) return
    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: el.clientWidth * i, behavior: reduzido ? 'auto' : 'smooth' })
    // se não houver rolagem (já estava lá), libera a trava
    if (Math.round(el.scrollLeft / el.clientWidth) === i) terminar()
  }

  function terminar() {
    if (espera.current) clearTimeout(espera.current)
    const el = trilho.current
    if (!el) return
    const i = Math.round(el.scrollLeft / el.clientWidth)
    alvo.current = null
    setAtual(i)
  }

  // rolagem: nunca muda a aba no meio; só agenda a sincronização para quando parar
  function aoRolar() {
    if (espera.current) clearTimeout(espera.current)
    espera.current = setTimeout(terminar, 140)
  }

  useEffect(() => {
    const el = trilho.current
    if (!el) return
    const fim = () => terminar()
    el.addEventListener('scrollend', fim) // navegadores que já têm "fim da rolagem"
    return () => el.removeEventListener('scrollend', fim)
  }, [])

  function teclado(e: KeyboardEvent<HTMLDivElement>) {
    const ultimo = ABAS.length - 1
    const base = alvo.current ?? atual
    let n: number | null = null
    if (e.key === 'ArrowRight') n = base === ultimo ? 0 : base + 1
    else if (e.key === 'ArrowLeft') n = base === 0 ? ultimo : base - 1
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = ultimo
    if (n === null) return
    e.preventDefault()
    selecionar(n, true)
  }

  const img = (alt: string) =>
    imagem ? <img src={imagem} alt={alt} draggable={false} /> : <div className="mk-vazio" role="img" aria-label="Carregando a prévia" />

  return (
    <div className="mockups">
      <div className="mk-abas" ref={faixaAbas} role="tablist" aria-label="Como seu certificado pode ficar" onKeyDown={teclado}>
        {ABAS.map((a, i) => (
          <button
            key={a}
            ref={(b) => { botoes.current[i] = b }}
            id={`mk-aba-${i}`}
            role="tab"
            aria-selected={atual === i}
            aria-controls={`mk-painel-${i}`}
            tabIndex={atual === i ? 0 : -1}
            className={atual === i ? 'ativa' : ''}
            onClick={() => selecionar(i)}
          >
            {a}
          </button>
        ))}
      </div>

      <div className="mk-trilho" ref={trilho} onScroll={aoRolar}>
        <div className="mk-slide" id="mk-painel-0" role="tabpanel" aria-labelledby="mk-aba-0" inert={atual !== 0}>
          <div className="mk-plano">{img(`Seu certificado no modelo ${modelo}, com o seu nome (prévia com marca d'água)`)}</div>
        </div>

        <div className="mk-slide mk-parede" id="mk-painel-1" role="tabpanel" aria-labelledby="mk-aba-1" inert={atual !== 1}>
          <span className="mk-tag">Simulação</span>
          <div className="mk-quadro"><div className="mk-passe">{img('Simulação do certificado impresso e emoldurado na parede')}</div></div>
        </div>

        <div className="mk-slide mk-mesa" id="mk-painel-2" role="tabpanel" aria-labelledby="mk-aba-2" inert={atual !== 2}>
          <span className="mk-tag">Simulação</span>
          <div className="mk-folha">{img('Simulação do certificado impresso numa folha A4')}</div>
        </div>

        <div className="mk-slide mk-celular-fundo" id="mk-painel-3" role="tabpanel" aria-labelledby="mk-aba-3" inert={atual !== 3}>
          <span className="mk-tag">Simulação</span>
          <div className="mk-celular">
            <div className="mk-story">
              <p className="mk-story-topo">SOU TRICOLOR RAIZ 💙❤️</p>
              <div className="mk-story-cert">{img('Simulação do certificado compartilhado no story do celular')}</div>
              <p className="mk-story-nome">{primeiroNome(nome)} tem DNA Fluzão</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mk-pontos" aria-hidden="true">
        {ABAS.map((a, i) => <span key={a} className={atual === i ? 'ativo' : ''} />)}
      </div>
    </div>
  )
}
