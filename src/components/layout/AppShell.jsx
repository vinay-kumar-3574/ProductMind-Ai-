import React, { useState, useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopNavbar } from './TopNavbar'
import { ToastContainer } from '../common/ToastContainer'
import { CinematicTitleIntro } from '../intro/CinematicTitleIntro'
import { GuidedTour } from '../tour/GuidedTour'
import { RecruiterDemoBar } from '../demo/RecruiterDemoBar'
import { PresentationMode } from '../presentation/PresentationMode'
import { GlobalSearchModal } from '../search/GlobalSearchModal'
import { CommandPaletteModal } from '../search/CommandPaletteModal'
import { useApp } from '../../context/AppContext'

export function AppShell() {
  const { introSeen, setIntroSeen } = useApp()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)

  // Global keyboard shortcuts (Ctrl+K, /, ?, Esc)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't trigger if user is actively typing in input, textarea, or contentEditable
      const tag = e.target.tagName.toLowerCase()
      const isInput = tag === 'input' || tag === 'textarea' || e.target.isContentEditable

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen(prev => !prev)
      } else if (e.key === '/' && !isInput) {
        e.preventDefault()
        setSearchOpen(true)
      } else if (e.key === 'Escape') {
        setSearchOpen(false)
        setCommandPaletteOpen(false)
        setMobileMenuOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <div
      className={`pm-app-shell bg-slate-50 text-slate-900 dark:bg-[#0b0e17] dark:text-slate-100 ${
        sidebarCollapsed ? 'collapsed' : ''
      } ${mobileMenuOpen ? 'mobile-open' : ''}`}
    >
      {/* Cinematic Intro Animation on first visit or when replayed */}
      {!introSeen && (
        <CinematicTitleIntro onComplete={() => setIntroSeen(true)} />
      )}

      {/* Persistent Fixed Glassmorphism Sidebar */}
      <Sidebar
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="pm-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main Content Area */}
      <div className="pm-main-shell">
        <TopNavbar
          onOpenSearch={() => setSearchOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(prev => !prev)}
        />

        {/* Recruiter Demonstration Interactive Bar */}
        <RecruiterDemoBar />

        {/* Page Viewport */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* Modals & Overlays */}
      <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
      <CommandPaletteModal isOpen={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} />
      <PresentationMode />
      <GuidedTour />
      <ToastContainer />
    </div>
  )
}
