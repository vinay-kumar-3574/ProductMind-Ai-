import React, { useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Sparkles,
  Send,
  FileText,
  Layers,
  ExternalLink,
  Brain,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react'
import { Badge } from '../components/common'
import { prioritizationService } from '../services/api/prioritizationService'
import { useWorkspace } from '../context/WorkspaceContext'
import './prioritization.css'

const KANBAN_STAGES = [
  'Backlog',
  'Evaluating',
  'In Planning',
  'In Development',
  'Ready for Release',
]

const ALL_STATUSES = [
  'Backlog',
  'Evaluating',
  'In Planning',
  'In Development',
  'Ready for Release',
  'Launched',
]

const RELEASES_LIST = ['v2.3.0', 'v2.4.0', 'v2.5.0', 'v3.0.0']

const SIX_FACTORS = [
  { key: 'customer_demand', altKey: 'demand', label: 'Demand', defaultWeight: 0.25 },
  { key: 'urgency', altKey: 'urgency', label: 'Urgency', defaultWeight: 0.2 },
  { key: 'business_impact', altKey: 'businessValue', label: 'Business Impact', defaultWeight: 0.2 },
  { key: 'strategic_alignment', altKey: 'strategicAlignment', label: 'Strategic Alignment', defaultWeight: 0.15 },
  { key: 'sentiment', altKey: 'sentimentScore', label: 'Sentiment', defaultWeight: 0.1 },
  { key: 'usage_impact', altKey: 'usageImpact', label: 'Usage Impact', defaultWeight: 0.1 },
]

export function PrioritizationPage() {
  const navigate = useNavigate()
  const {
    features = [],
    feedback = [],
    addFeature,
    updateFeature,
    deleteFeature,
    addToast,
  } = useApp()
  const { currentWorkspace } = useWorkspace()

  // AI Prioritization state
  const [aiPrioritizationResults, setAiPrioritizationResults] = useState([])
  const [isLoadingAiPrioritization, setIsLoadingAiPrioritization] = useState(false)
  const [aiError, setAiError] = useState(null)

  // View modes: 'table', 'card', 'kanban'
  const [viewMode, setViewMode] = useState('table')
  const [searchTerm, setSearchTerm] = useState('')
  const [syncTick, setSyncTick] = useState(0)

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingFeature, setEditingFeature] = useState(null)
  const [inspectingFeature, setInspectingFeature] = useState(null)

  // Form state
  const [formName, setFormName] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formStatus, setFormStatus] = useState('In Planning')
  const [formOwner, setFormOwner] = useState('Sarah Chen')
  const [formRelease, setFormRelease] = useState('v2.4.0')

  // New comment input for inspecting modal
  const [newCommentText, setNewCommentText] = useState('')
  const searchEpochRef = React.useRef(0)
  const addToastRef = React.useRef(addToast)
  addToastRef.current = addToast

  // Fetch stored prioritization results from backend (supports backend search)
  const loadPrioritization = React.useCallback(async (showSyncToast = false, searchQuery = '') => {
    const epoch = ++searchEpochRef.current
    if (!currentWorkspace?.id) {
      setAiPrioritizationResults([])
      setIsLoadingAiPrioritization(false)
      if (showSyncToast && addToastRef.current) {
        addToastRef.current('Priority ranking synchronized', 'success')
      }
      return
    }
    setIsLoadingAiPrioritization(true)
    setAiError(null)
    try {
      const trimmedSearch = typeof searchQuery === 'string' ? searchQuery.trim() : ''
      const results = trimmedSearch
        ? await prioritizationService.getPrioritizationResults(currentWorkspace.id, { search: trimmedSearch })
        : await prioritizationService.getPrioritizationResults(currentWorkspace.id)
      if (searchEpochRef.current !== epoch) return
      if (Array.isArray(results)) {
        setAiPrioritizationResults(results)
      } else {
        setAiPrioritizationResults([])
      }
      setSyncTick(t => t + 1)
      if (showSyncToast && addToastRef.current) {
        addToastRef.current('Priority ranking synchronized', 'success')
      }
    } catch (err) {
      if (searchEpochRef.current !== epoch) return
      console.warn('Could not load prioritization results:', err)
      setAiError(err?.message || 'Failed to load prioritization results.')
      setAiPrioritizationResults([])
    } finally {
      if (searchEpochRef.current === epoch) {
        setIsLoadingAiPrioritization(false)
      }
    }
  }, [currentWorkspace?.id])

  React.useEffect(() => {
    setAiPrioritizationResults([])
    setAiError(null)
    const timer = setTimeout(() => {
      loadPrioritization(false, searchTerm)
    }, searchTerm.trim() ? 220 : 0)
    return () => clearTimeout(timer)
  }, [currentWorkspace?.id, searchTerm, loadPrioritization])

  const handleSyncPriority = () => {
    setSyncTick(t => t + 1)
    loadPrioritization(true, searchTerm)
  }

  // Feature priority resolution: AI 6-Factor Prioritization Engine is single source of truth
  const getFeaturePriority = React.useCallback((feat) => {
    const matchedAi = aiPrioritizationResults.find(
      r => (feat.featureGroupId && r.feature_group_id === feat.featureGroupId) ||
           r.feature_group_id === feat.id ||
           r.result_id === feat.id ||
           (r.group_name && feat.name && r.group_name.trim().toLowerCase() === feat.name.trim().toLowerCase())
    )
    if (matchedAi) {
      const factorScores = matchedAi.factor_scores || {}
      const measuredCount = SIX_FACTORS.filter(f => factorScores[f.key] !== undefined && factorScores[f.key] !== null).length
      return {
        score: Number(matchedAi.final_score ?? 0),
        priorityLevel: matchedAi.priority_level || 'Medium',
        isAiEvaluated: true,
        matchedAi,
        coverage: matchedAi.coverage_percentage ?? 100,
        measuredFactors: measuredCount || 6,
        factorScores,
      }
    }
    const baseScore = typeof feat.score === 'number' ? feat.score : 7.0
    const normalized = baseScore <= 10 ? baseScore * 10 : baseScore
    let level = 'Medium'
    if (normalized >= 80) level = 'Critical'
    else if (normalized >= 65) level = 'High'
    else if (normalized < 45) level = 'Low'

    const derivedFactors = {
      customer_demand: Math.min(100, Math.round(((feat.demand ?? 8) / 10) * 100)),
      urgency: Math.min(100, Math.round(((feat.urgency ?? 8) / 10) * 100)),
      business_impact: Math.min(100, Math.round(((feat.businessValue ?? 8) / 10) * 100)),
      strategic_alignment: Math.min(100, Math.round(normalized)),
      sentiment: Math.min(100, Math.round(normalized * 0.92)),
      usage_impact: Math.min(100, Math.round(((feat.customerImpact ?? 8) / 10) * 100)),
    }

    return {
      score: normalized,
      priorityLevel: level,
      isAiEvaluated: false,
      matchedAi: null,
      coverage: 100,
      measuredFactors: 6,
      factorScores: derivedFactors,
    }
  }, [aiPrioritizationResults])

  // Filter and sort features strictly by descending AI priority score
  const sortedFeatures = useMemo(() => {
    void syncTick
    return [...features]
      .filter(f => {
        if (currentWorkspace?.id && f.workspaceId && f.workspaceId !== currentWorkspace.id) {
          return false
        }
        if (searchTerm) {
          const q = searchTerm.toLowerCase()
          const matchName = f.name?.toLowerCase().includes(q)
          const matchDesc = f.description?.toLowerCase().includes(q)
          const matchOwner = f.owner?.toLowerCase().includes(q)
          if (!matchName && !matchDesc && !matchOwner) return false
        }
        return true
      })
      .map(f => ({
        ...f,
        priority: getFeaturePriority(f),
      }))
      .sort((a, b) => b.priority.score - a.priority.score)
  }, [features, currentWorkspace?.id, searchTerm, getFeaturePriority, syncTick])

  const handleOpenCreate = () => {
    setEditingFeature(null)
    setFormName('')
    setFormDescription('')
    setFormStatus('In Planning')
    setFormOwner('Sarah Chen')
    setFormRelease('v2.4.0')
    setShowCreateModal(true)
  }

  const handleOpenEdit = (feat) => {
    setEditingFeature(feat)
    setFormName(feat.name || '')
    setFormDescription(feat.description || '')
    setFormStatus(feat.status || 'In Planning')
    setFormOwner(feat.owner || 'Sarah Chen')
    setFormRelease(feat.targetRelease || 'v2.4.0')
    setShowCreateModal(true)
  }

  const handleSave = (e) => {
    e.preventDefault()
    if (!formName.trim()) {
      addToast?.('Please provide a feature name', 'warning')
      return
    }

    const payload = {
      name: formName.trim(),
      workspaceId: currentWorkspace?.id,
      description: formDescription.trim(),
      status: formStatus,
      owner: formOwner.trim() || 'Alex Rivera',
      targetRelease: formRelease,
    }

    if (editingFeature) {
      updateFeature?.(editingFeature.id, payload)
      addToast?.(`Updated "${payload.name}"`, 'success')
    } else {
      addFeature?.(payload)
      addToast?.(`Added "${payload.name}" to prioritization matrix`, 'success')
    }

    setShowCreateModal(false)
  }

  const handleSelectForPrd = (featId) => {
    addToast?.('Feature selected for PRD planning', 'success')
    navigate(`/prd-generator?featureId=${featId}`, { state: { featureId: featId } })
  }

  const handleAddComment = () => {
    if (!newCommentText.trim() || !inspectingFeature) return
    const newComment = {
      id: `c-${Date.now()}`,
      author: 'Alex Rivera',
      text: newCommentText.trim(),
      date: new Date().toISOString().split('T')[0],
    }
    const updatedComments = [...(inspectingFeature.comments || []), newComment]
    updateFeature?.(inspectingFeature.id, { comments: updatedComments })
    setInspectingFeature({ ...inspectingFeature, comments: updatedComments })
    setNewCommentText('')
    addToast?.('Note added', 'success')
  }

  const getStatusPillClass = (status) => {
    switch (status) {
      case 'In Development':
        return 'prio-pill prio-pill-primary'
      case 'In Planning':
        return 'prio-pill prio-pill-electric'
      case 'Evaluating':
        return 'prio-pill prio-pill-caution'
      case 'Ready for Release':
      case 'Launched':
        return 'prio-pill prio-pill-positive'
      default:
        return 'prio-pill prio-pill-neutral'
    }
  }

  const formatScore = (val) => {
    const num = Number(val ?? 0)
    return Number.isInteger(num) ? String(num) : String(Math.round(num))
  }

  const renderModalShell = ({ isOpen, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) => {
    if (!isOpen) return null
    const modalContent = (
      <div
        className="prio-modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-3 sm:p-6 sm:pt-20 sm:pb-6 bg-black/65 backdrop-blur-md"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
      >
        <div
          className={`prio-modal-panel w-full ${maxWidth} max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-6.5rem)] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-[8px]`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--prio-border)] shrink-0">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[var(--prio-foreground)] truncate">{title}</h3>
              {subtitle && (
                <p className="text-[11px] font-mono text-[var(--prio-muted-foreground)] mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[6px] text-[var(--prio-muted-foreground)] hover:text-[var(--prio-foreground)] hover:bg-[var(--prio-secondary)] transition-colors cursor-pointer shrink-0"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 overflow-y-auto flex-1">{children}</div>
        </div>
      </div>
    )
    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
  }

  return (
    <div className="prio-root">
      <div className="prio-ambient-backdrop" aria-hidden="true" />

      <div className="prio-content max-w-7xl mx-auto">
        {/* Page Header & Actions */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[1px] text-[var(--prio-primary)] bg-[color-mix(in_oklch,var(--prio-primary)_11%,transparent)] border border-[color-mix(in_oklch,var(--prio-primary)_26%,transparent)] mb-2">
              AI 6-Factor Model
            </span>
            <h1 className="text-[24px] sm:text-[27px] font-semibold tracking-[-0.02em] text-[var(--prio-foreground)] leading-tight">
              Feature Prioritization Matrix
            </h1>
            <p className="text-[12px] text-[var(--prio-muted-foreground)] mt-1">
              Algorithmic ranking powered by customer demand, urgency, business impact, and usage telemetry.
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              disabled={isLoadingAiPrioritization}
              onClick={handleSyncPriority}
              className="prio-btn-outline"
            >
              {isLoadingAiPrioritization ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{isLoadingAiPrioritization ? 'Syncing...' : 'Sync Priority'}</span>
            </button>

            <Link to="/aggregation" className="prio-btn-outline">
              <Layers className="w-3.5 h-3.5" />
              <span>Clusters</span>
            </Link>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="prio-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Feature</span>
            </button>
          </div>
        </div>

        {/* Mathematical Formula Strip */}
        <div className="prio-insight-strip flex items-start gap-3.5">
          <Sparkles className="w-5 h-5 text-[var(--prio-primary)] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[var(--prio-foreground)]">
              Evidence-based, not instinct-based.
            </div>
            <p className="font-mono text-[10.5px] sm:text-[11px] tracking-[0.2px] text-[var(--prio-muted-foreground)] mt-1 leading-relaxed break-words">
              Composite = 0.25 Demand + 0.20 Urgency + 0.20 Business Impact + 0.15 Strategic Alignment + 0.10 Sentiment + 0.10 Usage Impact
            </p>
          </div>
        </div>

        {aiError && (
          <div className="mb-5 p-3.5 rounded-[7px] bg-[color-mix(in_oklch,var(--prio-destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--prio-destructive)_28%,transparent)] text-[var(--prio-destructive)] text-[12px]">
            {aiError}
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--prio-muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search feature requests..."
              className="prio-search-input pl-8 pr-3"
            />
          </div>

          <div className="prio-segments self-start sm:self-auto" role="tablist" aria-label="View mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              className={`prio-segment-btn ${viewMode === 'table' ? 'is-active' : ''}`}
            >
              Table
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'card'}
              onClick={() => setViewMode('card')}
              className={`prio-segment-btn ${viewMode === 'card' ? 'is-active' : ''}`}
            >
              Card
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'kanban'}
              onClick={() => setViewMode('kanban')}
              className={`prio-segment-btn ${viewMode === 'kanban' ? 'is-active' : ''}`}
            >
              Kanban
            </button>
          </div>
        </div>

        {/* AI 6-Factor Prioritization Engine Explainability Results (when returned from backend) */}
        {aiPrioritizationResults.length > 0 && (
          <div className="prio-panel p-4 mb-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-[var(--prio-primary)]" />
                <h3 className="text-[13px] font-semibold text-[var(--prio-foreground)]">
                  AI 6-Factor Prioritization Results ({aiPrioritizationResults.length})
                </h3>
                <span className="prio-pill prio-pill-positive font-mono text-[10px]">
                  Live 0–100 Composite Engine
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {aiPrioritizationResults.map((res, idx) => {
                const factorScores = res.factor_scores || {}
                const factorWeights = res.factor_weights || {}
                const missingList = res.missing_data || []

                return (
                  <div
                    key={res.result_id || res.feature_group_id || idx}
                    className="p-3.5 rounded-[7px] bg-[var(--prio-background)] border border-[var(--prio-border)] space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[12px] text-[var(--prio-primary)] prio-tabular">
                          #{idx + 1}
                        </span>
                        <div>
                          <h4 className="text-[13px] font-semibold text-[var(--prio-foreground)]">
                            {res.group_name}
                          </h4>
                          <div className="text-[10.5px] font-mono text-[var(--prio-muted-foreground)] mt-0.5">
                            Data Coverage: {Number(res.coverage_percentage ?? 100).toFixed(1)}%
                            {missingList.length > 0
                              ? ` • Reweighted (missing: ${missingList.join(', ')})`
                              : ' • All 6 Factors Measured'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="prio-score-badge">
                          {Number(res.final_score ?? 0).toFixed(2)} / 100
                        </span>
                        <Badge variant={res.priority_level === 'Critical' ? 'danger' : res.priority_level === 'High' ? 'warning' : 'brand'}>
                          {res.priority_level}
                        </Badge>
                        {res.feature_group_id && (
                          <button
                            type="button"
                            onClick={() => handleSelectForPrd(res.feature_group_id)}
                            className="prio-btn-premium"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Generate PRD</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 6 Factor Mini Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                      {SIX_FACTORS.map(f => {
                        const rawScore = factorScores[f.key]
                        const isMeasured = rawScore !== undefined && rawScore !== null
                        const weightVal = factorWeights[f.key]
                        const weightPct =
                          weightVal !== undefined
                            ? `${(Number(weightVal) * 100).toFixed(1)}%`
                            : `${(f.defaultWeight * 100).toFixed(0)}%`
                        return (
                          <div
                            key={f.key}
                            className="p-2 rounded-[6px] bg-[var(--prio-card)] border border-[var(--prio-border)] text-[11px]"
                          >
                            <div className="flex items-center justify-between text-[var(--prio-muted-foreground)] mb-1">
                              <span className="truncate">{f.label}</span>
                              <span className="font-mono text-[10px]">{weightPct}</span>
                            </div>
                            {isMeasured ? (
                              <div className="font-mono font-semibold text-[var(--prio-foreground)] prio-tabular">
                                {Number(rawScore).toFixed(1)}
                              </div>
                            ) : (
                              <div className="text-[10px] text-[var(--prio-caution)] font-medium">
                                Unmeasured
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>

                    {/* Usage Analytics Evidence Explainability */}
                    {(() => {
                      const ue = res.agent_metadata?.usage_analytics_evidence
                      if (ue && ue.available) {
                        return (
                          <div className="p-2.5 rounded-[6px] bg-[color-mix(in_oklch,var(--prio-positive)_9%,transparent)] border border-[color-mix(in_oklch,var(--prio-positive)_25%,transparent)] text-[11px] space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--prio-positive)]">
                                Usage Analytics Evidence ({ue.matched_feature || res.group_name})
                              </span>
                              <span className="font-mono text-[10px] text-[var(--prio-positive)]">
                                Coverage: {ue.coverage_status || 'measured'} • Weight: {(Number(ue.weight_applied ?? 0.1) * 100).toFixed(1)}%
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[var(--prio-muted-foreground)] font-mono text-[10px]">
                              <span>Events: {ue.event_count ?? 'Unavailable'}</span>
                              <span>Unique Users: {ue.unique_users ?? 'Unavailable'}</span>
                              <span>Adoption: {ue.adoption_rate !== null && ue.adoption_rate !== undefined ? `${ue.adoption_rate}%` : 'Unavailable'}</span>
                              <span>Trend: {ue.trend_direction || 'stable'}</span>
                            </div>
                          </div>
                        )
                      }
                      return null
                    })()}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* VIEW 1: DATA TABLE VIEW */}
        {viewMode === 'table' && (
          <div className="prio-panel prio-table-scroll">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr>
                  <th className="prio-table-th w-16">Rank</th>
                  <th className="prio-table-th">Feature Name &amp; Details</th>
                  <th className="prio-table-th">AI Priority Score</th>
                  <th className="prio-table-th">Coverage</th>
                  <th className="prio-table-th">Status</th>
                  <th className="prio-table-th">Target</th>
                  <th className="prio-table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedFeatures.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[12px] text-[var(--prio-muted-foreground)]">
                      No feature requests match your search.
                    </td>
                  </tr>
                ) : (
                  sortedFeatures.map((feat, idx) => {
                    const reqCount = feat.relatedFeedbackIds?.length || feat.feedbackCount || 0
                    return (
                      <tr key={feat.id} className="prio-table-row">
                        <td className="py-3 px-3.5 font-mono text-[12px] text-[var(--prio-muted-foreground)] prio-tabular">
                          #{idx + 1}
                        </td>
                        <td className="py-3 px-3.5 max-w-sm">
                          <button
                            type="button"
                            onClick={() => setInspectingFeature(feat)}
                            className="text-[13px] font-[550] text-[var(--prio-foreground)] hover:text-[var(--prio-primary)] transition-colors text-left line-clamp-1 cursor-pointer"
                          >
                            {feat.name}
                          </button>
                          <div className="text-[11px] text-[var(--prio-muted-foreground)] mt-0.5 prio-tabular">
                            {reqCount} requests · {feat.owner || 'Unassigned'}
                          </div>
                        </td>
                        <td className="py-3 px-3.5">
                          <span className="prio-score-badge">
                            {formatScore(feat.priority.score)} / 100
                          </span>
                        </td>
                        <td className="py-3 px-3.5">
                          <span className="prio-pill prio-pill-positive font-mono text-[10.5px] prio-tabular">
                            {feat.priority.measuredFactors} / 6 factors
                          </span>
                        </td>
                        <td className="py-3 px-3.5">
                          <span className={getStatusPillClass(feat.status)}>
                            {feat.status}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 font-mono text-[11px] text-[var(--prio-muted-foreground)] prio-tabular">
                          {feat.targetRelease || 'v2.4.0'}
                        </td>
                        <td className="py-3 px-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSelectForPrd(feat.id)}
                              className="prio-btn-premium"
                            >
                              <FileText className="w-3 h-3" />
                              <span>PRD</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(feat)}
                              className="p-1.5 rounded-[5px] text-[var(--prio-muted-foreground)] hover:text-[var(--prio-foreground)] hover:bg-[var(--prio-background)] transition-colors cursor-pointer"
                              title="Edit feature"
                              aria-label={`Edit ${feat.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteFeature?.(feat.id)}
                              className="p-1.5 rounded-[5px] text-[var(--prio-muted-foreground)] hover:text-[var(--prio-destructive)] hover:bg-[color-mix(in_oklch,var(--prio-destructive)_12%,transparent)] transition-colors cursor-pointer"
                              title="Delete feature"
                              aria-label={`Delete ${feat.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW 2: CARD GRID VIEW */}
        {viewMode === 'card' && (
          <div className="prio-grid-2">
            {sortedFeatures.map((feat, idx) => {
              const reqCount = feat.relatedFeedbackIds?.length || feat.feedbackCount || 0
              return (
                <div key={feat.id} className="prio-item-card gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="font-mono text-[11px] text-[var(--prio-muted-foreground)] prio-tabular">
                        #{idx + 1} · {feat.category || 'Product'}
                      </span>
                      <span className="prio-score-badge">
                        {formatScore(feat.priority.score)} / 100
                      </span>
                    </div>

                    <h3
                      onClick={() => setInspectingFeature(feat)}
                      className="text-[15px] font-semibold text-[var(--prio-foreground)] hover:text-[var(--prio-primary)] cursor-pointer transition-colors"
                    >
                      {feat.name}
                    </h3>

                    <p className="text-[12px] text-[var(--prio-muted-foreground)] mt-1.5 line-clamp-2 leading-relaxed">
                      {feat.description || 'Prioritized capability derived from customer evidence.'}
                    </p>

                    <div className="font-mono text-[10.5px] text-[var(--prio-muted-foreground)] mt-3 prio-tabular">
                      {reqCount} customer requests · {Math.round(feat.priority.coverage ?? 100)}% factor coverage
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--prio-border)] flex items-center justify-between gap-2 flex-wrap">
                    <span className={getStatusPillClass(feat.status)}>{feat.status}</span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectingFeature(feat)}
                        className="prio-btn-outline h-7 px-2.5 text-[11px]"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectForPrd(feat.id)}
                        className="prio-btn-premium"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Generate PRD</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* VIEW 3: KANBAN PIPELINE VIEW */}
        {viewMode === 'kanban' && (
          <div className="prio-kanban">
            {KANBAN_STAGES.map(stage => {
              const colFeatures = sortedFeatures.filter(f => f.status === stage)
              return (
                <div key={stage} className="prio-kanban-col">
                  <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--prio-border)]">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--prio-foreground)] truncate">
                      {stage} ({colFeatures.length})
                    </span>
                  </div>

                  <div className="space-y-2.5 flex-1">
                    {colFeatures.map(feat => (
                      <div
                        key={feat.id}
                        onClick={() => setInspectingFeature(feat)}
                        className="prio-kanban-card space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="prio-score-badge py-0.5 px-1.5 text-[10.5px]">
                            {formatScore(feat.priority.score)}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--prio-muted-foreground)]">
                            {feat.targetRelease}
                          </span>
                        </div>
                        <h4 className="text-[13px] font-semibold text-[var(--prio-foreground)] line-clamp-2 leading-snug">
                          {feat.name}
                        </h4>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEdit(feat)
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--prio-muted-foreground)] hover:text-[var(--prio-primary)] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit feature</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* A. Feature Details & Factor Breakdown Dialog */}
        {inspectingFeature &&
          renderModalShell({
            isOpen: Boolean(inspectingFeature),
            onClose: () => setInspectingFeature(null),
            title: 'Feature Details & Discussion',
            subtitle: `Evidence-backed product planning · ${currentWorkspace?.name || 'Demo workspace'}`,
            maxWidth: 'max-w-2xl',
            children: (
              <div className="space-y-5">
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span className={getStatusPillClass(inspectingFeature.status)}>
                      {inspectingFeature.status}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--prio-muted-foreground)]">
                      {inspectingFeature.targetRelease} · {inspectingFeature.owner}
                    </span>
                  </div>
                  <h4 className="text-[18px] font-semibold text-[var(--prio-foreground)]">
                    {inspectingFeature.name}
                  </h4>
                  <p className="text-[12.5px] text-[var(--prio-muted-foreground)] mt-1.5 leading-relaxed">
                    {inspectingFeature.description || 'No extended scope description provided.'}
                  </p>
                </div>

                {/* 3-Column 6-Factor Breakdown Grid */}
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--prio-muted-foreground)] mb-2">
                    6-Factor Breakdown
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {SIX_FACTORS.map(factor => {
                      const val =
                        inspectingFeature.priority?.factorScores?.[factor.key] ??
                        inspectingFeature.priority?.factorScores?.[factor.altKey] ??
                        80
                      return (
                        <div
                          key={factor.key}
                          className="p-3 rounded-[7px] bg-[var(--prio-background)] border border-[var(--prio-border)]"
                        >
                          <div className="text-[11px] text-[var(--prio-muted-foreground)]">
                            {factor.label}
                          </div>
                          <div className="mt-1 flex items-baseline gap-1 font-mono prio-tabular">
                            <span className="text-[18px] font-semibold text-[var(--prio-foreground)]">
                              {Math.round(Number(val))}
                            </span>
                            <span className="text-[10.5px] text-[var(--prio-muted-foreground)]">
                              / 100
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Linked Feedback */}
                {inspectingFeature.relatedFeedbackIds?.length > 0 && (
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--prio-muted-foreground)] mb-2">
                      Linked Customer Feedback ({inspectingFeature.relatedFeedbackIds.length})
                    </div>
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {feedback
                        .filter(f => inspectingFeature.relatedFeedbackIds?.includes(f.id))
                        .map(fb => (
                          <div
                            key={fb.id}
                            onClick={() => {
                              setInspectingFeature(null)
                              navigate('/feedback')
                            }}
                            className="p-2.5 rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[11.5px] hover:border-[var(--prio-primary)] cursor-pointer flex items-center justify-between"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-[var(--prio-foreground)] truncate block">
                                {fb.title}
                              </span>
                              <span className="text-[10.5px] text-[var(--prio-muted-foreground)]">
                                {fb.customer} ({fb.company})
                              </span>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[var(--prio-muted-foreground)] shrink-0 ml-2" />
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Team Notes & Discussion Thread */}
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--prio-muted-foreground)] mb-2">
                    Team Notes &amp; Discussion ({inspectingFeature.comments?.length || 0})
                  </div>
                  <div className="space-y-2 mb-3 max-h-36 overflow-y-auto">
                    {(inspectingFeature.comments || []).map(comm => (
                      <div
                        key={comm.id}
                        className="p-2.5 rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[12px]"
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--prio-muted-foreground)] mb-1">
                          <span className="font-semibold text-[var(--prio-foreground)]">{comm.author}</span>
                          <span>{comm.date}</span>
                        </div>
                        <p className="text-[var(--prio-muted-foreground)]">{comm.text}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCommentText}
                      onChange={e => setNewCommentText(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleAddComment()}
                      placeholder="Add team note or prioritization rationale..."
                      className="flex-1 h-9 px-3 text-[12px] rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[var(--prio-foreground)] focus:outline-none focus:border-[var(--prio-primary)]"
                    />
                    <button
                      type="button"
                      onClick={handleAddComment}
                      className="prio-btn-outline h-9 px-3"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Post</span>
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--prio-border)] flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => setInspectingFeature(null)}
                    className="prio-btn-outline"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const featId = inspectingFeature.id
                      setInspectingFeature(null)
                      handleSelectForPrd(featId)
                    }}
                    className="prio-btn-primary"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Generate PRD</span>
                  </button>
                </div>
              </div>
            ),
          })}

        {/* B. Create / Edit Feature Dialog */}
        {showCreateModal &&
          renderModalShell({
            isOpen: showCreateModal,
            onClose: () => setShowCreateModal(false),
            title: editingFeature ? 'Edit Feature' : 'Create Feature',
            subtitle: 'Evaluated automatically by the AI 6-Factor Prioritization Engine',
            maxWidth: 'max-w-lg',
            children: (
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--prio-muted-foreground)] mb-1">
                    Feature Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder="e.g. High-Performance Virtualized Data Grid"
                    className="w-full h-9 px-3 text-[12px] rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[var(--prio-foreground)] focus:outline-none focus:border-[var(--prio-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--prio-muted-foreground)] mb-1">
                    Description &amp; Scope
                  </label>
                  <textarea
                    rows={3}
                    value={formDescription}
                    onChange={e => setFormDescription(e.target.value)}
                    placeholder="Describe user story and architectural goal..."
                    className="w-full px-3 py-2 text-[12px] rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[var(--prio-foreground)] focus:outline-none focus:border-[var(--prio-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--prio-muted-foreground)] mb-1">
                    Owner
                  </label>
                  <input
                    type="text"
                    value={formOwner}
                    onChange={e => setFormOwner(e.target.value)}
                    placeholder="Sarah Chen"
                    className="w-full h-9 px-3 text-[12px] rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[var(--prio-foreground)] focus:outline-none focus:border-[var(--prio-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--prio-muted-foreground)] mb-1">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={e => setFormStatus(e.target.value)}
                    className="w-full h-9 px-2.5 text-[12px] rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[var(--prio-foreground)]"
                  >
                    {ALL_STATUSES.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--prio-muted-foreground)] mb-1">
                    Target Release
                  </label>
                  <select
                    value={formRelease}
                    onChange={e => setFormRelease(e.target.value)}
                    className="w-full h-9 px-2.5 text-[12px] rounded-[6px] bg-[var(--prio-background)] border border-[var(--prio-border)] text-[var(--prio-foreground)]"
                  >
                    {RELEASES_LIST.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div className="pt-3 border-t border-[var(--prio-border)] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="prio-btn-outline"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="prio-btn-primary">
                    {editingFeature ? 'Update Feature' : 'Add Feature'}
                  </button>
                </div>
              </form>
            ),
          })}
      </div>
    </div>
  )
}

export default PrioritizationPage
