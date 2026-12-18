// Selo DNA Fluzão (desenho próprio, sem escudo do clube).
type Props = { tamanho?: number; className?: string }

export default function SeloDna({ tamanho = 140, className }: Props) {
  const fonte = { fontFamily: 'var(--fonte-texto), Arial, sans-serif', fontWeight: 900 }
  return (
    <svg
      className={className}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 200 200"
      role="img"
      aria-label="Selo DNA Fluzão"
    >
      <defs>
        <linearGradient id="selo-ouro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e39b" />
          <stop offset="0.45" stopColor="#c99a2e" />
          <stop offset="0.7" stopColor="#f1d77f" />
          <stop offset="1" stopColor="#9c7420" />
        </linearGradient>
        <radialGradient id="selo-fundo" cx="50%" cy="40%" r="65%">
          <stop offset="0" stopColor="#ebebeb" />
          <stop offset="1" stopColor="#202020" />
        </radialGradient>
        <path id="selo-arco-cima" d="M 30 100 A 70 70 0 0 1 170 100" />
        <path id="selo-arco-baixo" d="M 36 100 A 64 64 0 0 0 164 100" />
      </defs>

      <circle cx="100" cy="100" r="97" fill="url(#selo-ouro)" />
      <circle cx="100" cy="100" r="90" fill="url(#selo-fundo)" />
      <circle cx="100" cy="100" r="86" fill="none" stroke="#e5c367" strokeOpacity="0.55" strokeWidth="1" />

      <text style={{ ...fonte, letterSpacing: '3px' }} fontSize="15" fill="#f4dc8c">
        <textPath href="#selo-arco-cima" startOffset="50%" textAnchor="middle">DNA FLUZÃO</textPath>
      </text>
      <text style={{ ...fonte, letterSpacing: '2px' }} fontSize="11.5" fill="#f4dc8c">
        <textPath href="#selo-arco-baixo" startOffset="50%" textAnchor="middle" dominantBaseline="hanging">TRICOLOR RAIZ</textPath>
      </text>

      <circle cx="100" cy="100" r="56" fill="#0c0c0c" stroke="url(#selo-ouro)" strokeWidth="4" />
      <g fill="#e5c367">
        <path d="M100 58l3 6.2 6.8 1-4.9 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z" />
        <path d="M78 64l2 4.1 4.5.7-3.3 3.2.8 4.5-4-2.1-4 2.1.8-4.5-3.3-3.2 4.5-.7z" opacity="0.8" />
        <path d="M122 64l2 4.1 4.5.7-3.3 3.2.8 4.5-4-2.1-4 2.1.8-4.5-3.3-3.2 4.5-.7z" opacity="0.8" />
      </g>
      <text x="100" y="115" textAnchor="middle" style={{ ...fonte, letterSpacing: '1px' }} fontSize="34" fill="#ffffff">DNA</text>
      <text x="100" y="134" textAnchor="middle" style={{ ...fonte, letterSpacing: '4px' }} fontSize="10" fill="#e5c367">2026</text>

      <g fill="none" stroke="#e5c367" strokeWidth="2" strokeLinecap="round" opacity="0.9">
        <path d="M60 128c4 8 11 14 20 17" />
        <path d="M140 128c-4 8-11 14-20 17" />
      </g>
    </svg>
  )
}
