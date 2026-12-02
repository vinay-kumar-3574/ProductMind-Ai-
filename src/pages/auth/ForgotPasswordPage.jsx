import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ArrowLeft, ArrowRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { AuthLayout, handleSpotlightMove } from './AuthLayout'

export function ForgotPasswordPage() {
  const { forgotPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    await forgotPassword(email)
    setLoading(false)
    setSubmitted(true)
  }

  return (
    <AuthLayout>
      <div className="auth-stagger-2" style={{ marginBottom: '26px' }}>
        <h2
          style={{
            fontSize: '28px',
            fontWeight: 700,
            lineHeight: 1.15,
            letterSpacing: '-0.03em',
            color: 'var(--auth-fg)',
            margin: 0,
          }}
        >
          Reset Password
        </h2>
        <p
          style={{
            fontSize: '13px',
            color: 'var(--auth-muted)',
            marginTop: '6px',
          }}
        >
          Password recovery is administered by your workspace administrator
        </p>
      </div>

      {submitted ? (
        <div className="auth-stagger-3" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            className="auth-panel"
            onMouseMove={handleSpotlightMove}
            style={{
              padding: '18px',
              borderColor: 'color-mix(in oklch, var(--auth-health) 32%, transparent)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '14px',
                fontWeight: 700,
                color: 'var(--auth-health)',
                marginBottom: '8px',
              }}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>Request Logged</span>
            </div>
            <p
              style={{
                fontSize: '12px',
                lineHeight: 1.6,
                color: 'var(--auth-muted)',
                margin: 0,
              }}
            >
              If an account exists for{' '}
              <span style={{ fontWeight: 600, color: 'var(--auth-fg)' }}>{email}</span>, your
              workspace administrator has been notified. For security, enterprise credentials must
              be reset directly by a workspace owner or system administrator.
            </p>
          </div>

          <Link to="/signin" className="auth-primary-btn" style={{ textDecoration: 'none' }}>
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      ) : (
        <div className="auth-stagger-3">
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label htmlFor="forgot-email" className="auth-label">
                Account Email
              </label>
              <div className="auth-input-wrap">
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="auth-input"
                />
              </div>
            </div>

            <button type="submit" disabled={loading} className="auth-primary-btn">
              {loading ? (
                <span>Processing Request...</span>
              ) : (
                <>
                  <span>Submit Recovery Request</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="auth-secondary-section">
            <Link
              to="/signin"
              className="auth-secondary-btn"
              onMouseMove={handleSpotlightMove}
            >
              <ArrowLeft className="w-4 h-4" style={{ color: 'var(--auth-primary)' }} />
              <span>Return to Sign In</span>
            </Link>
          </div>
        </div>
      )}
    </AuthLayout>
  )
}

export default ForgotPasswordPage
