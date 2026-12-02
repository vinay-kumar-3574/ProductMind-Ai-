import React, { useId } from 'react'
import { Link } from 'react-router-dom'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { BrandLogo } from '../../components/common/BrandLogo'
import './auth.css'

const PREVIEW_TELEMETRY = [
  { date: '3 Nov', score: 32, signals: 9 },
  { date: '5 Nov', score: 40, signals: 13 },
  { date: '7 Nov', score: 37, signals: 11 },
  { date: '9 Nov', score: 59, signals: 17 },
  { date: '11 Nov', score: 47, signals: 13 },
  { date: '13 Nov', score: 52, signals: 16 },
  { date: '15 Nov', score: 44, signals: 14 },
  { date: '17 Nov', score: 77, signals: 21 },
  { date: '19 Nov', score: 63, signals: 17 },
  { date: '21 Nov', score: 71, signals: 19 },
  { date: '23 Nov', score: 58, signals: 15 },
  { date: '25 Nov', score: 88, signals: 24 },
  { date: '27 Nov', score: 76, signals: 20 },
  { date: '29 Nov', score: 91, signals: 25 },
  { date: '31 Nov', score: 87, signals: 21 },
]

const X_TICKS = ['3 Nov', '7 Nov', '11 Nov', '15 Nov', '19 Nov', '23 Nov', '27 Nov', '31 Nov']

export function handleSpotlightMove(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  const x = ((e.clientX - rect.left) / rect.width) * 100
  const y = ((e.clientY - rect.top) / rect.height) * 100
  e.currentTarget.style.setProperty('--px', `${x.toFixed(2)}%`)
  e.currentTarget.style.setProperty('--py', `${y.toFixed(2)}%`)
}

/**
 * ProductMind AI Brand Mark & Logo wrapper for Authentication pages
 */
export function AuthBrandLogo() {
  return <BrandLogo size={36} />
}

function PreviewTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null
  return (
    <div
      style={{
        background: 'oklch(0.145 0.024 272 / 0.92)',
        backdropFilter: 'blur(12px)',
        border: '1px solid oklch(0.8 0.02 270 / 0.14)',
        borderRadius: '10px',
        padding: '8px 11px',
        boxShadow: '0 12px 28px -10px rgba(0, 0, 0, 0.55)',
      }}
    >
      <div
        style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '10px',
          color: 'oklch(0.64 0.025 263)',
          marginBottom: '4px',
        }}
      >
        {label}
      </div>
      {payload.map((entry) => (
        <div
          key={entry.dataKey}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '11px',
            fontWeight: 600,
            color: 'oklch(0.97 0.006 260)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '9999px',
              background: entry.color,
            }}
          />
          <span>{entry.dataKey === 'score' ? 'Health Index' : 'Signals'}:</span>
          <span>{entry.value}</span>
        </div>
      ))}
    </div>
  )
}

export function AuthLayout({ children }) {
  const violetGradId = useId().replace(/:/g, '')
  const cyanGradId = useId().replace(/:/g, '')

  return (
    <div className="auth-root">
      <div className="auth-grid">
        {/* Left Editorial Hero & Live Preview Panel */}
        <section className="auth-art" aria-label="ProductMind AI Platform Overview">
          <div className="auth-art-inner">
            {/* Top Brand Mark */}
            <div className="auth-stagger-1" style={{ marginBottom: '44px' }}>
              <Link to="/signin" className="auth-brand-row brand">
                <AuthBrandLogo />
                <span
                  style={{
                    fontSize: '15px',
                    fontWeight: 600,
                    letterSpacing: '-0.02em',
                    color: 'var(--auth-fg)',
                  }}
                >
                  Product Mind
                </span>
                <span className="auth-ai-pill">AI</span>
              </Link>
            </div>

            {/* Monospace Eyebrow */}
            <div className="auth-stagger-2" style={{ marginBottom: '18px' }}>
              <span className="auth-eyebrow">PRODUCT INTELLIGENCE WORKSPACE</span>
            </div>

            {/* Typographic Hook */}
            <h1 className="auth-hook auth-stagger-3" style={{ marginBottom: '42px' }}>
              <span style={{ display: 'block' }}>Better signals.</span>
              <span style={{ display: 'block' }}>Sharper decisions.</span>
              <span className="auth-hook-accent" style={{ display: 'block' }}>
                Stronger products.
              </span>
            </h1>

            {/* Floating Live Preview Card */}
            <div
              className="auth-panel auth-stagger-4"
              onMouseMove={handleSpotlightMove}
              style={{ padding: '20px 22px 14px' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  marginBottom: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      width: '3px',
                      height: '13px',
                      borderRadius: '2px',
                      background: 'var(--auth-gradient)',
                      display: 'inline-block',
                    }}
                  />
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      letterSpacing: '-0.015em',
                      color: 'var(--auth-fg)',
                    }}
                  >
                    Your product, at a glance.
                  </span>
                </div>

                <span className="auth-health-pill">Healthy · 87/100</span>
              </div>

              <div style={{ width: '100%', height: '190px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={PREVIEW_TELEMETRY}
                    margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={`violet-${violetGradId}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="oklch(0.63 0.24 292)" stopOpacity={0.34} />
                        <stop offset="60%" stopColor="oklch(0.73 0.14 236)" stopOpacity={0.12} />
                        <stop offset="100%" stopColor="oklch(0.73 0.14 236)" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id={`cyan-${cyanGradId}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="oklch(0.73 0.14 236)" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="oklch(0.73 0.14 236)" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      stroke="oklch(0.8 0.02 270 / 0.08)"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      ticks={X_TICKS}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: 'oklch(0.64 0.025 263)',
                        fontSize: 10,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                      dy={6}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: 'oklch(0.64 0.025 263)',
                        fontSize: 10,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    />
                    <Tooltip content={<PreviewTooltip />} cursor={{ stroke: 'oklch(0.8 0.02 270 / 0.16)' }} />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="oklch(0.63 0.24 292)"
                      strokeWidth={2}
                      fill={`url(#violet-${violetGradId})`}
                      animationDuration={950}
                    />
                    <Area
                      type="monotone"
                      dataKey="signals"
                      stroke="oklch(0.73 0.14 236)"
                      strokeWidth={1.75}
                      fill={`url(#cyan-${cyanGradId})`}
                      animationDuration={1100}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </section>

        {/* Right Authentication Form Side */}
        <section className="auth-form-column">
          <div className="auth-form">
            {/* Form Brand Mark */}
            <div className="auth-stagger-1" style={{ marginBottom: '28px' }}>
              <Link to="/signin" className="auth-brand-row brand">
                <AuthBrandLogo />
                <span
                  style={{
                    fontSize: '15px',
                    fontWeight: 600,
                    letterSpacing: '-0.02em',
                    color: 'var(--auth-fg)',
                  }}
                >
                  Product Mind AI
                </span>
              </Link>
            </div>

            {children}
          </div>
        </section>
      </div>
    </div>
  )
}

export default AuthLayout
