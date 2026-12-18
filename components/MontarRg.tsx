'use client'

// RG Tricolor (order bump): o cliente escolhe a foto, ajusta no quadro 3x4,
// informa desde quando torce e escolhe o lema. O RG sai na hora.
import { useEffect, useRef, useState } from 'react'
import { ANO_FUNDACAO, LEMAS_RG } from '@/lib/rgDados'

export type InfoRg = {
  registro: string
  desde: string
  lema: string
  montado: boolean
  edicoesRestantes: number
}

// quadro da foto (proporção do espaço 3x4 da arte: 370 x 505)
const QL = 222
const QA = 303
const SAIDA_L = 740
const SAIDA_A = 1010

type Ajuste = { zoom: number; x: number; y: number }

function desenhar(ctx: CanvasRenderingContext2D, img: HTMLImageElement, a: Ajuste, l: number, h: number) {
  const k = l / QL
  const base = Math.max(QL / img.naturalWidth, QA / img.naturalHeight)
  const escala = base * a.zoom * k
  const w = img.naturalWidth * escala
  const alt = img.naturalHeight * escala
  ctx.fillStyle = '#f4efe3'
  ctx.fillRect(0, 0, l, h)
  ctx.drawImage(img, (l - w) / 2 + a.x * k, (h - alt) / 2 + a.y * k, w, alt)
}

// não deixa a foto sair do quadro (sem bordas vazias)
function limitar(img: HTMLImageElement, a: Ajuste): Ajuste {
  const base = Math.max(QL / img.naturalWidth, QA / img.naturalHeight)
  const w = img.naturalWidth * base * a.zoom
  const h = img.naturalHeight * base * a.zoom
  const mx = Math.max(0, (w - QL) / 2)
  const my = Math.max(0, (h - QA) / 2)
  return { zoom: a.zoom, x: Math.min(mx, Math.max(-mx, a.x)), y: Math.min(my, Math.max(-my, a.y)) }
}

