import React, { useId } from 'react'

/**
 * ProductMind AI Brand Mark & Logo
 * Custom geometric "PM" trajectory squircle with self-drawing strokes
 * and pulsing intelligence beacon node at (38, 18).
 */
export function BrandLogo({ size = 48, animate = true, className = '' }) {
  const uid = useId().replace(/:/g, '')
  const gradientId = `pm-brand-gradient-${uid}`

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      className={`logo-mark ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7c4dff" />
          <stop offset="100%" stopColor="#22b8f0" />
        </linearGradient>
      </defs>

      {/* Background Squircle Badge */}
      <rect x="1" y="1" width="46" height="46" rx="13" fill={`url(#${gradientId})`} />

      {/* Orbital Arc */}
      <path
        d="M10 30 C 16 10, 32 10, 38 18"
        stroke="#ffffff"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
        className={animate ? 'logo-orbit' : ''}
      />

      {/* "P" and "M" Monogram Path */}
      <path
        d="M14 35 V14 h9 a7 7 0 0 1 0 14 h-9 M27 35 l5 -11 5 11"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animate ? 'logo-stroke' : ''}
      />

      {/* Glowing AI Node Point */}
      <circle
        cx="38"
        cy="18"
        r="2.6"
        fill="#ffffff"
        className={animate ? 'logo-node' : ''}
      />
    </svg>
  )
}

export default BrandLogo
