import React, { useState } from 'react'
import { Link, useNavigate, useLocation, Navigate } from 'react-router-dom'
import { Eye, EyeOff, ArrowRight, ShieldAlert, Lock, UserPlus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { isBackendConfigured } from '../../services/api/apiClient'
import { AuthLayout, handleSpotlightMove } from './AuthLayout'

export function SignInPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, isAuthenticated } = useAuth()

  const [email, setEmail] = useState('alex.rivera@productmind.ai')
  const [password, setPassword] = useState('demo123')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const from = location.state?.from?.pathname || '/'

  // Redirect if already authenticated
  if (isAuthenticated) {
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const res = await login(email, password, rememberMe)
    setLoading(false)

    if (res.success) {
      navigate(from, { replace: true })
    } else {
      setError(res.error || 'Failed to sign in as Product Manager.')
    }
  }

  const backendConfigured = isBackendConfigured()

  return (
    <AuthLayout>
      {/* Heading & Subtitle */}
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
          Welcome back.
        </h2>
        <p
          style={{
            fontSize: '13px',
            color: 'var(--auth-muted)',
            marginTop: '6px',
          }}
        >
          Product Manager (PM) Workspace Portal
        </p>
      </div>

      {/* Error Notification */}
      {error && (
        <div
          role="alert"
          style={{
            marginBottom: '18px',
            padding: '11px 13px',
            borderRadius: '10px',
            background: 'color-mix(in oklch, var(--auth-danger) 12%, transparent)',
            border: '1px solid color-mix(in oklch, var(--auth-danger) 35%, transparent)',
            color: 'oklch(0.86 0.1 20)',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Sign-In Form */}
      <form onSubmit={handleSubmit} className="auth-stagger-3" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label htmlFor="signin-email" className="auth-label">
            Product Manager Email
          </label>
          <div className="auth-input-wrap">
            <input
              id="signin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex.rivera@productmind.ai"
              className="auth-input"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signin-password" className="auth-label">
            Password
          </label>
          <div className="auth-input-wrap">
            <input
              id="signin-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="auth-input auth-input-with-toggle"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="auth-eye-btn"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '12px',
            paddingTop: '2px',
            paddingBottom: '4px',
          }}
        >
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              color: 'var(--auth-muted)',
            }}
          >
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="auth-checkbox"
            />
            <span>Remember PM session</span>
          </label>

          <Link to="/forgot-password" className="auth-link" style={{ fontSize: '12px' }}>
            Forgot password?
          </Link>
        </div>

        <button type="submit" disabled={loading} className="auth-primary-btn">
          {loading ? (
            <span>Authenticating PM Account...</span>
          ) : (
            <>
              <span>Sign In to PM Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      {/* Neatly Separated Create Account Section */}
      <div className="auth-secondary-section auth-stagger-4">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontSize: '12px',
            color: 'var(--auth-muted)',
          }}
        >
          <span>New here?</span>
        </div>

        <Link
          to="/signup"
          className="auth-secondary-btn"
          onMouseMove={handleSpotlightMove}
        >
          <UserPlus className="w-4 h-4" style={{ color: 'var(--auth-primary)' }} />
          <span>Create a New Account</span>
        </Link>

        {/* Connection Status Notice */}
        <div
          style={{
            marginTop: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontSize: '11px',
            color: 'var(--auth-muted)',
            textAlign: 'center',
            opacity: 0.85,
          }}
        >
          <Lock className="w-3 h-3 shrink-0" />
          <span>
            {backendConfigured
              ? 'Connected to Backend Authentication Server'
              : 'Frontend demo validation · No live authentication connected'}
          </span>
        </div>
      </div>
    </AuthLayout>
  )
}

export default SignInPage
