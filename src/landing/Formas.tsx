// Formas de la identidad de Gentork: rombos concéntricos y franjas inclinadas.

export function Rombos({ claro = false }: { claro?: boolean }) {
  const c = claro ? '#0066ff' : '#2d7bff'
  return (
    <svg viewBox="0 0 600 600" fill="none" aria-hidden>
      <g stroke={c} strokeWidth="1.6" className="rombo-g">
        <rect x="100" y="100" width="400" height="400" transform="rotate(45 300 300)" opacity=".5" pathLength="1" />
        <rect x="160" y="160" width="280" height="280" transform="rotate(45 300 300)" opacity=".7" pathLength="1" />
        <rect x="220" y="220" width="160" height="160" transform="rotate(45 300 300)" opacity=".9" pathLength="1" />
      </g>
    </svg>
  )
}

export function Franjas({ className = '' }: { className?: string; invertido?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 220 160" aria-hidden>
      <polygon points="0,0 120,0 70,160 0,160" fill="#0066ff" />
      <polygon points="140,0 168,0 118,160 90,160" fill="#6dcbff" />
    </svg>
  )
}
