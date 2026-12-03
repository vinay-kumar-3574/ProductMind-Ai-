import React, { useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import {
  Search,
  Sun,
  Moon,
  Bell,
  HelpCircle,
  CheckCheck,
  Trash2,
  ChevronRight,
  RefreshCw,
  Menu,
} from 'lucide-react'
import { BrandLogo } from '../common/BrandLogo'

export function TopNavbar({ onOpenSearch, onOpenMobileMenu }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()
  const {
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearAllNotifications,
    refreshNotifications,
    isLoadingNotifications,
    setTourSeen,
  } = useApp()
  const { currentUser, logout } = useAuth()

  const [showNotifications, setShowNotifications] = useState(false)
  const [showProfileMenu, setShowProfileMenu] = useState(false)

  const unreadCount = notifications.filter(n => !n.read).length

  // Generate dynamic page title and breadcrumbs
  const getBreadcrumb = () => {
    const path = location.pathname
    const search = new URLSearchParams(location.search)
    const tab = search.get('tab')

    if (path === '/') return { title: 'Dashboard', parent: 'Workspace' }
    if (path === '/analytics') return { title: 'Product Analytics & Ingestion', parent: 'Analytics' }
    if (path === '/feedback') {
      if (tab === 'insights') return { title: 'AI Insights & Clustering', parent: 'Intelligence' }
      return { title: 'Feedback Explorer', parent: 'Intelligence' }
    }
    if (path === '/aggregation') return { title: 'Feature Request Aggregation', parent: 'Product Decisions' }
    if (path === '/prioritization') return { title: 'Feature Prioritization', parent: 'Product Decisions' }
    if (path === '/prd-generator') return { title: 'PRD Studio', parent: 'Specifications' }
    if (path === '/roadmap') {
      if (tab === 'readiness') return { title: 'Release Readiness Center', parent: 'Governance' }
      return { title: 'Product Roadmap', parent: 'Execution' }
    }
    if (path === '/copilot') return { title: 'AI Copilot Assistant', parent: 'Intelligence' }
    if (path === '/personas') return { title: 'Customer Personas', parent: 'Intelligence' }
    if (path === '/experiments') return { title: 'Product Experiment Lab', parent: 'Execution' }
    if (path === '/competitors') return { title: 'Competitor Intelligence', parent: 'Market Research' }
    if (path === '/journey') return { title: 'Customer Journey Mapping', parent: 'Customer Experience' }
    if (path === '/reports') return { title: 'Reports & Analytics', parent: 'Executive' }
    if (path === '/iam-access') return { title: 'IAM Access', parent: 'Governance' }
    if (path === '/history') return { title: 'Activity History & Undo', parent: 'Audit' }
    if (path === '/settings') return { title: 'Settings', parent: 'Preferences' }
    return { title: 'Overview', parent: 'Workspace' }
  }

  const { title, parent } = getBreadcrumb()

  const handleToggleNotifications = () => {
    const next = !showNotifications
    setShowNotifications(next)
    setShowProfileMenu(false)
    if (next && refreshNotifications) {
      refreshNotifications()
    }
  }

  return (
    <header className="h-14 sm:h-16 shrink-0 bg-white/90 dark:bg-[#0d111b]/85 backdrop-blur-[14px] border-b border-slate-200/80 dark:border-white/[0.07] px-3 sm:px-6 flex items-center justify-between gap-2 z-20 select-none">
      {/* Left: Mobile Drawer Button + Brand Mark + Breadcrumbs & Page Title */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="pm-mobile-menu-btn p-2 -ml-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer transition-colors shrink-0"
            title="Open navigation menu"
            aria-label="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        <Link
          to="/"
          className="brand flex items-center gap-2 shrink-0 group"
          title="Product Mind AI"
          aria-label="ProductMind AI Home"
        >
          <BrandLogo size={30} />
        </Link>
        <span className="h-4 w-px bg-slate-200 dark:bg-white/[0.08] shrink-0 hidden sm:inline-block" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-400 dark:text-slate-500 hidden sm:inline shrink-0">
          {parent}
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 hidden sm:inline shrink-0" />
        <h1 className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 tracking-tight truncate">
          {title}
        </h1>
      </div>

      {/* Right controls (Recruiter Demo, Present, and Command Palette removed) */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Global Workspace Search Button */}
        <button
          onClick={onOpenSearch}
          className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-100/80 hover:bg-slate-200/80 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 text-xs transition-all cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Search everything...</span>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.08] text-[10px] text-slate-500 dark:text-slate-400 font-mono">
            /
          </kbd>
        </button>

        {/* Guided Tour Trigger */}
        <button
          onClick={() => setTourSeen(false)}
          className="hidden sm:inline-flex p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
          title="Replay Guided Tour"
          aria-label="Replay Guided Tour"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
          aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* Notification Center */}
        <div className="relative">
          <button
            onClick={handleToggleNotifications}
            className="relative p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-500 animate-pulse" />
            )}
          </button>

          {/* Notifications Dropdown */}
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-[384px] sm:w-96 rounded-2xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/[0.08] shadow-2xl p-4 z-50 animate-fadeIn">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/20 tabular-nums">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {refreshNotifications && (
                    <button
                      onClick={() => refreshNotifications()}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      title="Refresh notifications"
                      aria-label="Refresh notifications"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingNotifications ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                  <button
                    onClick={markAllNotificationsAsRead}
                    className="text-[11px] font-medium text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 flex items-center gap-1 cursor-pointer"
                    title="Mark all as read"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Read all</span>
                  </button>
                  <button
                    onClick={clearAllNotifications}
                    className="text-[11px] font-medium text-slate-500 hover:text-rose-500 flex items-center gap-1 cursor-pointer"
                    title="Clear all"
                    aria-label="Clear all notifications"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="py-2 max-h-72 overflow-y-auto space-y-2">
                {notifications.length === 0 ? (
                  <p className="text-xs text-center text-slate-400 py-6">No notifications</p>
                ) : (
                  notifications.map(item => (
                    <div
                      key={item.id}
                      onClick={() => {
                        markNotificationAsRead(item.id)
                        if (item.link) {
                          navigate(item.link)
                          setShowNotifications(false)
                        }
                      }}
                      className={`p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                        item.read
                          ? 'bg-slate-50/50 dark:bg-white/[0.02] opacity-70 hover:opacity-100'
                          : 'bg-brand-50/50 dark:bg-brand-950/30 border border-brand-100 dark:border-brand-500/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0 font-mono">{item.timestamp}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {item.message}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar Menu */}
        <div className="relative">
          <button
            onClick={() => {
              setShowProfileMenu(!showProfileMenu)
              setShowNotifications(false)
            }}
            className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-all cursor-pointer"
            aria-label="User profile menu"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-brand-600 to-electric-600 flex items-center justify-center text-white text-xs font-bold shadow-sm">
              {currentUser?.avatar || 'AR'}
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/[0.08] shadow-2xl p-2 z-50 animate-fadeIn">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-white/[0.07] mb-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{currentUser?.name}</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{currentUser?.email}</p>
              </div>
              <Link
                to="/settings"
                onClick={() => setShowProfileMenu(false)}
                className="flex items-center justify-between px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-lg"
              >
                <span>Workspace Settings</span>
              </Link>
              <button
                onClick={() => {
                  setShowProfileMenu(false)
                  logout()
                }}
                className="w-full text-left px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
