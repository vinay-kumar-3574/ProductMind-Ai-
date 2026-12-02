import React, { useState, useMemo, useEffect, useRef, useId } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useWorkspace } from '../context/WorkspaceContext'
import {
  MessageSquareText,
  FileText,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Smile,
  ArrowUpRight,
  Sliders,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Printer,
  Download,
  Brain,
  CheckCircle,
  Clock,
  ArrowRight,
  Loader2,
  ChevronRight,
  Layers,
  Activity,
} from 'lucide-react'
import { isBackendConfigured } from '../services/api/apiClient'
import { exportFeedbackToCSV, exportFeaturesToCSV } from '../services/csvService'
import { orchestratorService } from '../services/api/orchestratorService'
import { reportingService } from '../services/api/reportingService'
import { aggregationService } from '../services/api/aggregationService'
import { feedbackService } from '../services/api/feedbackService'
import { prdService } from '../services/api/prdService'
import { roadmapService } from '../services/api/roadmapService'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { Badge, Button, Modal } from '../components/common'
import './dashboard.css'

function handlePanelSpotlight(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  const x = ((e.clientX - rect.left) / rect.width) * 100
  const y = ((e.clientY - rect.top) / rect.height) * 100
  e.currentTarget.style.setProperty('--px', `${x.toFixed(2)}%`)
  e.currentTarget.style.setProperty('--py', `${y.toFixed(2)}%`)
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null
  return (
    <div className="rounded-xl bg-white/95 dark:bg-[#0D111A]/95 backdrop-blur-md border border-slate-200 dark:border-white/[0.1] px-3 py-2 shadow-xl">
      <div className="text-[10px] font-mono text-slate-400 mb-1">{label}</div>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 dash-tabular">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span>{entry.name}:</span>
          <span>{entry.value}</span>
        </div>
      ))}
    </div>
  )
}

