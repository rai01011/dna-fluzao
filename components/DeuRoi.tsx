'use client'

// Rastreio da Deu ROI. Convive com a UTMify. Só carrega nas páginas do funil:
// nunca no /admin nem nas páginas do certificado (o endereço leva o código do cliente).
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { CONFIG } from '@/lib/config'

const PAGINAS = ['/', '/teste', '/classico', '/obrigado']

export default function DeuRoi() {
  const caminho = usePathname()
  useEffect(() => {
    if (!CONFIG.deuroiCodigo || !PAGINAS.includes(caminho) || document.getElementById('deuroi')) return
    const s = document.createElement('script')
    s.id = 'deuroi'
    s.async = true
    s.src = `https://deuroi.com.br/utm/${CONFIG.deuroiCodigo}.js`
    document.head.appendChild(s)
  }, [caminho])
  return null
}
