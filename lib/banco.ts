// Banco de dados (Upstash Redis). Sem as variáveis do Upstash configuradas,
// usa a memória do computador: serve pra testar no npm run dev, mas
// NÃO serve em produção (apaga tudo a cada reinício).
import { Redis } from '@upstash/redis'

const temRedis = !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)

const redis = temRedis
  ? new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! })
  : null

if (!temRedis) console.warn('⚠️ Upstash não configurado: usando memória (só pra teste local).')

type Memoria = { kv: Map<string, unknown>; sets: Map<string, Set<string>>; listas: Map<string, string[]> }
const g = globalThis as unknown as { __memoriaDna?: Memoria }
const mem: Memoria = g.__memoriaDna || (g.__memoriaDna = { kv: new Map(), sets: new Map(), listas: new Map() })

export async function ler<T>(chave: string): Promise<T | null> {
  if (redis) return (await redis.get<T>(chave)) ?? null
  return (mem.kv.get(chave) as T) ?? null
}

export async function gravar(chave: string, valor: unknown, segundos?: number): Promise<void> {
  if (redis) {
    if (segundos) await redis.set(chave, valor, { ex: segundos })
    else await redis.set(chave, valor)
    return
  }
  mem.kv.set(chave, valor)
}

// Grava só se ainda não existir. Devolve true se gravou (serve pra nunca processar 2x).
export async function gravarSeNaoExiste(chave: string, valor: unknown, segundos?: number): Promise<boolean> {
  if (redis) {
    const r = segundos
      ? await redis.set(chave, valor, { nx: true, ex: segundos })
      : await redis.set(chave, valor, { nx: true })
    return r === 'OK'
  }
  if (mem.kv.has(chave)) return false
  mem.kv.set(chave, valor)
  return true
}

export async function apagar(chave: string): Promise<void> {
  if (redis) await redis.del(chave)
  else mem.kv.delete(chave)
}

export async function somar(chave: string, segundos?: number): Promise<number> {
  if (redis) {
    const n = await redis.incr(chave)
    if (segundos && n === 1) await redis.expire(chave, segundos)
    return n
  }
  const n = Number(mem.kv.get(chave) || 0) + 1
  mem.kv.set(chave, n)
  return n
}

// Soma um valor qualquer (ex.: milissegundos, para tirar média de tempo)
export async function somarValor(chave: string, valor: number, segundos?: number): Promise<number> {
  if (redis) {
    const n = await redis.incrby(chave, valor)
    if (segundos && n === valor) await redis.expire(chave, segundos)
    return n
  }
  const n = Number(mem.kv.get(chave) || 0) + valor
  mem.kv.set(chave, n)
  return n
}

export async function adicionarNoConjunto(chave: string, valor: string): Promise<void> {
  if (redis) await redis.sadd(chave, valor)
  else {
    if (!mem.sets.has(chave)) mem.sets.set(chave, new Set())
    mem.sets.get(chave)!.add(valor)
  }
}

export async function lerConjunto(chave: string): Promise<string[]> {
  if (redis) return (await redis.smembers(chave)) as string[]
  return [...(mem.sets.get(chave) || [])]
}

// Guarda os últimos N itens de uma lista (usado pro log do webhook).
export async function guardarNaLista(chave: string, valor: string, maximo: number): Promise<void> {
  if (redis) {
    await redis.lpush(chave, valor)
    await redis.ltrim(chave, 0, maximo - 1)
    return
  }
  const l = mem.listas.get(chave) || []
  l.unshift(valor)
  mem.listas.set(chave, l.slice(0, maximo))
}

export async function lerLista(chave: string, quantos: number): Promise<unknown[]> {
  if (redis) return await redis.lrange(chave, 0, quantos - 1)
  return (mem.listas.get(chave) || []).slice(0, quantos).map((s) => {
    try { return JSON.parse(s) } catch { return s }
  })
}

// ── Hash (contadores do funil: 1 comando por evento) ──
export async function somarNoHash(chave: string, campo: string, valor = 1): Promise<void> {
  if (redis) { await redis.hincrby(chave, campo, valor); return }
  const h = (mem.kv.get(chave) as Record<string, number>) || {}
  h[campo] = (h[campo] || 0) + valor
  mem.kv.set(chave, h)
}

export async function expirar(chave: string, segundos: number): Promise<void> {
  if (redis) await redis.expire(chave, segundos)
}

export async function lerHash(chave: string): Promise<Record<string, number>> {
  if (redis) {
    const h = (await redis.hgetall<Record<string, unknown>>(chave)) || {}
    return Object.fromEntries(Object.entries(h).map(([k, v]) => [k, Number(v) || 0]))
  }
  return { ...((mem.kv.get(chave) as Record<string, number>) || {}) }
}

export async function lerVarios(chaves: string[]): Promise<number[]> {
  if (!chaves.length) return []
  if (redis) return ((await redis.mget<unknown[]>(...chaves)) || []).map((v) => Number(v) || 0)
  return chaves.map((c) => Number(mem.kv.get(c)) || 0)
}