export function DashboardPage() {
  const navigate = useNavigate()
  const { currentUser } = useAuth()
  const {
    feedback,
    features,
    prds,
    roadmap,
    releases,
    toggleChecklistItem,
    dashboardLayout,
    setDashboardLayout,
    addToast,
  } = useApp()

  const { currentWorkspace } = useWorkspace()
  const [searchParams] = useSearchParams()
  const rootRef = useRef(null)
  const chartGradId = useId().replace(/:/g, '')

  const [timeRange, setTimeRange] = useState('30d')
  const [showCustomizeModal, setShowCustomizeModal] = useState(false)
  const [showReportModal, setShowReportModal] = useState(() => searchParams.get('report') === 'true')
  const [showOrchestratorModal, setShowOrchestratorModal] = useState(false)
  const [isExecutingPipeline, setIsExecutingPipeline] = useState(false)
  const [pipelineRun, setPipelineRun] = useState(null)
  const [pipelineError, setPipelineError] = useState(null)
  const [executiveSummary, setExecutiveSummary] = useState(null)
  const [isLoadingSummary, setIsLoadingSummary] = useState(false)

  // Direct Atlas backend-grounded states for active workspace
  const [backendFeatures, setBackendFeatures] = useState(null)
  const [backendFeedback, setBackendFeedback] = useState(null)
  const [backendPrds, setBackendPrds] = useState(null)
  const [backendRoadmap, setBackendRoadmap] = useState(null)
  const [isExportingReport, setIsExportingReport] = useState(false)

  const handleViewportMouseMove = (e) => {
    if (!rootRef.current) return
    rootRef.current.style.setProperty('--mx', `${e.clientX}px`)
    rootRef.current.style.setProperty('--my', `${e.clientY}px`)
  }

  // Calculate calendar-quarter dates
  const calendarQuarter = useMemo(() => {
    const now = new Date()
    const q = Math.floor(now.getMonth() / 3)
    const qStart = new Date(now.getFullYear(), q * 3, 1)
    const qEnd = new Date(now.getFullYear(), (q + 1) * 3, 0)
    return {
      quarterNum: q + 1,
      startDate: qStart.toISOString().split('T')[0],
      endDate: qEnd.toISOString().split('T')[0],
    }
  }, [])

  // Workspace-isolated live data synchronization
  const isLiveWorkspace = Boolean(
    isBackendConfigured() &&
    currentWorkspace?.id &&
    /^[0-9a-fA-F]{24}$/.test(currentWorkspace.id)
  )

  useEffect(() => {
    if (!isLiveWorkspace) {
      setBackendFeatures(null)
      setBackendFeedback(null)
      setBackendPrds(null)
      setBackendRoadmap(null)
      setExecutiveSummary(null)
      setIsLoadingSummary(false)
      return
    }

    let isCancelled = false
    setIsLoadingSummary(true)

    setBackendFeatures(null)
    setBackendFeedback(null)
    setBackendPrds(null)
    setBackendRoadmap(null)
    setExecutiveSummary(null)

    const wsId = currentWorkspace.id
    let startDate = null
    let endDate = null
    if (timeRange === 'quarter') {
      startDate = calendarQuarter.startDate
      endDate = calendarQuarter.endDate
    }

    Promise.allSettled([
      aggregationService.getFeatureGroups(wsId),
      feedbackService.getFeedbackList({ workspaceId: wsId, limit: 100 }),
      prdService.listProductPlans(wsId),
      roadmapService.listRoadmapItems(wsId),
      reportingService.getExecutiveSummary({ workspaceId: wsId, timeRange, startDate, endDate }),
    ]).then(([featRes, feedRes, prdRes, rmRes, sumRes]) => {
      if (isCancelled) return

      if (featRes.status === 'fulfilled' && Array.isArray(featRes.value)) {
        setBackendFeatures(featRes.value)
      }

      if (feedRes.status === 'fulfilled' && feedRes.value) {
        const items = feedRes.value.items || feedRes.value.feedback_items || (Array.isArray(feedRes.value) ? feedRes.value : null)
        if (Array.isArray(items)) {
          setBackendFeedback(items)
        }
      }

      if (prdRes.status === 'fulfilled' && Array.isArray(prdRes.value)) {
        setBackendPrds(prdRes.value)
      }

      if (rmRes.status === 'fulfilled' && Array.isArray(rmRes.value)) {
        setBackendRoadmap(rmRes.value)
      }

      if (sumRes.status === 'fulfilled' && sumRes.value) {
        setExecutiveSummary(sumRes.value)
      }
    }).catch(err => {
      if (!isCancelled) {
        console.warn('Dashboard parallel fetch error:', err)
      }
    }).finally(() => {
      if (!isCancelled) {
        setIsLoadingSummary(false)
      }
    })

    return () => {
      isCancelled = true
    }
  }, [isLiveWorkspace, currentWorkspace?.id, timeRange, calendarQuarter])

  const handleRunOrchestrator = async (mode = 'complete') => {
    if (!currentWorkspace?.id) return
    setIsExecutingPipeline(true)
    setPipelineError(null)

    try {
      const res = await orchestratorService.runPipeline({
        workspaceId: currentWorkspace.id,
        mode,
      })
      setPipelineRun(res)
    } catch (err) {
      setPipelineError(err?.message || 'Pipeline execution encountered an error')
    } finally {
      setIsExecutingPipeline(false)
    }
  }

  const handleExportExecutiveCSV = async () => {
    if (!currentWorkspace?.id) return
    setIsExportingReport(true)
    try {
      await reportingService.exportReport({
        workspaceId: currentWorkspace.id,
        format: 'csv',
        timeRange,
      })
      addToast('Executive Product Intelligence CSV exported successfully', 'success')
    } catch (err) {
      addToast(err?.message || 'Failed to export CSV report', 'error')
    } finally {
      setIsExportingReport(false)
    }
  }

  const handleExportExecutiveJSON = async () => {
    if (!currentWorkspace?.id) return
    setIsExportingReport(true)
    try {
      await reportingService.exportReport({
        workspaceId: currentWorkspace.id,
        format: 'json',
        timeRange,
      })
      addToast('Executive Product Intelligence JSON exported successfully', 'success')
    } catch (err) {
      addToast(err?.message || 'Failed to export JSON report', 'error')
    } finally {
      setIsExportingReport(false)
    }
  }

  const handleExportFeedbackCSV = () => {
    const csv = exportFeedbackToCSV(filteredFeedback)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `feedback_dashboard_report_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleExportFeaturesCSV = () => {
    const csv = exportFeaturesToCSV(effectiveFeatures)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `feature_prioritization_report_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }

  const firstName = (currentUser?.name || 'Alex').split(' ')[0]

  const currentDateFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  // Grounded data selectors
  const effectiveFeatures = useMemo(() => {
    return backendFeatures !== null ? backendFeatures : features
  }, [backendFeatures, features])

  const effectiveFeedback = useMemo(() => {
    return backendFeedback !== null ? backendFeedback : feedback
  }, [backendFeedback, feedback])

  const effectivePrds = useMemo(() => {
    return backendPrds !== null ? backendPrds : prds
  }, [backendPrds, prds])

  const getItemIsoDate = (f) => {
    const raw = f?.date || f?.feedback_date || f?.feedbackDate || f?.created_at || f?.createdAt || ''
    return raw ? String(raw).slice(0, 10) : ''
  }

  const filteredFeedback = useMemo(() => {
    if (timeRange === 'all') return effectiveFeedback
    if (timeRange === 'quarter') {
      const inQuarter = effectiveFeedback.filter(f => {
        const d = getItemIsoDate(f)
        return d >= calendarQuarter.startDate && d <= calendarQuarter.endDate
      })
      if (!isLiveWorkspace && inQuarter.length === 0 && effectiveFeedback.length > 0) {
        return effectiveFeedback
      }
      return inQuarter
    }
    const days = timeRange === '7d' ? 7 : 30
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)
    const cutoffStr = cutoff.toISOString().split('T')[0]
    const inWindow = effectiveFeedback.filter(f => {
      const d = getItemIsoDate(f)
      return !d || d.localeCompare(cutoffStr) >= 0
    })
    // In Demo Mode, anchor window to latest seed record date if static seed dates fall outside current calendar month
    if (!isLiveWorkspace && inWindow.length === 0 && effectiveFeedback.length > 0) {
      const allDates = effectiveFeedback.map(getItemIsoDate).filter(Boolean).sort()
      const latestIso = allDates[allDates.length - 1]
      if (latestIso) {
        const anchor = new Date(`${latestIso}T00:00:00Z`)
        anchor.setUTCDate(anchor.getUTCDate() - days)
        const anchorStr = anchor.toISOString().split('T')[0]
        return effectiveFeedback.filter(f => {
          const d = getItemIsoDate(f)
          return !d || d.localeCompare(anchorStr) >= 0
        })
      }
    }
    return inWindow
  }, [effectiveFeedback, timeRange, calendarQuarter, isLiveWorkspace])

  // KPI computations
  const totalFeaturesCount = effectiveFeatures.length
  const activeFeaturesCount = effectiveFeatures.filter(f => {
    const s = (f.status || f.grouping_status || '').toLowerCase()
    return s === 'in_progress' || s === 'in development' || s === 'in planning'
  }).length
  const plannedFeaturesCount = effectiveFeatures.filter(f => {
    const s = (f.status || f.grouping_status || '').toLowerCase()
    return s === 'suggested' || s === 'approved' || s === 'backlog' || s === 'evaluating' || s === 'planned'
  }).length
  const totalFeedbackCount = filteredFeedback.length
  const positiveSentiment = filteredFeedback.filter(f => (f.sentiment || '').toLowerCase() === 'positive').length
  const negativeSentiment = filteredFeedback.filter(f => (f.sentiment || '').toLowerCase() === 'negative').length
  const neutralSentiment = filteredFeedback.filter(f => (f.sentiment || '').toLowerCase() === 'neutral').length

  const avgCSAT = useMemo(() => {
    if (executiveSummary?.sentimentMetrics?.status === 'available' && executiveSummary.sentimentMetrics.sentimentIndex != null) {
      return ((executiveSummary.sentimentMetrics.sentimentIndex / 100) * 5).toFixed(1)
    }
    if (totalFeedbackCount > 0) {
      return (((positiveSentiment * 5 + neutralSentiment * 3 + negativeSentiment * 1) / (totalFeedbackCount * 5)) * 5).toFixed(1)
    }
    return '4.2'
  }, [executiveSummary, totalFeedbackCount, positiveSentiment, neutralSentiment, negativeSentiment])

  const urgentRequestsCount = filteredFeedback.filter(f => {
    const p = (f.priority || f.source_priority || f.urgency || '').toLowerCase()
    return p === 'urgent' || p === 'critical' || p === 'high'
  }).length
  const prdCount = effectivePrds.length

  // Health score hero computation (uses live executiveSummary or derives deterministically)
  const healthScoreData = useMemo(() => {
    if (executiveSummary?.healthScore) {
      return executiveSummary.healthScore
    }
    const baseScore = totalFeedbackCount > 0
      ? Math.round(55 + (positiveSentiment / totalFeedbackCount) * 40 - (urgentRequestsCount / Math.max(totalFeedbackCount, 1)) * 12)
      : 87
    const clamped = Math.max(20, Math.min(98, baseScore))
    return {
      score: clamped,
      status: clamped >= 70 ? 'Healthy' : clamped >= 45 ? 'Moderate' : 'At Risk',
      coverageState: 'Full Workspace Signal',
      summaryVerdict: 'Customer satisfaction is trending up. Strong feature adoption and steady delivery keep you on track.',
    }
  }, [executiveSummary, totalFeedbackCount, positiveSentiment, urgentRequestsCount])

  // Daily Feedback Influx & Urgency chart data (continuous timeline across window so sparse/single-day data always plots cleanly)
  const feedbackVolumeData = useMemo(() => {
    const countsByIso = {}
    filteredFeedback.forEach(f => {
      const iso = getItemIsoDate(f) || new Date().toISOString().split('T')[0]
      if (!countsByIso[iso]) {
        countsByIso[iso] = { Volume: 0, Urgent: 0 }
      }
      countsByIso[iso].Volume += 1
      const p = (f.priority || f.source_priority || f.urgency || '').toLowerCase()
      if (p === 'urgent' || p === 'critical') {
        countsByIso[iso].Urgent += 1
      }
    })

    const formatShort = (iso) => {
      const [y, m, d] = iso.split('-').map(Number)
      if (!y || !m || !d) return iso
      const dt = new Date(Date.UTC(y, m - 1, d))
      return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    }

    const buildRange = (startDateObj, endDateObj) => {
      const points = []
      const cursor = new Date(startDateObj)
      cursor.setUTCHours(0, 0, 0, 0)
      const end = new Date(endDateObj)
      end.setUTCHours(0, 0, 0, 0)
      while (cursor <= end) {
        const iso = cursor.toISOString().split('T')[0]
        const bucket = countsByIso[iso] || { Volume: 0, Urgent: 0 }
        points.push({
          iso,
          date: formatShort(iso),
          Volume: bucket.Volume,
          Urgent: bucket.Urgent,
        })
        cursor.setUTCDate(cursor.getUTCDate() + 1)
      }
      return points
    }

    const sortedIsos = Object.keys(countsByIso).sort()
    const today = new Date()

    if (timeRange === '7d' || timeRange === '30d') {
      const days = timeRange === '7d' ? 6 : 29
      // In demo mode with historical seed dates, end the window at the latest feedback date
      const endDate = (!isLiveWorkspace && sortedIsos.length > 0 && sortedIsos[sortedIsos.length - 1] < today.toISOString().split('T')[0])
        ? new Date(`${sortedIsos[sortedIsos.length - 1]}T00:00:00Z`)
        : today
      const start = new Date(endDate)
      start.setUTCDate(start.getUTCDate() - days)
      return buildRange(start, endDate)
    }

    if (sortedIsos.length >= 2) {
      return buildRange(new Date(`${sortedIsos[0]}T00:00:00Z`), new Date(`${sortedIsos[sortedIsos.length - 1]}T00:00:00Z`))
    }

    if (sortedIsos.length === 1) {
      const center = new Date(`${sortedIsos[0]}T00:00:00Z`)
      const start = new Date(center)
      start.setUTCDate(start.getUTCDate() - 3)
      const end = new Date(center)
      end.setUTCDate(end.getUTCDate() + 3)
      return buildRange(start, end)
    }

    const start = new Date(today)
    start.setUTCDate(start.getUTCDate() - 6)
    return buildRange(start, today)
  }, [filteredFeedback, timeRange, isLiveWorkspace])

  // Sentiment PieChart data
  const sentimentData = [
    { name: 'Positive', value: positiveSentiment, color: '#10b981' },
    { name: 'Neutral', value: neutralSentiment, color: '#0ea5e9' },
    { name: 'Negative', value: negativeSentiment, color: '#ef4444' },
  ]
  const hasSentimentSignals = positiveSentiment + neutralSentiment + negativeSentiment > 0
  const displayPieData = hasSentimentSignals
    ? sentimentData
    : [{ name: 'No signals', value: 1, color: 'rgba(148, 163, 184, 0.22)' }]
  const posPct = totalFeedbackCount > 0 ? ((positiveSentiment / totalFeedbackCount) * 100).toFixed(1) : '0.0'
  const neuPct = totalFeedbackCount > 0 ? ((neutralSentiment / totalFeedbackCount) * 100).toFixed(1) : '0.0'
  const negPct = totalFeedbackCount > 0 ? ((negativeSentiment / totalFeedbackCount) * 100).toFixed(1) : '0.0'

  // Top 4 pain points
  const customerPainPoints = useMemo(() => {
    const negs = filteredFeedback.filter(f => (f.sentiment || '').toLowerCase() === 'negative')
    return (negs.length > 0 ? negs : effectiveFeedback.filter(f => (f.sentiment || '').toLowerCase() === 'negative')).slice(0, 4)
  }, [filteredFeedback, effectiveFeedback])

  // Top 4 priority feature requests
  const sortedFeatures = useMemo(() => {
    return [...effectiveFeatures]
      .map(f => ({
        ...f,
        id: f.id || f.feature_group_id || `feat-${Math.random()}`,
        name: f.name || f.groupName || f.title || 'Untitled Feature Group',
        description: f.description || f.consolidatedDescription || f.featureSummary || '',
        score: Number(f.score ?? f.promotedFeatureScore ?? (f.groupingConfidence ? f.groupingConfidence * 100 : 75)),
        requestCount: f.feedbackCount || f.feedback_count || f.relatedFeedbackIds?.length || 0,
        category: f.category || f.targetRelease || f.target_release || 'Core Platform',
        status: f.status || f.grouping_status || 'suggested',
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
  }, [effectiveFeatures])

  // Active release gate
  const activeRelease = releases[0] || {}
  const checklist = activeRelease.checklist || []
  const completedChecks = checklist.filter(c => c.completed).length
  const readinessPercent = Math.round((completedChecks / (checklist.length || 1)) * 100)

  const moveWidget = (index, direction) => {
    const newLayout = [...dashboardLayout]
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= newLayout.length) return
    const temp = newLayout[index]
    newLayout[index] = newLayout[targetIndex]
    newLayout[targetIndex] = temp
    setDashboardLayout(newLayout)
  }

  const toggleWidgetVisibility = (id) => {
    setDashboardLayout(prev => prev.map(w => (w.id === id ? { ...w, visible: !w.visible } : w)))
  }

  const timeRangeLabel =
    timeRange === '7d' ? 'Last 7 Days' :
    timeRange === '30d' ? 'Last 30 Days' :
    timeRange === 'quarter' ? 'Current Quarter (Q4)' : 'All Time'

  // Section 1: 7 Compact KPI Cards
  const renderKpisSection = () => (
    <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
      {/* 1. Total Features */}
      <div className="dash-panel p-3.5 sm:p-4" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Features</span>
          <Layers className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
        </div>
        <div className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-100 dash-tabular leading-tight">
          {totalFeaturesCount}
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
          <span className="font-medium text-emerald-600 dark:text-emerald-400">↗ Atlas</span>
          <span className="text-slate-400">· Feature groups</span>
        </div>
      </div>

      {/* 2. Active Features */}
      <div className="dash-panel p-3.5 sm:p-4" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Active Features</span>
          <Activity className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
        </div>
        <div className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-100 dash-tabular leading-tight">
          {activeFeaturesCount}
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
          <span className="font-medium text-sky-600 dark:text-sky-400">↗ In sprint</span>
          <span className="text-slate-400">· Active dev</span>
        </div>
      </div>

      {/* 3. Planned Features */}
      <div className="dash-panel p-3.5 sm:p-4" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Planned Features</span>
          <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
        </div>
        <div className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-100 dash-tabular leading-tight">
          {plannedFeaturesCount}
        </div>
        <div className="mt-1.5 text-[10px] text-slate-400">Backlog queue</div>
      </div>

      {/* 4. Total Feedback */}
      <div className="dash-panel p-3.5 sm:p-4" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Feedback</span>
          <MessageSquareText className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
        </div>
        <div className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-100 dash-tabular leading-tight">
          {totalFeedbackCount.toLocaleString()}
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
          <span className="font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
            <TrendingUp className="w-2.5 h-2.5" /> Filtered
          </span>
          <span className="text-slate-400">{timeRange.toUpperCase()}</span>
        </div>
      </div>

      {/* 5. Urgent Requests */}
      <div className="dash-panel p-3.5 sm:p-4" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Urgent Requests</span>
          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
        </div>
        <div className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-rose-600 dark:text-rose-400 dash-tabular leading-tight">
          {urgentRequestsCount}
        </div>
        <div className="mt-1.5 text-[10px] font-medium text-rose-500/90">Action required</div>
      </div>

      {/* 6. Avg Satisfaction */}
      <div className="dash-panel p-3.5 sm:p-4" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Avg Satisfaction</span>
          <Smile className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        </div>
        <div className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-100 dash-tabular leading-tight">
          {avgCSAT}
        </div>
        <div className="mt-1.5 text-[10px] text-slate-400">/ 5.0 derived CSAT</div>
      </div>

      {/* 7. PRDs Drafted */}
      <div className="dash-panel p-3.5 sm:p-4 border-brand-500/20" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">PRDs Drafted</span>
          <FileText className="w-3.5 h-3.5 text-brand-500 shrink-0" />
        </div>
        <div className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-100 dash-tabular leading-tight">
          {prdCount}
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
          <span className="font-medium text-emerald-600 dark:text-emerald-400">↗ Verified</span>
          <span className="text-slate-400">Specs</span>
        </div>
      </div>
    </div>
  )

  // Section 2: Feedback Influx AreaChart + Sentiment Donut PieChart
  const renderFeedbackTrendsSection = () => (
    <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4 sm:gap-5">
      {/* Feedback Volume Area Chart */}
      <div className="dash-panel p-4 sm:p-5 flex flex-col justify-between" onMouseMove={handlePanelSpotlight}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Customer feedback influx
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Feedback volume and urgency over time
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#7c4dff]" />
              Volume
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#22b8f0]" />
              Urgent
            </span>
          </div>
        </div>

        <div className="w-full min-w-0" style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height={240} minWidth={0}>
            <AreaChart data={feedbackVolumeData} margin={{ top: 10, right: 12, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id={`dashVolGrad-${chartGradId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7c4dff" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#7c4dff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 4"
                vertical={false}
                stroke="rgba(148, 163, 184, 0.18)"
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                minTickGap={24}
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                dy={6}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: '#94a3b8' }}
              />
              <Tooltip content={<ChartTooltip />} />
              <Area
                type="monotone"
                dataKey="Volume"
                stroke="#7c4dff"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#7c4dff', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#7c4dff' }}
                fillOpacity={1}
                fill={`url(#dashVolGrad-${chartGradId})`}
              />
              <Area
                type="monotone"
                dataKey="Urgent"
                stroke="#22b8f0"
                strokeWidth={1.7}
                dot={{ r: 2, fill: '#22b8f0', strokeWidth: 0 }}
                activeDot={{ r: 4, fill: '#22b8f0' }}
                fillOpacity={0}
                fill="transparent"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400">
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
            ↑ {totalFeedbackCount} active signals in {timeRangeLabel.toLowerCase()}
          </span>
          <span className="font-mono">{timeRangeLabel}</span>
        </div>
      </div>

      {/* Sentiment Overview Donut Chart */}
      <div className="dash-panel p-4 sm:p-5 flex flex-col justify-between" onMouseMove={handlePanelSpotlight}>
        <div className="flex items-start justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Sentiment overview</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">The pulse of your customer experience</p>
          </div>
          <Link
            to="/feedback"
            className="p-1.5 rounded-lg text-slate-400 hover:text-brand-500 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
            title="Open Feedback Explorer"
            aria-label="Open Feedback Explorer"
          >
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="relative w-full min-w-0" style={{ height: 200 }}>
          <ResponsiveContainer width="100%" height={200} minWidth={0}>
            <PieChart>
              <Pie
                data={displayPieData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={54}
                outerRadius={76}
                paddingAngle={hasSentimentSignals ? 4 : 0}
                stroke="none"
              >
                {displayPieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              {hasSentimentSignals && <Tooltip content={<ChartTooltip />} />}
            </PieChart>
          </ResponsiveContainer>

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl font-semibold tracking-[-0.025em] text-slate-900 dark:text-slate-100 dash-tabular leading-none">
              {totalFeedbackCount.toLocaleString()}
            </span>
            <span className="text-[10px] font-medium text-slate-400 mt-1">
              {hasSentimentSignals ? 'Total Signals' : 'No signals'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-center">
          <div>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Positive
            </span>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 dash-tabular mt-0.5">
              {positiveSentiment}
            </div>
            <div className="text-[10px] text-slate-400 dash-tabular">{posPct}%</div>
          </div>
          <div>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-600 dark:text-sky-400">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              Neutral
            </span>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 dash-tabular mt-0.5">
              {neutralSentiment}
            </div>
            <div className="text-[10px] text-slate-400 dash-tabular">{neuPct}%</div>
          </div>
          <div>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-600 dark:text-rose-400">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              Negative
            </span>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 dash-tabular mt-0.5">
              {negativeSentiment}
            </div>
            <div className="text-[10px] text-slate-400 dash-tabular">{negPct}%</div>
          </div>
        </div>
      </div>
    </div>
  )

  // Section 3: Priority Ranking Panel & Active Release Gate Panel
  const renderPriorityMatrixSection = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Priority Feature Ranking Panel */}
      <div className="dash-panel p-5 flex flex-col justify-between" onMouseMove={handlePanelSpotlight}>
        <div>
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Top priority feature requests
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ranked by our AI-powered 6-factor model
              </p>
            </div>
            <Link
              to="/prioritization"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1 shrink-0"
            >
              <span>View matrix</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {sortedFeatures.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-white/[0.08] rounded-xl">
                No features prioritized yet in this workspace.
              </div>
            ) : (
              sortedFeatures.map((feat, idx) => (
                <div
                  key={feat.id}
                  onClick={() => navigate('/prioritization')}
                  className="group py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50/80 dark:hover:bg-white/[0.03] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-[11px] font-bold text-slate-400 dark:text-slate-500 w-6 shrink-0 dash-tabular">
                      0{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {feat.name}
                      </h4>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {feat.requestCount > 0 ? `${feat.requestCount} requests · ` : ''}
                        {feat.category}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-300 text-xs font-bold dash-tabular">
                      {Math.round(feat.score <= 10 ? feat.score * 10 : feat.score)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Active Release Gate Panel */}
      <div className="dash-panel p-5 flex flex-col justify-between" onMouseMove={handlePanelSpotlight}>
        <div>
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Active release gate</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Your next release, with confidence</p>
            </div>
            <Badge variant={readinessPercent === 100 ? 'success' : 'electric'} size="xs">
              {readinessPercent === 100 ? 'Ready' : 'In progress'}
            </Badge>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeRelease.name || 'Platform Intelligence Update'}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {activeRelease.version || 'v2.4.0'} · Target {activeRelease.targetDate || 'Dec 15, 2026'}
              </div>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
              {activeRelease.version || 'v2.4.0'}
            </span>
          </div>

          {/* Progress bar */}
          <div className="space-y-1.5 mb-4">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Readiness score</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 dash-tabular">
                {readinessPercent}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-brand-500 to-electric-400 rounded-full transition-all duration-500"
                style={{ width: `${readinessPercent}%` }}
              />
            </div>
          </div>

          {/* Interactive Quality Checklist */}
          <div className="space-y-2">
            {checklist.slice(0, 5).map(check => (
              <button
                key={check.id}
                type="button"
                onClick={() => activeRelease.id && toggleChecklistItem(activeRelease.id, check.id)}
                className="w-full flex items-center gap-2.5 text-left py-1 px-1.5 -mx-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <span
                  className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] font-bold shrink-0 transition-colors ${
                    check.completed
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : 'border border-slate-300 dark:border-slate-600 bg-transparent text-transparent'
                  }`}
                >
                  ✓
                </span>
                <span className={`text-xs line-clamp-1 ${check.completed ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400'}`}>
                  {check.title}
                </span>
              </button>
            ))}
          </div>
        </div>

        <Link
          to="/roadmap?tab=readiness"
          className="mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
        >
          <span>View release checklist</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  )

  // Section 4: Customer Pain Points 4-Card Grid
  const renderPainPointsSection = () => (
    <div className="dash-panel p-5" onMouseMove={handlePanelSpotlight}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            What's holding your customers back
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Top pain points surfaced from customer feedback
          </p>
        </div>
        <Link
          to="/feedback"
          className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1 shrink-0"
        >
          <span>Explore all feedback</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {customerPainPoints.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-white/[0.08] rounded-xl">
          No negative customer friction points reported for this time window.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {customerPainPoints.map(item => {
            const p = item.priority || item.source_priority || 'High'
            const isUrgent = String(p).toLowerCase() === 'urgent' || String(p).toLowerCase() === 'critical'
            return (
              <div
                key={item.id}
                onClick={() => navigate('/feedback')}
                className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.025] border border-slate-200/70 dark:border-white/[0.07] hover:border-rose-500/40 transition-all cursor-pointer flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        isUrgent
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                      }`}
                    >
                      {isUrgent ? 'Urgent' : 'High priority'}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {item.date || 'Active'}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                    {item.title}
                  </h4>
                  <p className="text-[11px] italic text-slate-500 dark:text-slate-400 line-clamp-2 mt-1.5">
                    "{item.description}"
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.05] text-[10px] text-slate-400 truncate">
                  {item.company || item.company_name || 'Enterprise Tier'} · {item.category || 'Product'}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )

  // Section 5: AI Strategic Intelligence Full-Width Strip
  const renderAiInsightsBanner = () => {
    const primaryOpp = executiveSummary?.featureOpportunities?.[0]
    const headlineSubtext = primaryOpp
      ? `${primaryOpp.title} — ${primaryOpp.reason}`
      : 'Prioritize analytics and reporting improvements. Together, they address 38% of customer friction and unlock your strongest growth opportunity.'

    return (
      <div
        className="dash-panel p-5 bg-gradient-to-r from-brand-500/[0.08] via-electric-500/[0.05] to-transparent"
        onMouseMove={handlePanelSpotlight}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#7c4dff] to-[#22b8f0] flex items-center justify-center text-white shrink-0 shadow-glow-sm">
              {isLoadingSummary ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Your next move, backed by intelligence
                </h3>
                <Badge variant="brand" size="xs">AI Insights</Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
                {headlineSubtext}
              </p>
            </div>
          </div>

          <Link
            to="/insights"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#7c4dff] to-[#22b8f0] hover:brightness-110 text-white text-xs font-semibold shadow-glow-sm transition-all shrink-0"
          >
            <span>View full briefing</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    )
  }

  const renderedRowMap = new Set()
  const renderWidget = (id) => {
    switch (id) {
      case 'kpis':
        return renderKpisSection()
      case 'feedbackTrends':
        return renderFeedbackTrendsSection()
      case 'priorityMatrix':
        return renderPriorityMatrixSection()
      case 'painPoints':
        return renderPainPointsSection()
      case 'aiInsightsFeed':
        if (renderedRowMap.has('aiInsightsFeed')) return null
        renderedRowMap.add('aiInsightsFeed')
        return renderAiInsightsBanner()
      default:
        return null
    }
  }

  const healthCircumference = 2 * Math.PI * 22
  const healthDashOffset = healthCircumference * (1 - (healthScoreData.score || 0) / 100)

  return (
    <div ref={rootRef} onMouseMove={handleViewportMouseMove} className="dash-root">
      <div className="dash-spotlight-backdrop" aria-hidden="true" />

      <div className="dash-content space-y-5 max-w-7xl mx-auto">
        {/* Executive Header & Action Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-3 border-b border-slate-200/80 dark:border-white/[0.07]">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500 font-semibold">
                YOUR PRODUCT, AT A GLANCE
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Workspace
              </span>
            </div>
            <h2 className="text-xl sm:text-[26px] font-semibold text-slate-900 dark:text-slate-100 tracking-[-0.025em] flex items-center gap-1.5">
              <span>{getGreeting()}, {firstName}</span>
              <ArrowUpRight className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 shrink-0" />
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {currentDateFormatted} · {currentWorkspace?.name || currentUser?.workspaceName || 'ProductMind Workspace'}
            </p>
          </div>

          {/* Controls (Recruiter Demo & Presentation buttons removed) */}
          <div className="flex items-center flex-wrap gap-2 w-full lg:w-auto">
            <select
              aria-label="Timeframe window"
              value={timeRange}
              onChange={e => setTimeRange(e.target.value)}
              className="w-full sm:w-auto px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 shadow-xs focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            >
              <option value="30d">Last 30 Days</option>
              <option value="7d">Last 7 Days</option>
              <option value="quarter">Current Quarter (Q4)</option>
              <option value="all">All-Time Cumulative</option>
            </select>

            <button
              onClick={() => setShowCustomizeModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 text-xs font-medium shadow-xs transition-all cursor-pointer"
              title="Reorder and customize widgets"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Customize</span>
            </button>

            <button
              onClick={() => setShowReportModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 text-xs font-medium shadow-xs transition-all cursor-pointer"
              title="Export data and view executive reports"
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              <span>Reports & Export</span>
            </button>

            <button
              onClick={() => setShowOrchestratorModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#7c4dff] to-[#22b8f0] hover:brightness-110 text-white text-xs font-medium shadow-glow-sm transition-all cursor-pointer"
              title="Launch 4-Stage Autonomous AI Pipeline"
            >
              <Sparkles className="w-3.5 h-3.5 text-white" />
              <span>AI Orchestrator</span>
            </button>
          </div>
        </div>

        {/* Product Health Score Ring Hero Banner */}
        <div
          className="dash-panel p-4 sm:p-5 bg-gradient-to-r from-emerald-500/[0.07] via-brand-500/[0.05] to-transparent"
          onMouseMove={handlePanelSpotlight}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* Circular Ring Gauge */}
              <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                <svg className="w-14 h-14 -rotate-90" viewBox="0 0 52 52">
                  <circle
                    cx="26"
                    cy="26"
                    r="22"
                    fill="none"
                    stroke="rgba(148, 163, 184, 0.2)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="26"
                    cy="26"
                    r="22"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={healthCircumference}
                    strokeDashoffset={healthDashOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 dash-tabular leading-none">
                    {healthScoreData.score != null ? Math.round(healthScoreData.score) : '87'}
                  </span>
                  <span className="text-[9px] text-slate-400 font-mono">/100</span>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {healthScoreData.score >= 70
                      ? 'Your product is in a healthy place.'
                      : 'Product Health Score Overview'}
                  </h3>
                  <Badge variant={healthScoreData.score >= 70 ? 'success' : healthScoreData.score >= 40 ? 'warning' : 'danger'} size="xs">
                    {healthScoreData.status || 'Healthy'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {healthScoreData.summaryVerdict}
                </p>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2.5 shrink-0">
              <button
                onClick={() => navigate('/insights')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <span>View insights</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/reports')}>
                <span>Full report</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Dynamic Reorderable Dashboard Sections */}
        {(() => {
          renderedRowMap.clear()
          return dashboardLayout.map((widget) => {
            if (!widget.visible) return null
            const content = renderWidget(widget.id)
            if (!content) return null
            return (
              <div key={widget.id} data-widget-id={widget.id}>
                {content}
              </div>
            )
          })
        })()}

        {/* Subtle Architectural Footer */}
        <footer className="pt-4 pb-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5 text-[10px] font-mono uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 border-t border-slate-200/60 dark:border-white/[0.05]">
          <span>Product Mind AI / Intelligence That Moves You Forward</span>
          <span>{currentWorkspace?.name || 'Workspace'} · v1.0.0</span>
        </footer>

        {/* Customize Dashboard Modal */}
        <Modal
          isOpen={showCustomizeModal}
          onClose={() => setShowCustomizeModal(false)}
          title="Customize Dashboard Layout"
          subtitle="Show, hide, and reorder widgets to tailor your workspace"
        >
          <div className="space-y-2">
            {dashboardLayout.map((widget, index) => (
              <div
                key={widget.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07]"
              >
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleWidgetVisibility(widget.id)}
                    className={`p-1 rounded-md cursor-pointer ${widget.visible ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`}
                    title={widget.visible ? 'Hide widget' : 'Show widget'}
                  >
                    {widget.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <span className={`text-xs font-semibold ${widget.visible ? 'text-slate-900 dark:text-white' : 'text-slate-400 line-through'}`}>
                    {widget.title}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => moveWidget(index, -1)}
                    disabled={index === 0}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                    title="Move Up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => moveWidget(index, 1)}
                    disabled={index === dashboardLayout.length - 1}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                    title="Move Down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-3 border-t border-slate-200 dark:border-white/[0.07] flex justify-end">
            <Button onClick={() => setShowCustomizeModal(false)}>Done</Button>
          </div>
        </Modal>

        {/* Reports & Export Modal */}
        <Modal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          title="Reports & Executive Analytics Center"
          subtitle="Download CSV datasets, export prioritization rankings, or print executive summaries"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07]">
                <span className="text-[10px] text-slate-400 font-medium">Feedback</span>
                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5 dash-tabular">{totalFeedbackCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07]">
                <span className="text-[10px] text-slate-400 font-medium">Average CSAT</span>
                <p className="text-base font-bold text-brand-600 dark:text-brand-400 mt-0.5 dash-tabular">{avgCSAT} / 5</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07]">
                <span className="text-[10px] text-slate-400 font-medium">Active Features</span>
                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5 dash-tabular">{activeFeaturesCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07]">
                <span className="text-[10px] text-slate-400 font-medium">Release Ready</span>
                <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 dash-tabular">{readinessPercent}%</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07] space-y-2.5">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Download className="w-3.5 h-3.5 text-brand-500" />
                <span>Direct Data Exports</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  icon={FileSpreadsheet}
                  disabled={isExportingReport}
                  onClick={handleExportExecutiveCSV}
                  className="justify-center"
                >
                  Executive Report (CSV)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  disabled={isExportingReport}
                  onClick={handleExportExecutiveJSON}
                  className="justify-center"
                >
                  Executive Report (JSON)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={FileSpreadsheet}
                  onClick={handleExportFeedbackCSV}
                  className="justify-center"
                >
                  Raw Feedback CSV ({timeRange})
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={FileSpreadsheet}
                  onClick={handleExportFeaturesCSV}
                  className="justify-center"
                >
                  Feature Prioritization CSV
                </Button>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">Printable Executive Report</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">Generate clean, print-formatted dashboard view</p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={Printer}
                onClick={() => {
                  setShowReportModal(false)
                  setTimeout(() => window.print(), 100)
                }}
              >
                Print Summary
              </Button>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-white/[0.07] flex justify-end">
              <Button variant="secondary" onClick={() => setShowReportModal(false)}>Close</Button>
            </div>
          </div>
        </Modal>

        {/* AI Orchestrator 4-Stage Pipeline Modal */}
        <Modal
          isOpen={showOrchestratorModal}
          onClose={() => setShowOrchestratorModal(false)}
          title="Autonomous AI Orchestrator Pipeline"
          subtitle={`Execute complete 4-stage product workflow for workspace: ${currentWorkspace?.name || 'Active'}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              The AI Orchestrator autonomously chains all four specialist agents sequentially:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={`p-3 rounded-xl border text-xs transition-all ${
                pipelineRun?.completed_stages?.includes('feedback_intelligence') || pipelineRun?.results?.feedback
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : isExecutingPipeline
                  ? 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                  : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.07]'
              }`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[10px] uppercase tracking-wider text-slate-400">Stage 1</span>
                  {pipelineRun?.completed_stages?.includes('feedback_intelligence') || pipelineRun?.results?.feedback ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : isExecutingPipeline ? (
                    <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="font-semibold text-slate-900 dark:text-white">Feedback Intelligence</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Classifies customer sentiment, calculates urgency, extracts pain points & quotes.
                </p>
              </div>

              <div className={`p-3 rounded-xl border text-xs transition-all ${
                pipelineRun?.completed_stages?.includes('feature_intelligence') || pipelineRun?.results?.features
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.07]'
              }`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[10px] uppercase tracking-wider text-slate-400">Stage 2</span>
                  {pipelineRun?.completed_stages?.includes('feature_intelligence') || pipelineRun?.results?.features ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="font-semibold text-slate-900 dark:text-white">Feature Intelligence</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Clusters similar requests, aggregates demand counts & customer reach.
                </p>
              </div>

              <div className={`p-3 rounded-xl border text-xs transition-all ${
                pipelineRun?.completed_stages?.includes('prioritization') || pipelineRun?.results?.prioritization
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.07]'
              }`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[10px] uppercase tracking-wider text-slate-400">Stage 3</span>
                  {pipelineRun?.completed_stages?.includes('prioritization') || pipelineRun?.results?.prioritization ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="font-semibold text-slate-900 dark:text-white">Prioritization Engine</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Scores features on 0–100 scale using 6-factor composite model with LLM rationale.
                </p>
              </div>

              <div className={`p-3 rounded-xl border text-xs transition-all ${
                pipelineRun?.completed_stages?.includes('product_planning') || pipelineRun?.results?.planning
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.07]'
              }`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[10px] uppercase tracking-wider text-slate-400">Stage 4</span>
                  {pipelineRun?.completed_stages?.includes('product_planning') || pipelineRun?.results?.planning ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="font-semibold text-slate-900 dark:text-white">Product Planning (PRD)</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Generates 13-section PRD, user stories, and acceptance criteria in Pending Review state.
                </p>
              </div>
            </div>

            {pipelineError && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs">
                {pipelineError}
              </div>
            )}

            {pipelineRun && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07] text-xs space-y-2">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                  <span>Status: <strong className="text-emerald-600 dark:text-emerald-400 uppercase">{pipelineRun.status}</strong></span>
                  {pipelineRun.execution_time_seconds && (
                    <span>Execution Time: {pipelineRun.execution_time_seconds.toFixed(2)}s</span>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1 border-t border-slate-200 dark:border-white/[0.07] flex-wrap">
                  <Button
                    size="xs"
                    variant="outline"
                    icon={ArrowRight}
                    onClick={() => {
                      setShowOrchestratorModal(false)
                      navigate('/aggregation')
                    }}
                  >
                    View Feature Groups
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    icon={ArrowRight}
                    onClick={() => {
                      setShowOrchestratorModal(false)
                      navigate('/prioritization')
                    }}
                  >
                    View Prioritization
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    icon={ArrowRight}
                    onClick={() => {
                      setShowOrchestratorModal(false)
                      navigate('/prd-generator')
                    }}
                  >
                    View PRDs
                  </Button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Target Workspace: {currentWorkspace?.name || 'Active'}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={() => setShowOrchestratorModal(false)}>
                  Close
                </Button>
                <Button
                  variant="electric"
                  disabled={isExecutingPipeline}
                  icon={isExecutingPipeline ? Loader2 : Brain}
                  onClick={() => handleRunOrchestrator('complete')}
                >
                  {isExecutingPipeline ? 'Executing 4 Stages...' : 'Execute Complete Pipeline'}
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      </div>
    </div>
  )
}

export default DashboardPage
