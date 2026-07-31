import { useId } from 'react'
import type { Health } from '@/types'

const strokeFor: Record<Health, string> = {
  healthy: 'var(--ok)',
  watch: 'var(--warn)',
  drifting: 'var(--bad)',
}

function toPath(series: number[], w: number, h: number, pad: number): string {
  if (series.length === 0) return ''
  const innerW = w - pad * 2
  const innerH = h - pad * 2
  return series
    .map((v, i) => {
      const x = pad + (innerW * i) / (series.length - 1)
      // series is 0..1 where higher = better; invert for screen space
      const y = pad + innerH * (1 - Math.max(0, Math.min(1, v)))
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

export interface TrendChartProps {
  series: number[]
  /** Optional flat/other comparison line, drawn dashed and faint. */
  prediction?: number[]
  health?: Health
  /** Stroke colour override (defaults to health tone). */
  color?: string
  height?: number
  className?: string
  ariaLabel?: string
}

/**
 * A calm line chart in the Apple-Health register: thin stroke, faint dashed
 * comparison, generous whitespace, no fills or glow. It supports a decision;
 * it never dominates the page.
 */
export function TrendChart({
  series,
  prediction,
  health = 'healthy',
  color,
  height = 48,
  className,
  ariaLabel,
}: TrendChartProps) {
  const w = 560
  const h = 170
  const pad = 8
  const stroke = color ?? strokeFor[health]
  const titleId = useId()

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      height={height}
      preserveAspectRatio="none"
      role="img"
      aria-labelledby={ariaLabel ? titleId : undefined}
      aria-hidden={ariaLabel ? undefined : true}
      className={className}
    >
      {ariaLabel && <title id={titleId}>{ariaLabel}</title>}
      {prediction && (
        <path
          d={toPath(prediction, w, h, pad)}
          fill="none"
          stroke="var(--text-3)"
          strokeWidth={1.25}
          strokeDasharray="2 6"
          opacity={0.5}
        />
      )}
      <path
        d={toPath(series, w, h, pad)}
        fill="none"
        stroke={stroke}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
