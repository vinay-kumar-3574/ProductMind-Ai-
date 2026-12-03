import React, { useState, useEffect } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useWorkspace } from '../../context/WorkspaceContext'
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  MessageSquare,
  Layers,
  SlidersHorizontal,
  FileText,
  Map,
  Bot,
  Sparkles,
  Plus,
  Settings,
  Building2,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Check,
  X,
  Loader2,
  Users,
  FlaskConical,
  Swords,
  Route,
  BarChart3,
  History,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react'
import { BrandLogo } from '../common/BrandLogo'
import './sidebar.css'

const WORKSPACE_NAV_ITEMS = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard, end: true, moduleKey: 'dashboard' },
  { name: 'Product Analytics', path: '/analytics', icon: ChartNoAxesCombined, badge: 'Data', moduleKey: 'analytics' },
  { name: 'Feedback Explorer', path: '/feedback', icon: MessageSquare, moduleKey: 'feedback' },
  { name: 'Feature Aggregation', path: '/aggregation', icon: Layers, badge: 'New', moduleKey: 'aggregation' },
  { name: 'Prioritization', path: '/prioritization', icon: SlidersHorizontal, moduleKey: 'prioritization' },
  { name: 'PRD Studio', path: '/prd-generator', icon: FileText, moduleKey: 'prd' },
  { name: 'Roadmap', path: '/roadmap', icon: Map, moduleKey: 'roadmap' },
  { name: 'AI Copilot', path: '/copilot', icon: Bot, badge: 'Live', live: true, moduleKey: 'copilot' },
  { name: 'IAM Access', path: '/iam-access', icon: ShieldCheck, moduleKey: 'iam' },
]

const MORE_TOOLS_ITEMS = [
  {
    name: 'Customer Personas',
    path: '/personas',
    icon: Users,
    description: 'Buyer profiles, segments & pain clusters',
  },
  {
    name: 'Experiment Lab',
    path: '/experiments',
    icon: FlaskConical,
    description: 'Hypothesis tracking & A/B outcome metrics',
  },
  {
    name: 'Competitor Intel',
    path: '/competitors',
    icon: Swords,
    description: 'Competitive matrix & feature gap radar',
  },
  {
    name: 'Customer Journey',
    path: '/journey',
    icon: Route,
    description: 'End-to-end funnel friction & touchpoints',
  },
  {
    name: 'Reports & Analytics',
    path: '/reports',
    icon: BarChart3,
    description: 'Executive exports & board-ready briefs',
  },
  {
    name: 'Activity History',
    path: '/history',
    icon: History,
    description: 'Workspace audit trail & rollback controls',
  },
]

