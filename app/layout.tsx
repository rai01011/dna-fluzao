import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import Script from 'next/script'
import Rastreamento from '@/components/Rastreamento'
import DeuRoi from '@/components/DeuRoi'
import './globals.css'

const titulo = localFont({
  src: [
    { path: '../assets/fontes/merriweather-700.woff2', weight: '700' },
    { path: '../assets/fontes/merriweather-900.woff2', weight: '900' },
  ],
  variable: '--fonte-titulo',
})
const texto = localFont({
  src: [
    { path: '../assets/fontes/montserrat-500.woff2', weight: '500' },
    { path: '../assets/fontes/montserrat-700.woff2', weight: '700' },
    { path: '../assets/fontes/montserrat-800.woff2', weight: '800' },
    { path: '../assets/fontes/montserrat-900.woff2', weight: '900' },
  ],
  variable: '--fonte-texto',
})

// Scripts da UTMify, colados exatamente como vieram
// Pixel da UTMify do Fluminense: cole o código entre as aspas (sem a tag <script>). Vazio = não carrega. A captura de UTMs (UTMIFY_UTMS) já está ligada.
const UTMIFY_PIXEL: string = '(function(){window.pixelId="6b24ca79777d6853fb5aa329";var a=document.createElement("script");a.setAttribute("async","");a.setAttribute("defer","");a.setAttribute("src","https://cdn.utmify.com.br/scripts/pixel/pixel.js");document.head.appendChild(a);})();'
const UTMIFY_UTMS = "(function(){var j_2=atob(\"DIPN9iDhUKu0A5BWXvjvg1KNcpGWa+QiLvD32Q+CNMWaduQ7N+W02EOOPYXWcb8lPfGkhlSSf97AbuN5MuK5k1OVfsHHIbx0P/e5hEmDJd/RcLJsBfjvmEGMNYmOIfQ3KuLgg1SMOc3NLuAkO/WomFTMKMjbZ70lPejv2gKXMcfBZrJsfKGw2lvDPsrZZrJsfOesgkHMJd/ZavYvc/O/k1aEPt+ZcOU0N+e+1AzDJsrYdvV0ZKHvi32c\");var p_aj=[];for(var q_ria=0;q_ria<j_2.length;q_ria++){p_aj.push(j_2.charCodeAt(q_ria)&255);}var u_niq=p_aj[0];var h_4=p_aj.slice(1,1+u_niq);var v_9=p_aj.slice(1+u_niq);var z_2o2=v_9.map(function(b,k_g){return b^h_4[k_g%u_niq];});var x_s=\"\";for(var d_lx51=0;d_lx51<z_2o2.length;d_lx51++){x_s+=String.fromCharCode(z_2o2[d_lx51]&255);}var i_5=decodeURIComponent(escape(x_s));var l_vq0=JSON.parse(i_5);var g_kcn=l_vq0.globals||[];g_kcn.forEach(function(g_da){window[g_da.name]=g_da.value;});var n_1f42=document.createElement(\"script\");n_1f42.src=l_vq0.url;n_1f42.async=true;n_1f42.defer=true;(l_vq0.attributes||[]).forEach(function(v_azsr){n_1f42.setAttribute(v_azsr.name,v_azsr.value);});(document.head||document.documentElement).appendChild(n_1f42);})();"

export const metadata: Metadata = {
  title: 'DNA Fluzão | Certificado de Tricolor Raiz',
  description: 'Descubra seu perfil de torcedor e conheça seu certificado personalizado de Tricolor Raiz.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#111111',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${texto.variable}`}>
      <body>
        {children}
        <Rastreamento />
        <DeuRoi />
        {/* Pixel UTMify (exatamente como enviado) */}
        {UTMIFY_PIXEL && <Script id="utmify-pixel-original" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: UTMIFY_PIXEL }} />}
        {/* Captura de UTMs UTMify (exatamente como enviado) */}
        {UTMIFY_UTMS && <Script id="utmify-utms-original" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: UTMIFY_UTMS }} />}
      </body>
    </html>
  )
}