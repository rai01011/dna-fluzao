// Meta Pixel + UTMify. Só carregam se os IDs estiverem preenchidos no lib/config.ts
import Script from 'next/script'
import { CONFIG } from '@/lib/config'

export default function Rastreamento() {
  return (
    <>
      {CONFIG.pixelId && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${CONFIG.pixelId}');fbq('track','PageView');`}
        </Script>
      )}
      {CONFIG.utmifyPixelId && (
        <>
          <Script id="utmify-pixel" strategy="afterInteractive">
            {`window.pixelId="${CONFIG.utmifyPixelId}";var a=document.createElement("script");
a.setAttribute("async","");a.setAttribute("defer","");
a.setAttribute("src","https://cdn.utmify.com.br/scripts/pixel/pixel.js");document.head.appendChild(a);`}
          </Script>
          <Script
            src="https://cdn.utmify.com.br/scripts/utms/latest.js"
            data-utmify-prevent-subids=""
            strategy="afterInteractive"
          />
        </>
      )}
    </>
  )
}