function formatPlanLabel(rawPlan) {
  if (!rawPlan || typeof rawPlan !== 'string') return 'Pro'
  const clean = rawPlan.trim()
  if (!clean) return 'Pro'
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

export function Sidebar({ collapsed = false, setCollapsed, onCloseMobile }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { currentUser, logout } = useAuth()
  const workspaceCtx = useWorkspace() || {}
  const {
    workspaces = [],
    currentWorkspace,
    selectWorkspace,
    createWorkspace,
    hasModuleAccess = () => true,
  } = workspaceCtx

  const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false)
  const [isModuleDirectoryOpen, setIsModuleDirectoryOpen] = useState(false)
  const [newWorkspaceName, setNewWorkspaceName] = useState('')
  const [createError, setCreateError] = useState(null)
  const [isSubmittingWorkspace, setIsSubmittingWorkspace] = useState(false)
  const [hoveredTooltip, setHoveredTooltip] = useState(null)

  const searchParams = new URLSearchParams(location.search)
  const activeTab = searchParams.get('tab')
  const isInsightsActive =
    location.pathname === '/insights' ||
    (location.pathname === '/feedback' && activeTab === 'insights')
  const isMoreToolActive = MORE_TOOLS_ITEMS.some((item) => location.pathname === item.path)

  useEffect(() => {
    if (!isWorkspaceModalOpen && !isModuleDirectoryOpen) return
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setIsWorkspaceModalOpen(false)
        setIsModuleDirectoryOpen(false)
      }
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [isWorkspaceModalOpen, isModuleDirectoryOpen])

  const handleNavClick = () => {
    setHoveredTooltip(null)
    if (onCloseMobile) onCloseMobile()
  }

  const showCollapsedTooltip = (e, label) => {
    if (!collapsed) return
    const rect = e.currentTarget.getBoundingClientRect()
    setHoveredTooltip({
      label,
      top: rect.top + rect.height / 2,
    })
  }

  const hideCollapsedTooltip = () => {
    setHoveredTooltip(null)
  }

  const handleSelectWorkspace = (workspaceId) => {
    if (selectWorkspace) {
      selectWorkspace(workspaceId)
    }
    setIsWorkspaceModalOpen(false)
    if (onCloseMobile) onCloseMobile()
  }

  const handleCreateWorkspace = async (e) => {
    e.preventDefault()
    if (!newWorkspaceName.trim() || !createWorkspace) return

    setIsSubmittingWorkspace(true)
    setCreateError(null)

    const res = await createWorkspace({ name: newWorkspaceName.trim() })
    setIsSubmittingWorkspace(false)
    if (res?.success) {
      setNewWorkspaceName('')
      setIsWorkspaceModalOpen(false)
    } else {
      setCreateError(res?.error || 'Failed to create workspace')
    }
  }

  const workspaceDisplayName =
    currentWorkspace?.name || currentUser?.workspaceName || 'Acme Corp'
  const workspacePlanLabel = formatPlanLabel(currentWorkspace?.plan)

  return (
    <>
      <aside
        className={`pm-sidebar ${collapsed ? 'is-collapsed' : ''}`}
        aria-label="Primary Sidebar Navigation"
      >
        {/* Brand Header Block */}
        <div className="pm-sidebar-head">
          <NavLink
            to="/"
            onClick={handleNavClick}
            className="brand pm-sidebar-brand"
            aria-label="Product Mind AI Dashboard"
          >
            <BrandLogo size={40} />
            <div className="pm-brand-copy">
              <span className="pm-brand-title">
                Product Mind
                <span className="pm-brand-ai-badge">AI</span>
              </span>
              <span className="pm-brand-subtitle">Product Intelligence</span>
            </div>
          </NavLink>

          <button
            type="button"
            onClick={() => setCollapsed && setCollapsed(!collapsed)}
            className="pm-collapse-btn"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
          </button>
        </div>

        {/* Workspace Switcher Selector */}
        <button
          type="button"
          onClick={() => setIsWorkspaceModalOpen(true)}
          className="pm-ws-switcher"
          aria-label="Switch workspace"
        >
          <Building2 size={17} className="pm-ws-icon" />
          <div className="pm-ws-copy">
            <span className="pm-ws-name">{workspaceDisplayName}</span>
            <span className="pm-ws-plan">
              {workspacePlanLabel} workspace
              <span className="pm-ws-arrow">↗</span>
            </span>
          </div>
          <ChevronsUpDown size={12} className="pm-ws-chevron" />
        </button>

        {/* Navigation Links & Groupings */}
        <nav className="pm-sidebar-nav" aria-label="Workspace sections">
          <div className="pm-nav-group">
            <div className="pm-nav-caption">WORKSPACE</div>
            {WORKSPACE_NAV_ITEMS.filter((item) => !item.moduleKey || hasModuleAccess(item.moduleKey)).map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={Boolean(item.end)}
                  onClick={handleNavClick}
                  onMouseEnter={(e) => showCollapsedTooltip(e, item.name)}
                  onMouseLeave={hideCollapsedTooltip}
                  title={collapsed ? item.name : undefined}
                  className={({ isActive }) => {
                    const feedbackRedirectingToInsights =
                      item.path === '/feedback' && isInsightsActive
                    const resolvedActive = isActive && !feedbackRedirectingToInsights
                    return `pm-nav-link ${resolvedActive ? 'active' : ''}`
                  }}
                >
                  <Icon size={16} className="pm-nav-icon" />
                  <span className="pm-nav-label">{item.name}</span>
                  {item.badge && (
                    <span className={`pm-nav-badge ${item.live ? 'live' : ''}`}>
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              )
            })}
          </div>

          <div className="pm-nav-group">
            <div className="pm-nav-caption">INTELLIGENCE</div>
            <NavLink
              to="/insights"
              onClick={handleNavClick}
              onMouseEnter={(e) => showCollapsedTooltip(e, 'AI Insights')}
              onMouseLeave={hideCollapsedTooltip}
              title={collapsed ? 'AI Insights' : undefined}
              className={() => `pm-nav-link ${isInsightsActive ? 'active' : ''}`}
            >
              <Sparkles size={16} className="pm-nav-icon" />
              <span className="pm-nav-label">AI Insights</span>
            </NavLink>

            <button
              type="button"
              onClick={() => setIsModuleDirectoryOpen(true)}
              onMouseEnter={(e) => showCollapsedTooltip(e, 'More tools')}
              onMouseLeave={hideCollapsedTooltip}
              title={collapsed ? 'More tools' : undefined}
              className={`pm-nav-link ${isMoreToolActive ? 'active' : ''}`}
              aria-label="More tools"
            >
              <Plus size={16} className="pm-nav-icon" />
              <span className="pm-nav-label">More tools</span>
            </button>
          </div>
        </nav>

        {/* Bottom Section */}
        <div className="pm-sidebar-bottom">
          <div className="pm-status-bar" aria-label="System operational status">
            <span className="pm-status-dot" aria-hidden="true" />
            <span>All systems operational</span>
          </div>

          <NavLink
            to="/settings"
            onClick={handleNavClick}
            onMouseEnter={(e) => showCollapsedTooltip(e, 'Settings')}
            onMouseLeave={hideCollapsedTooltip}
            title={collapsed ? 'Settings' : undefined}
            className={({ isActive }) => `pm-nav-link ${isActive ? 'active' : ''}`}
          >
            <Settings size={16} className="pm-nav-icon" />
            <span className="pm-nav-label">Settings</span>
          </NavLink>

          <div className="pm-profile">
            <div
              className="pm-profile-avatar"
              title={collapsed ? `${currentUser?.name || 'Alex Rivera'} (${currentUser?.role || 'Product Manager'})` : undefined}
            >
              {currentUser?.avatar || 'AR'}
            </div>
            <div className="pm-profile-info">
              <span className="pm-profile-name">
                {currentUser?.name || 'Alex Rivera'}
              </span>
              <span className="pm-profile-role">
                {currentUser?.role || 'Product Manager'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => logout && logout()}
              className="pm-profile-signout"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={13} />
            </button>
          </div>
        </div>
      </aside>

      {/* Collapsed Sidebar Floating Tooltip */}
      {collapsed && hoveredTooltip && (
        <div
          className="pm-collapsed-tooltip"
          style={{ top: `${hoveredTooltip.top}px` }}
          role="tooltip"
        >
          {hoveredTooltip.label}
        </div>
      )}

      {/* Workspace Switching Modal */}
      {isWorkspaceModalOpen && (
        <div
          className="pm-sb-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setIsWorkspaceModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ws-modal-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0D111A] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-brand-500/15 text-brand-500 flex items-center justify-center">
                  <Building2 size={16} />
                </div>
                <div>
                  <h3
                    id="ws-modal-title"
                    className="text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    Switch Workspace
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Select an active organization or create a new workspace
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWorkspaceModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                aria-label="Close workspace modal"
              >
                <X size={15} />
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
              {workspaces.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-white/[0.08]">
                  Active workspace: <span className="font-medium">{workspaceDisplayName}</span>
                </div>
              ) : (
                workspaces.map((ws) => {
                  const isCurrent =
                    currentWorkspace?.id === ws.id || currentWorkspace?.slug === ws.slug
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => handleSelectWorkspace(ws.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-brand-500/10 border-brand-500/35 text-slate-900 dark:text-white'
                          : 'border-slate-200/80 dark:border-white/[0.07] hover:bg-slate-100/80 dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{ws.name}</div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {formatPlanLabel(ws.plan)} workspace
                        </div>
                      </div>
                      {isCurrent && (
                        <Check size={15} className="text-brand-500 shrink-0" />
                      )}
                    </button>
                  )
                })
              )}
            </div>

            {createWorkspace && (
              <form
                onSubmit={handleCreateWorkspace}
                className="pt-3 border-t border-slate-100 dark:border-white/[0.08] space-y-2.5"
              >
                <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Create New Workspace
                </label>
                {createError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs">
                    {createError}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newWorkspaceName}
                    onChange={(e) => setNewWorkspaceName(e.target.value)}
                    placeholder="e.g. Acme Product Ops"
                    className="flex-1 px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.09] focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900 dark:text-white placeholder-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={isSubmittingWorkspace || !newWorkspaceName.trim()}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-brand-600 hover:bg-brand-500 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {isSubmittingWorkspace ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Plus size={13} />
                    )}
                    <span>Create</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Module Directory Modal ("More tools") */}
      {isModuleDirectoryOpen && (
        <div
          className="pm-sb-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setIsModuleDirectoryOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="module-directory-title"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0D111A] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/[0.08]">
              <div>
                <h3
                  id="module-directory-title"
                  className="text-sm font-semibold text-slate-900 dark:text-white"
                >
                  Intelligence Module Directory
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Launch specialized ProductMind AI workspace tools
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModuleDirectoryOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                aria-label="Close module directory"
              >
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MORE_TOOLS_ITEMS.map((tool) => {
                const ToolIcon = tool.icon
                const active = location.pathname === tool.path
                return (
                  <button
                    key={tool.path}
                    type="button"
                    onClick={() => {
                      navigate(tool.path)
                      setIsModuleDirectoryOpen(false)
                      if (onCloseMobile) onCloseMobile()
                    }}
                    className={`group flex items-start gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-brand-500/10 border-brand-500/40 text-slate-900 dark:text-white'
                        : 'border-slate-200/80 dark:border-white/[0.07] hover:bg-slate-100/80 dark:hover:bg-white/[0.04] hover:border-brand-500/30 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-500 flex items-center justify-center shrink-0 mt-0.5">
                      <ToolIcon size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold truncate">{tool.name}</span>
                        <ArrowUpRight
                          size={12}
                          className="text-slate-400 group-hover:text-brand-500 shrink-0 transition-colors"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {tool.description}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
