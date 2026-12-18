import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Garante que as artes e as fontes do certificado e do RG vão junto pro servidor da Vercel
  outputFileTracingIncludes: {
    '/api/**': [
      './assets/modelos/**/*',
      './assets/rg/**/*',
      './assets/fontes/merriweather-900.woff',
      './assets/fontes/montserrat-800.ttf',
    ],
  },
}

export default nextConfig