export default function MontarRg({ token, rg, onSalvo }: { token: string; rg: InfoRg; onSalvo: () => Promise<void> | void }) {
  const [editando, setEditando] = useState(!rg.montado)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [ajuste, setAjuste] = useState<Ajuste>({ zoom: 1, x: 0, y: 0 })
  const [desde, setDesde] = useState(rg.desde)
  const [lema, setLema] = useState(LEMAS_RG.includes(rg.lema) ? rg.lema : LEMAS_RG[0])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const arrasto = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const anoAtual = new Date().getFullYear()

  useEffect(() => {
    const c = canvas.current
    if (!c || !img) return
    const ctx = c.getContext('2d')
    if (ctx) desenhar(ctx, img, ajuste, c.width, c.height)
  }, [img, ajuste])

  function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return
    setErro('')
    const url = URL.createObjectURL(arquivo)
    const i = new Image()
    i.onload = () => { setImg(i); setAjuste({ zoom: 1, x: 0, y: 0 }) }
    i.onerror = () => setErro('Não consegui abrir essa foto. Tente outra.')
    i.src = url
  }

  function iniciar(e: React.PointerEvent) {
    if (!img) return
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    arrasto.current = { px: e.clientX, py: e.clientY, x: ajuste.x, y: ajuste.y }
  }
  function mover(e: React.PointerEvent) {
    const a = arrasto.current
    if (!a || !img) return
    setAjuste((atual) => limitar(img, { zoom: atual.zoom, x: a.x + e.clientX - a.px, y: a.y + e.clientY - a.py }))
  }
  function soltar() { arrasto.current = null }

  async function salvar() {
    if (enviando) return
    setErro('')
    if (!img && !rg.montado) { setErro('Escolha uma foto.'); return }
    if (!/^\d{4}$/.test(desde) || Number(desde) < ANO_FUNDACAO || Number(desde) > anoAtual) {
      setErro(`Digite o ano em que você virou tricolor (entre ${ANO_FUNDACAO} e ${anoAtual}).`)
      return
    }
    setEnviando(true)
    try {
      let foto = ''
      if (img) {
        const c = document.createElement('canvas')
        c.width = SAIDA_L
        c.height = SAIDA_A
        const ctx = c.getContext('2d')
        if (!ctx) throw new Error('Não consegui preparar a foto.')
        desenhar(ctx, img, ajuste, SAIDA_L, SAIDA_A)
        foto = c.toDataURL('image/jpeg', 0.85)
      }
      const r = await fetch(`/api/entrega/${token}/rg`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ desde, lema, foto }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro)
      setEditando(false)
      setImg(null)
      setVersao((v) => v + 1)
      await onSalvo()
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível gerar agora. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  const base = `/api/entrega/${token}/rg`

  return (
    <section style={{ marginTop: 34, paddingTop: 26, borderTop: '2px solid rgba(229,195,103,.45)' }}>
      <p className="selo">🪪 RG TRICOLOR · {rg.registro}</p>

      {!editando && rg.montado && (
        <>
          <h2 className="pergunta">Seu RG Tricolor está pronto!</h2>
          <img className="certificado-final" src={`${base}?lado=frente&ver=1&v=${versao}`} alt="Frente do seu RG Tricolor" />
          <img className="certificado-final" src={`${base}?lado=verso&ver=1&v=${versao}`} alt="Verso do seu RG Tricolor" style={{ marginTop: 12 }} />
          <div className="botoes">
            <a className="botao" href={`${base}?formato=pdf`}>BAIXAR PDF PARA IMPRIMIR</a>
            <a className="botao secundario" href={`${base}?lado=frente`}>BAIXAR FRENTE</a>
            <a className="botao secundario" href={`${base}?lado=verso`}>BAIXAR VERSO</a>
          </div>
          <p className="texto" style={{ fontSize: 14 }}>
            Imprima o PDF em tamanho real (100%), recorte nas marcas, cole frente e verso e plastifique.
          </p>
          {rg.edicoesRestantes > 0 && (
            <button className="link" onClick={() => setEditando(true)}>Trocar a foto ou os dados</button>
          )}
        </>
      )}

      {editando && (
        <>
          <h2 className="pergunta">Monte seu RG Tricolor</h2>
          <p className="texto">Escolha uma foto do rosto, de frente e com boa luz. Depois arraste e use o zoom para encaixar no quadro.</p>

          <div className="cartao">
            <label>Sua foto</label>
            <input id="foto-rg" type="file" accept="image/*" onChange={(e) => escolherFoto(e.target.files?.[0])} style={{ display: 'none' }} />
            <label
              htmlFor="foto-rg"
              style={{
                display: 'block', textAlign: 'center', padding: '13px 12px', borderRadius: 10, cursor: 'pointer',
                border: '2px dashed #111111', background: 'rgba(17, 17, 17,.06)', fontWeight: 800, margin: '6px 0 4px',
              }}
            >
              📷 {img ? 'TROCAR FOTO' : 'TIRAR OU ESCOLHER FOTO'}
            </label>

            {img && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, margin: '14px 0' }}>
                <canvas
                  ref={canvas}
                  width={QL * 2}
                  height={QA * 2}
                  onPointerDown={iniciar}
                  onPointerMove={mover}
                  onPointerUp={soltar}
                  onPointerCancel={soltar}
                  style={{ width: QL, height: QA, borderRadius: 12, border: '3px solid #d4af37', boxShadow: '0 0 0 3px #111111', touchAction: 'none', cursor: 'grab' }}
                />
                <label htmlFor="zoom-rg" style={{ margin: 0 }}>Zoom</label>
                <input
                  id="zoom-rg" type="range" min={1} max={3} step={0.01} value={ajuste.zoom}
                  onChange={(e) => setAjuste((a) => limitar(img, { ...a, zoom: Number(e.target.value) }))}
                  style={{ width: QL }}
                />
              </div>
            )}
            {!img && rg.montado && <p className="texto" style={{ fontSize: 14 }}>Se não escolher outra foto, mantemos a atual.</p>}

            <label htmlFor="desde-rg">Torcedor desde (ano)</label>
            <input
              id="desde-rg" inputMode="numeric" maxLength={4} placeholder="Ex.: 1998"
              value={desde} onChange={(e) => setDesde(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />

            <label>Seu lema (vai no verso)</label>
            <div style={{ display: 'grid', gap: 8 }}>
              {LEMAS_RG.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={lema === t ? 'marcado' : ''}
                  onClick={() => setLema(t)}
                  style={{
                    textAlign: 'left', padding: '10px 12px', borderRadius: 10, cursor: 'pointer',
                    border: lema === t ? '2px solid #111111' : '1px solid rgba(0,0,0,.15)',
                    background: lema === t ? 'rgba(17, 17, 17,.08)' : 'transparent', color: 'inherit', font: 'inherit',
                  }}
                >
                  {lema === t ? '✓ ' : ''}{t}
                </button>
              ))}
            </div>
          </div>

          {erro && <p className="texto" style={{ color: '#ffb4b4' }}>{erro}</p>}
          <button className="botao" disabled={enviando} onClick={salvar}>
            {enviando ? 'GERANDO SEU RG...' : 'GERAR MEU RG TRICOLOR →'}
          </button>
          {rg.montado && <p style={{ marginTop: 14 }}><button className="link" onClick={() => { setEditando(false); setImg(null) }}>Cancelar</button></p>}
          <p className="texto" style={{ fontSize: 12, opacity: 0.8 }}>Item comemorativo, sem validade documental.</p>
        </>
      )}
    </section>
  )
}
