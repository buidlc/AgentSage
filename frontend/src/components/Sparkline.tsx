import { motion } from 'motion/react'

export default function Sparkline({
  values,
  width = 208,
  height = 56,
  color = 'var(--color-sage)',
}: {
  values: number[]
  width?: number
  height?: number
  color?: string
}) {
  const series = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0]
  const min = Math.min(...series)
  const max = Math.max(...series)
  const span = max - min || 1
  const pad = 4
  const innerH = height - pad * 2

  const pts = series.map((v, i) => {
    const x = (i / (series.length - 1)) * width
    const y = pad + innerH - ((v - min) / span) * innerH
    return [x, y] as const
  })

  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width} ${height} L0 ${height} Z`
  const [lastX, lastY] = pts[pts.length - 1]
  const id = `spark-${Math.round(width)}-${Math.round(color.length)}`

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path
        d={area}
        fill={`url(#${id})`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.5 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: 'easeInOut' }}
      />
      <motion.circle
        cx={lastX}
        cy={lastY}
        r="2.6"
        fill={color}
        initial={{ opacity: 0, scale: 0 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, delay: 1.05 }}
      />
      <motion.circle
        cx={lastX}
        cy={lastY}
        r="2.6"
        fill={color}
        className="animate-pulse-soft"
        style={{ filter: 'blur(3px)' }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.8 }}
        transition={{ delay: 1.05 }}
      />
    </svg>
  )
}
