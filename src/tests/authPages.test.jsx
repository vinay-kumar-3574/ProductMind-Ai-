import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SignInPage } from '../pages/auth/SignInPage'
import { SignUpPage } from '../pages/auth/SignUpPage'
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage'
import { useAuth } from '../context/AuthContext'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../services/api/apiClient', () => ({
  isBackendConfigured: vi.fn(() => false),
}))

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="recharts-container">{children}</div>,
  AreaChart: ({ data, children }) => <svg data-testid="area-chart" data-points={data?.length ?? 0}>{children}</svg>,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

describe('Authentication Pages — Split-Screen OKLCH Redesign', () => {
  const mockLogin = vi.fn()
  const mockRegister = vi.fn()
  const mockForgotPassword = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({
      isAuthenticated: false,
      login: mockLogin,
      register: mockRegister,
      forgotPassword: mockForgotPassword,
    })
  })

  it('renders split-screen SignInPage without Project Manager Demo Access card', () => {
    render(
      <MemoryRouter initialEntries={['/signin']}>
        <SignInPage />
      </MemoryRouter>
    )

    // Left editorial hero & preview panel
    expect(screen.getByText('PRODUCT INTELLIGENCE WORKSPACE')).toBeInTheDocument()
    expect(screen.getByText('Better signals.')).toBeInTheDocument()
    expect(screen.getByText('Sharper decisions.')).toBeInTheDocument()
    expect(screen.getByText('Stronger products.')).toBeInTheDocument()
    expect(screen.getByText('Your product, at a glance.')).toBeInTheDocument()
    expect(screen.getByText('Healthy · 87/100')).toBeInTheDocument()

    // Right form
    expect(screen.getByText('Welcome back.')).toBeInTheDocument()
    expect(screen.getByText('Product Manager (PM) Workspace Portal')).toBeInTheDocument()
    expect(screen.getByLabelText('Product Manager Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in to pm workspace/i })).toBeInTheDocument()

    // Neatly separated Create Account CTA
    const createAccountLink = screen.getByRole('link', { name: /create a new account/i })
    expect(createAccountLink).toBeInTheDocument()
    expect(createAccountLink).toHaveAttribute('href', '/signup')

    // Removed PM Demo Access block
    expect(screen.queryByText(/product manager demo access/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/launch pm workspace demo/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/1-click pm/i)).not.toBeInTheDocument()
  })

  it('toggles password visibility and submits SignIn form', async () => {
    mockLogin.mockResolvedValue({ success: true })

    render(
      <MemoryRouter initialEntries={['/signin']}>
        <SignInPage />
      </MemoryRouter>
    )

    const passwordInput = screen.getByLabelText('Password')
    expect(passwordInput).toHaveAttribute('type', 'password')

    fireEvent.click(screen.getByRole('button', { name: /show password/i }))
    expect(passwordInput).toHaveAttribute('type', 'text')

    fireEvent.click(screen.getByRole('button', { name: /hide password/i }))
    expect(passwordInput).toHaveAttribute('type', 'password')

    fireEvent.change(screen.getByLabelText('Product Manager Email'), {
      target: { value: 'pm@acme.io' },
    })
    fireEvent.change(passwordInput, {
      target: { value: 'secret123' },
    })

    fireEvent.click(screen.getByRole('button', { name: /sign in to pm workspace/i }))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('pm@acme.io', 'secret123', true)
    })
  })

  it('displays error banner when SignIn fails', async () => {
    mockLogin.mockResolvedValue({ success: false, error: 'Invalid PM credentials' })

    render(
      <MemoryRouter initialEntries={['/signin']}>
        <SignInPage />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: /sign in to pm workspace/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid PM credentials')
    })
  })

  it('renders SignUpPage in split-screen layout and validates password mismatch', async () => {
    render(
      <MemoryRouter initialEntries={['/signup']}>
        <SignUpPage />
      </MemoryRouter>
    )

    expect(screen.getByText('Create an Account')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Jane Doe' } })
    fireEvent.change(screen.getByLabelText('Work Email'), { target: { value: 'jane@acme.io' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'mismatch123' } })

    fireEvent.click(screen.getByRole('button', { name: /create pm account/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.')
      expect(mockRegister).not.toHaveBeenCalled()
    })
  })

  it('renders ForgotPasswordPage and logs recovery request', async () => {
    mockForgotPassword.mockResolvedValue({ success: true })

    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordPage />
      </MemoryRouter>
    )

    expect(screen.getByText('Reset Password')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Account Email'), {
      target: { value: 'lead@acme.io' },
    })

    fireEvent.click(screen.getByRole('button', { name: /submit recovery request/i }))

    await waitFor(() => {
      expect(mockForgotPassword).toHaveBeenCalledWith('lead@acme.io')
      expect(screen.getByText('Request Logged')).toBeInTheDocument()
      expect(screen.getByText('lead@acme.io')).toBeInTheDocument()
    })
  })
})
