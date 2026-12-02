import React, { useState } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import { Eye, EyeOff, ArrowRight, ShieldAlert, LogIn } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { AuthLayout, handleSpotlightMove } from './AuthLayout'

export function SignUpPage() {
  const navigate = useNavigate()
  const { register, isAuthenticated } = useAuth()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('Please enter your full name.')
      return
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    const res = await register({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
    })
    setLoading(false)

    if (res.success) {
      navigate('/', { replace: true })
    } else {
      setError(res.error || 'Registration failed. Please try again.')
    }
  }

  return (
    <AuthLayout>
      <div className="auth-stagger-2" style={{ marginBottom: '24px' }}>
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
          Create an Account
        </h2>
        <p
          style={{
            fontSize: '13px',
            color: 'var(--auth-muted)',
            marginTop: '6px',
          }}
        >
          Start building with ProductMind AI Copilot
        </p>
      </div>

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

      <form onSubmit={handleSubmit} className="auth-stagger-3" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div>
          <label htmlFor="signup-name" className="auth-label">
            Full Name
          </label>
          <div className="auth-input-wrap">
            <input
              id="signup-name"
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              className="auth-input"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className="auth-label">
            Work Email
          </label>
          <div className="auth-input-wrap">
            <input
              id="signup-email"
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
          <label htmlFor="signup-password" className="auth-label">
            Password
          </label>
          <div className="auth-input-wrap">
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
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

        <div>
          <label htmlFor="signup-confirm" className="auth-label">
            Confirm Password
          </label>
          <div className="auth-input-wrap">
            <input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="auth-input"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="auth-primary-btn"
          style={{ marginTop: '6px' }}
        >
          {loading ? (
            <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              <span>Create PM Account</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      <div className="auth-secondary-section auth-stagger-4">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
            color: 'var(--auth-muted)',
          }}
        >
          <span>Already have an account?</span>
        </div>

        <Link
          to="/signin"
          className="auth-secondary-btn"
          onMouseMove={handleSpotlightMove}
        >
          <LogIn className="w-4 h-4" style={{ color: 'var(--auth-primary)' }} />
          <span>Sign In</span>
        </Link>
      </div>
    </AuthLayout>
  )
}

export default SignUpPage
