// Ajudantes do navegador: eventos do funil, Meta Pixel, UTMs e link do checkout.
// REGRA: nunca mandar o nome digitado para nenhum lugar de análise.
import { CONFIG } from './config'

type Fbq = (...args: unknown[]) => void

// ── Sessão e variante do experimento ─────────────────────────
// Sessão = esta aba do navegador (sessionStorage, mesma política das UTMs).
export function idSessao(): string {
  try {
    let s = sessionStorage.getItem('dna_sessao')
    if (!s || !/^s_[a-z0-9]{12}$/.test(s)) {
      const letras = 'abcdefghijkmnpqrstuvwxyz23456789'
      s = 's_' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => letras[b % letras.length]).join('')
      sessionStorage.setItem('dna_sessao', s)
    }
    return s
  } catch {
    return 's_semstorage00'
  }
}

export type Variante = 'padrao' | 'A' | 'B'

// Variante fica fixa para a mesma pessoa (localStorage), pra ela não ver as duas.
export function varianteAtual(): Variante {
  if (CONFIG.experimentoPrecoNaEntrada !== 'ab') return 'padrao'
  try {
    let v = localStorage.getItem('dna_variante')
    if (v !== 'A' && v !== 'B') {
      v = Math.random() < 0.5 ? 'A' : 'B'
      localStorage.setItem('dna_variante', v)
    }
    return v as Variante
  } catch {
    return 'A'
  }
}

// ── Eventos do funil ─────────────────────────────────────────
export type EventoFunil =
  | 'visita'
  | 'quiz_iniciado'
  | 'pergunta_1'
  | 'pergunta_2'
  | 'pergunta_3'
  | 'resultado_visto'
  | 'nome_validado'
  | 'modelo_escolhido'
  | 'oferta_vista'
  | 'clique_cta'

// Como cada evento aparece no Meta Pixel (se o Pixel estiver configurado).
// O início real do checkout e a compra são medidos pelo pixel da Absolen e pelo webhook.
const NO_META: Partial<Record<EventoFunil, [string, string]>> = {
  quiz_iniciado: ['trackCustom', 'QuizIniciado'],
  resultado_visto: ['trackCustom', 'ResultadoVisto'],
  nome_validado: ['track', 'Lead'],
  modelo_escolhido: ['trackCustom', 'ModeloEscolhido'],
  oferta_vista: ['track', 'ViewContent'],
  clique_cta: ['trackCustom', 'CliqueComprar'],
}

// Registra UMA vez por sessão (voltar etapas e re-renderizar não duplica).
export function registrar(ev: EventoFunil, extra?: { ms?: number }) {
  try {
    const chave = `dna_ev_${ev}`
    if (sessionStorage.getItem(chave)) return
    sessionStorage.setItem(chave, '1')
  } catch {}

  try {
    const fbq = (window as unknown as { fbq?: Fbq }).fbq
    const meta = NO_META[ev]
    if (CONFIG.pixelId && fbq && meta) {
      const dados = ev === 'oferta_vista' ? { content_name: CONFIG.nomeOferta, value: CONFIG.precoValor, currency: 'BRL' } : undefined
      fbq(meta[0], meta[1], dados)
    }
  } catch {}

  try {
    const corpo = JSON.stringify({
      evento: ev,
      sessao: idSessao(),
      variante: varianteAtual(),
      ms: extra?.ms !== undefined ? Math.round(extra.ms) : undefined,
    })
    // sendBeacon não se perde quando a página muda (ex.: clique que vai pro checkout)
    if (navigator.sendBeacon) navigator.sendBeacon('/api/evento', new Blob([corpo], { type: 'application/json' }))
    else fetch('/api/evento', { method: 'POST', body: corpo, keepalive: true, headers: { 'Content-Type': 'application/json' } })
  } catch {}
}

// ── UTMs e checkout ──────────────────────────────────────────
const CHAVES_UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'sck', 'fbclid', 'xcod']

// Guarda as UTMs da chegada (o anúncio) pra repassar ao checkout
export function guardarUtms() {
  try {
    const p = new URLSearchParams(window.location.search)
    const atuais = JSON.parse(sessionStorage.getItem('dna_utms') || '{}')
    for (const k of CHAVES_UTM) if (p.get(k)) atuais[k] = p.get(k)
    sessionStorage.setItem('dna_utms', JSON.stringify(atuais))
  } catch {}
}

// A Deu ROI carimba a origem da venda no link (o checkout abre por código, não por <a>).
// Se o script não carregou ou mexeu no código do lead, segue o link original.
function carimboDeuRoi(link: string, leadId: string): string {
  try {
    const dr = (window as unknown as { drutm?: { stamp?: (u: string) => string } }).drutm
    const novo = dr?.stamp?.(link)
    if (novo && new URL(novo).searchParams.get(CONFIG.parametroLead) === leadId) return novo
  } catch {}
  return link
}

export function linkDoCheckout(leadId: string): string {
  if (!CONFIG.checkoutUrl) return ''
  const url = new URL(CONFIG.checkoutUrl)
  try {
    const utms = JSON.parse(sessionStorage.getItem('dna_utms') || '{}') as Record<string, string>
    for (const [k, v] of Object.entries(utms)) if (k !== CONFIG.parametroLead) url.searchParams.set(k, v)
  } catch {}
  // o código do lead é o que amarra a venda ao certificado
  url.searchParams.set(CONFIG.parametroLead, leadId)
  return carimboDeuRoi(url.toString(), leadId)
}

export function urlPrevia(modelo: string, nome: string, moldura = false) {
  const p = new URLSearchParams({ modelo, nome })
  if (moldura) p.set('moldura', '1')
  return `/api/previa?${p.toString()}`
}
