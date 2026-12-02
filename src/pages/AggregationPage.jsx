import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useWorkspace } from '../context/WorkspaceContext'
import {
  Layers,
  Sparkles,
  GitMerge,
  CheckCircle2,
  AlertTriangle,
  Search,
  RefreshCw,
  Loader2,
  X,
  ArrowUpRight,
} from 'lucide-react'
import { EmptyState, LoadingState } from '../components/common'
import { aggregationService } from '../services/api/aggregationService'
import { isBackendConfigured } from '../services/api/apiClient'
import './aggregation.css'

const isValidObjectId = (id) => typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id)

export function AggregationPage() {
  const { feedback, features, addFeature, addToast, updateFeedback } = useApp()
  const { currentWorkspace } = useWorkspace()

  const rootRef = useRef(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)
  const [locallyPromotedIds, setLocallyPromotedIds] = useState([])

  // Modals & Panels
  const [mergeModalSource, setMergeModalSource] = useState(null)
  const [selectedMergeTargetId, setSelectedMergeTargetId] = useState('')
  const [isMerging, setIsMerging] = useState(false)

  // Feedback inspection modal
  const [inspectingGroup, setInspectingGroup] = useState(null)
  const [inspectingFeedback, setInspectingFeedback] = useState([])
  const [isLoadingFeedback, setIsLoadingFeedback] = useState(false)

  // Duplicate detection modal
  const [showDuplicateModal, setShowDuplicateModal] = useState(false)
  const [isDetectingDuplicates, setIsDetectingDuplicates] = useState(false)
  const [duplicateResults, setDuplicateResults] = useState([])
  const [duplicateError, setDuplicateError] = useState(null)

  // Backend state
  const [backendGroups, setBackendGroups] = useState(null)
  const [isLoadingBackend, setIsLoadingBackend] = useState(false)
  const [backendError, setBackendError] = useState(null)
  const [isClustering, setIsClustering] = useState(false)
  const [clusteringError, setClusteringError] = useState(null)

  const isLiveBackend = isBackendConfigured() && isValidObjectId(currentWorkspace?.id)

  const handleCursorMove = (e) => {
    if (!rootRef.current) return
    rootRef.current.style.setProperty('--agg-mx', `${e.clientX}px`)
    rootRef.current.style.setProperty('--agg-my', `${e.clientY}px`)
  }

  // Fetch groups from backend on mount or workspace change
  const loadGroups = useCallback(async () => {
    if (!currentWorkspace?.id || !isValidObjectId(currentWorkspace.id) || !isBackendConfigured()) {
      setIsLoadingBackend(false)
      return
    }
    setIsLoadingBackend(true)
    setBackendError(null)
    try {
      const res = await aggregationService.getFeatureGroups(currentWorkspace.id)
      setBackendGroups(res || [])
    } catch (err) {
      console.warn('Could not fetch backend groups:', err)
      setBackendError(err?.message || 'Failed to retrieve feature groups from backend.')
    } finally {
      setIsLoadingBackend(false)
    }
  }, [currentWorkspace?.id])

  useEffect(() => {
    setBackendGroups(null)
    setInspectingGroup(null)
    setMergeModalSource(null)
    loadGroups()
  }, [currentWorkspace?.id, loadGroups])

  // Run AI Grouping
  const handleRunAIGrouping = async () => {
    if (!isLiveBackend) {
      setRefreshTick(t => t + 1)
      addToast('Demo groups refreshed from customer feedback', 'success')
      return
    }

    setIsClustering(true)
    setClusteringError(null)

    try {
      const res = await aggregationService.groupFeatures({
        workspaceId: currentWorkspace.id,
        forceRegroup: true,
      })

      const groups = res?.groups || res?.feature_groups || []
      setBackendGroups(groups)
      const count = res?.total_feedback_analyzed ?? res?.groups_created ?? groups.length
      addToast(
        `AI successfully clustered ${count} feedback items into ${groups.length} feature groups!`,
        'success'
      )
    } catch (err) {
      const msg = err?.message || 'Feature Intelligence grouping failed.'
      setClusteringError(msg)
      addToast(msg, 'error')
    } finally {
      setIsClustering(false)
    }
  }

  // Open Inspect Feature Cluster modal
  const handleOpenGroupDetail = async (group) => {
    setInspectingGroup(group)
    setInspectingFeedback([])
    setIsLoadingFeedback(true)

    if (group.feedbackItems && group.feedbackItems.length > 0 && group.feedbackItems[0].title) {
      setInspectingFeedback(group.feedbackItems)
      setIsLoadingFeedback(false)
      return
    }

    if (!isLiveBackend) {
      const localMatched = feedback.filter(f =>
        group.relatedFeedbackIds?.includes(String(f.id)) ||
        f.category === group.category
      )
      setInspectingFeedback(localMatched)
      setIsLoadingFeedback(false)
      return
    }

    try {
      const items = await aggregationService.getGroupFeedback(group.id, currentWorkspace?.id)
      if (items && items.length > 0) {
        setInspectingFeedback(items)
      } else {
        const localMatched = feedback.filter(f => group.relatedFeedbackIds?.includes(String(f.id)))
        setInspectingFeedback(localMatched)
      }
    } catch (err) {
      console.warn('Could not fetch detailed feedback items:', err)
      const localMatched = feedback.filter(f => group.relatedFeedbackIds?.includes(String(f.id)))
      setInspectingFeedback(localMatched)
    } finally {
      setIsLoadingFeedback(false)
    }
  }

  // Run Duplicate Detection
  const handleRunDuplicateDetection = async () => {
    setShowDuplicateModal(true)
    setDuplicateError(null)

    if (!isLiveBackend) {
      setIsDetectingDuplicates(false)
      setDuplicateResults([
        {
          duplicate_type: 'Semantic Overlap',
          confidence: 0.91,
          similarity_explanation:
            'Flags overlap between Custom reporting & exports and Analytics dashboard, recommending linked requirements.',
          recommendation:
            'Link export pipeline requirements to the shared Analytics dashboard epic to avoid duplicate engineering work.',
        },
      ])
      return
    }

    setIsDetectingDuplicates(true)
    setDuplicateResults([])

    try {
      const res = await aggregationService.detectDuplicates({
        workspaceId: currentWorkspace.id,
      })
      setDuplicateResults(res?.results || [])
      addToast(
        `Analyzed ${res?.total_evaluated || 0} items; found ${res?.duplicates_found || 0} duplicate relationships`,
        'info'
      )
    } catch (err) {
      const msg = err?.message || 'Failed to run duplicate detection.'
      setDuplicateError(msg)
      addToast(msg, 'error')
    } finally {
      setIsDetectingDuplicates(false)
    }
  }

  // Merge Action
  const handleMergeConfirm = async () => {
    if (!mergeModalSource || !selectedMergeTargetId || !currentWorkspace?.id) return
    setIsMerging(true)
    try {
      const res = await aggregationService.mergeGroups(
        mergeModalSource.id,
        selectedMergeTargetId,
        currentWorkspace.id
      )
      addToast(res.message || 'Successfully merged feature groups', 'success')
      setMergeModalSource(null)
      setSelectedMergeTargetId('')
      await loadGroups()
    } catch (err) {
      addToast(err?.message || 'Failed to merge feature groups', 'error')
    } finally {
      setIsMerging(false)
    }
  }

  const isGroupPromoted = useCallback(
    (group) => {
      if (!group) return false
      if (group.isPromoted || locallyPromotedIds.includes(String(group.id))) return true
      return features.some(
        f =>
          (group.promotedFeatureId && String(f.id) === String(group.promotedFeatureId)) ||
          f.name?.toLowerCase() === group.title?.toLowerCase()
      )
    },
    [features, locallyPromotedIds]
  )

  // Promote / Approve group into Prioritization
  const handlePromoteToFeature = (group) => {
    if (isGroupPromoted(group)) {
      addToast(`"${group.title}" is already in the prioritization pipeline`, 'info')
      return
    }

    const urgency = group.sentimentDistribution?.Negative > 0 ? 8 : 6
    const demand = Math.min(10, Math.max(3, (group.count || 1) * 2))
    const customerImpact = (group.count || 1) >= 3 ? 8 : 6
    const businessValue = 7

    const created = addFeature({
      name: group.title,
      workspaceId: currentWorkspace?.id,
      description:
        group.description ||
        `Aggregated feature request derived from ${group.count} customer feedback submissions. Primary focus: ${group.primaryTag}.`,
      customerImpact,
      urgency,
      demand,
      businessValue,
      status: 'Evaluating',
      owner: 'Alex Rivera',
      targetRelease: 'v2.5.0',
      relatedFeedbackIds: group.relatedFeedbackIds || (group.feedbackItems || []).map(f => f.id),
      featureGroupId: group.id,
    })

    ;(group.relatedFeedbackIds || []).forEach(fid => {
      updateFeedback(fid, { linkedFeatureId: created.id })
    })

    setLocallyPromotedIds(prev => [...prev, String(group.id)])
    addToast(`Approved and promoted "${group.title}" to Feature Prioritization!`, 'success')
  }

  // Fallback initial groups from local data
  const initialLocalGroups = useMemo(() => {
    void refreshTick
    return aggregationService.generateAggregatedGroups(feedback, features)
  }, [feedback, features, refreshTick])

  const activeGroups = useMemo(() => {
    if (isLiveBackend) {
      return backendGroups !== null ? backendGroups : []
    }
    return initialLocalGroups
  }, [isLiveBackend, backendGroups, initialLocalGroups])

  const totalSignals = useMemo(() => {
    const groupSum = activeGroups.reduce((acc, g) => acc + (Number(g.count) || 0), 0)
    return groupSum > 0 ? groupSum : feedback.length
  }, [activeGroups, feedback.length])

  const filteredGroups = useMemo(() => {
    return activeGroups.filter(grp => {
      if (searchTerm) {
        const q = searchTerm.toLowerCase()
        const matchTitle = grp.title?.toLowerCase().includes(q)
        const matchCat = grp.category?.toLowerCase().includes(q)
        const matchTag = grp.primaryTag?.toLowerCase().includes(q)
        const matchDesc = grp.description?.toLowerCase().includes(q)
        if (!matchTitle && !matchCat && !matchTag && !matchDesc) return false
      }
      return true
    })
  }, [activeGroups, searchTerm])

  const renderModalShell = ({ isOpen, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) => {
    if (!isOpen) return null
    const modalContent = (
      <div
        className="agg-modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-3 sm:p-6 sm:pt-20 sm:pb-6 bg-black/65 backdrop-blur-md"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
      >
        <div
          className={`agg-modal-panel w-full ${maxWidth} max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-6.5rem)] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-[8px]`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--agg-border)] shrink-0">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[var(--agg-foreground)] truncate">{title}</h3>
              {subtitle && (
                <p className="text-[11px] font-mono text-[var(--agg-muted-foreground)] mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[6px] text-[var(--agg-muted-foreground)] hover:text-[var(--agg-foreground)] hover:bg-[var(--agg-secondary)] transition-colors cursor-pointer shrink-0"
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
    <div ref={rootRef} onMouseMove={handleCursorMove} className="agg-root">
      <div className="agg-ambient-backdrop" aria-hidden="true" />
      <div className="agg-cursor-spotlight" aria-hidden="true" />

      <div className="agg-content space-y-5 max-w-7xl mx-auto">
        {/* Top Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[1.2px] text-[var(--agg-muted-foreground)] mb-1">
              PRODUCT INTELLIGENCE WORKSPACE
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-[24px] sm:text-[27px] font-semibold tracking-[-0.02em] text-[var(--agg-foreground)] leading-tight">
                Feature Request Aggregation
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium text-[var(--agg-primary)] bg-[color-mix(in_oklch,var(--agg-primary)_12%,transparent)] border border-[color-mix(in_oklch,var(--agg-primary)_28%,transparent)]">
                Cluster Pipeline
              </span>
            </div>
            <p className="text-[12px] text-[var(--agg-muted-foreground)] mt-1">
              Turn scattered customer signals into clear feature opportunities.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleRunDuplicateDetection}
              className="agg-btn-outline"
              title="Scan for duplicate or overlapping customer requests"
            >
              <span>Detect Duplicates</span>
            </button>

            <button
              type="button"
              disabled={isClustering}
              onClick={handleRunAIGrouping}
              className="agg-btn-primary"
            >
              {isClustering ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isClustering ? 'Clustering...' : 'Run AI Grouping'}</span>
            </button>

            <Link to="/prioritization" className="agg-btn-outline">
              <span>Prioritization Matrix</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Status Strip */}
        <div className="agg-status-strip flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11.5px]">
            {isLiveBackend ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[var(--agg-positive)] animate-pulse shrink-0" />
                <span className="font-medium text-[var(--agg-positive)]">Live Workspace Pipeline</span>
                <span className="text-[var(--agg-muted-foreground)]">
                  · {currentWorkspace?.name || currentWorkspace?.id}
                </span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-[var(--agg-caution)] animate-pulse shrink-0" />
                <span className="font-medium text-[var(--agg-caution)]">Demo Simulation Mode</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-[var(--agg-muted-foreground)] agg-tabular">
              {activeGroups.length} feature groups · {totalSignals} customer signals
            </span>
            {isLiveBackend && (
              <button
                type="button"
                onClick={loadGroups}
                disabled={isLoadingBackend}
                className="p-1 rounded-[5px] text-[var(--agg-muted-foreground)] hover:text-[var(--agg-foreground)] hover:bg-[var(--agg-secondary)] cursor-pointer transition-colors"
                title="Refresh feature groups"
                aria-label="Refresh feature groups"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBackend ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {clusteringError && (
          <div className="p-3.5 rounded-[7px] bg-[color-mix(in_oklch,var(--agg-destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--agg-destructive)_28%,transparent)] text-[var(--agg-destructive)] text-[12px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{clusteringError}</span>
            </div>
            <button type="button" onClick={() => setClusteringError(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {backendError && (
          <div className="p-3.5 rounded-[7px] bg-[color-mix(in_oklch,var(--agg-caution)_10%,transparent)] border border-[color-mix(in_oklch,var(--agg-caution)_28%,transparent)] text-[var(--agg-caution)] text-[12px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{backendError}</span>
            </div>
            <button type="button" onClick={loadGroups} className="agg-btn-outline text-[11px]">
              Retry
            </button>
          </div>
        )}

        {/* Search Toolbar */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--agg-muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search feature groups..."
            className="agg-search-input pl-9 pr-3"
          />
        </div>

        {/* 3-Column Feature Cluster Grid */}
        {isLoadingBackend && backendGroups === null ? (
          <LoadingState message="Loading feature groups from workspace..." />
        ) : filteredGroups.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={searchTerm ? 'No matching feature groups' : 'No feature groups created yet'}
            description={
              searchTerm
                ? 'Try adjusting your search terms.'
                : 'Run AI Grouping to cluster customer feedback into actionable feature opportunities.'
            }
            actionLabel={!searchTerm ? 'Run AI Grouping' : 'Clear Search'}
            onAction={!searchTerm ? handleRunAIGrouping : () => setSearchTerm('')}
          />
        ) : (
          <div className="agg-grid-3">
            {filteredGroups.map(group => {
              const promoted = isGroupPromoted(group)
              const customerCount = group.uniqueCustomers || group.count || 0
              const hasFriction =
                (group.sentimentDistribution?.Negative || 0) > 0 ||
                (group.painPoints && group.painPoints.length > 0)
              const painQuote = group.painPoints?.[0] || group.excerpts?.[0]?.snippet

              return (
                <div key={group.id} className="agg-item-card">
                  <div>
                    {/* Top Badge Header */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium text-[var(--agg-primary)] bg-[color-mix(in_oklch,var(--agg-primary)_12%,transparent)] border border-[color-mix(in_oklch,var(--agg-primary)_22%,transparent)]">
                        {group.category || 'Feature Requests'}
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] font-mono text-[10px] font-medium text-[var(--agg-electric)] bg-[color-mix(in_oklch,var(--agg-electric)_11%,transparent)] border border-[color-mix(in_oklch,var(--agg-electric)_22%,transparent)]">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{isLiveBackend && group.isAIGenerated ? 'AI · Live' : 'AI · Demo'}</span>
                      </span>
                    </div>

                    {/* Feature Title & Synthesis Body */}
                    <h3
                      onClick={() => handleOpenGroupDetail(group)}
                      className="agg-card-title cursor-pointer hover:text-[var(--agg-primary)] transition-colors"
                    >
                      {group.title}
                    </h3>

                    <p className="agg-card-body mt-1.5 line-clamp-3">
                      {group.description ||
                        `Synthesized feature opportunity from ${group.count || 0} customer feedback signals.`}
                    </p>

                    {/* Signal Metrics Strip */}
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[5px] font-mono text-[10.5px] text-[var(--agg-foreground)] bg-[var(--agg-secondary)] border border-[var(--agg-border)] agg-tabular">
                        {customerCount} {customerCount === 1 ? 'customer' : 'customers'}
                      </span>
                      {hasFriction && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium text-[var(--agg-destructive)] bg-[color-mix(in_oklch,var(--agg-destructive)_11%,transparent)] border border-[color-mix(in_oklch,var(--agg-destructive)_22%,transparent)]">
                          Customer friction
                        </span>
                      )}
                    </div>

                    {/* Callout Quote Box */}
                    {painQuote && (
                      <div className="agg-pain-callout mt-3.5">
                        <div className="agg-pain-eyebrow mb-0.5">Top customer pain point</div>
                        <p className="text-[11px] text-[var(--agg-muted-foreground)] leading-relaxed line-clamp-2 italic">
                          &ldquo;{painQuote}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Card Footer Divider & Actions */}
                  <div className="agg-card-footer">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenGroupDetail(group)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11.5px] font-medium text-[var(--agg-muted-foreground)] hover:text-[var(--agg-foreground)] hover:bg-[var(--agg-secondary)] transition-colors cursor-pointer"
                      >
                        <span>Inspect</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>

                      {isLiveBackend && activeGroups.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setMergeModalSource(group)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11.5px] font-medium text-[var(--agg-muted-foreground)] hover:text-[var(--agg-foreground)] hover:bg-[var(--agg-secondary)] transition-colors cursor-pointer"
                          title="Merge with another group"
                        >
                          <GitMerge className="w-3 h-3" />
                          <span>Merge</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={promoted}
                      onClick={() => handlePromoteToFeature(group)}
                      className={`agg-promote-btn ${promoted ? 'is-promoted' : ''}`}
                    >
                      {promoted ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--agg-positive)]" />
                          <span>Promoted</span>
                        </>
                      ) : (
                        <span>Approve for Prioritization</span>
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* B. Inspect Feature Cluster Modal */}
        {inspectingGroup &&
          renderModalShell({
            isOpen: Boolean(inspectingGroup),
            onClose: () => setInspectingGroup(null),
            title: inspectingGroup.title,
            subtitle: `${inspectingGroup.category || 'Feature Requests'} · Confidence ${
              inspectingGroup.groupingConfidence
                ? Math.round(inspectingGroup.groupingConfidence * 100)
                : 94
            }%`,
            maxWidth: 'max-w-2xl',
            children: (
              <div className="space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-[5px] text-[11px] font-medium text-[var(--agg-primary)] bg-[color-mix(in_oklch,var(--agg-primary)_12%,transparent)] border border-[color-mix(in_oklch,var(--agg-primary)_25%,transparent)]">
                    {inspectingGroup.category} · Confidence{' '}
                    {inspectingGroup.groupingConfidence
                      ? Math.round(inspectingGroup.groupingConfidence * 100)
                      : 94}
                    %
                  </span>
                  <span className="font-mono text-[11px] text-[var(--agg-muted-foreground)] agg-tabular">
                    {inspectingGroup.count} signals · {inspectingGroup.uniqueCustomers || 1} customers
                  </span>
                </div>

                <p className="text-[12.5px] text-[var(--agg-foreground)] leading-relaxed p-3.5 rounded-[7px] bg-[var(--agg-background)] border border-[var(--agg-border)]">
                  {inspectingGroup.description ||
                    inspectingGroup.featureSummary ||
                    'Consolidated AI feature synthesis from grouped customer signals.'}
                </p>

                <div>
                  <h4 className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--agg-muted-foreground)] mb-2">
                    Supporting customer evidence
                  </h4>

                  {isLoadingFeedback ? (
                    <div className="py-6 text-center text-[12px] text-[var(--agg-muted-foreground)] flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--agg-primary)]" />
                      <span>Loading supporting feedback records...</span>
                    </div>
                  ) : inspectingFeedback.length > 0 ? (
                    <div className="space-y-2.5">
                      {inspectingFeedback.map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="p-3 rounded-[7px] bg-[var(--agg-background)] border border-[var(--agg-border)] space-y-1.5"
                        >
                          <p className="text-[12px] text-[var(--agg-foreground)] leading-relaxed italic">
                            &ldquo;{item.description || item.title}&rdquo;
                          </p>
                          <div className="font-mono text-[10.5px] text-[var(--agg-muted-foreground)]">
                            {item.customer || item.customer_name || 'Customer'} ·{' '}
                            {item.company || item.company_name || 'Organization'}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : inspectingGroup.excerpts && inspectingGroup.excerpts.length > 0 ? (
                    <div className="space-y-2.5">
                      {inspectingGroup.excerpts.map((ex, idx) => (
                        <div
                          key={ex.id || idx}
                          className="p-3 rounded-[7px] bg-[var(--agg-background)] border border-[var(--agg-border)] space-y-1.5"
                        >
                          <p className="text-[12px] text-[var(--agg-foreground)] leading-relaxed italic">
                            &ldquo;{ex.snippet}&rdquo;
                          </p>
                          <div className="font-mono text-[10.5px] text-[var(--agg-muted-foreground)]">
                            {ex.customer} · {ex.company}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12px] text-[var(--agg-muted-foreground)] italic">
                      No supporting customer quotes available for this cluster.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--agg-border)]">
                  <button
                    type="button"
                    onClick={() => setInspectingGroup(null)}
                    className="agg-btn-outline"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={isGroupPromoted(inspectingGroup)}
                    onClick={() => {
                      handlePromoteToFeature(inspectingGroup)
                      setInspectingGroup(null)
                    }}
                    className={`agg-promote-btn ${isGroupPromoted(inspectingGroup) ? 'is-promoted' : ''}`}
                  >
                    {isGroupPromoted(inspectingGroup) ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--agg-positive)]" />
                        <span>Promoted</span>
                      </>
                    ) : (
                      <span>Approve for Prioritization</span>
                    )}
                  </button>
                </div>
              </div>
            ),
          })}

        {/* Merge Groups Modal (Live Backend) */}
        {mergeModalSource &&
          renderModalShell({
            isOpen: Boolean(mergeModalSource),
            onClose: () => setMergeModalSource(null),
            title: `Merge: "${mergeModalSource.title}"`,
            subtitle: 'Combine feedback records into another aggregated feature group',
            maxWidth: 'max-w-md',
            children: (
              <div className="space-y-4">
                <p className="text-[12px] text-[var(--agg-muted-foreground)]">
                  All {mergeModalSource.count} feedback submissions from this group will be repointed to the selected destination group.
                </p>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--agg-muted-foreground)] mb-1.5">
                    Destination Feature Group
                  </label>
                  <select
                    value={selectedMergeTargetId}
                    onChange={e => setSelectedMergeTargetId(e.target.value)}
                    className="w-full h-9 px-3 text-[12px] rounded-[6px] bg-[var(--agg-background)] border border-[var(--agg-border)] text-[var(--agg-foreground)]"
                  >
                    <option value="">-- Choose destination group --</option>
                    {activeGroups
                      .filter(g => g.id !== mergeModalSource.id && g.status !== 'merged')
                      .map(g => (
                        <option key={g.id} value={g.id}>
                          {g.title} ({g.count} feedback items)
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[var(--agg-border)]">
                  <button
                    type="button"
                    disabled={isMerging}
                    onClick={() => setMergeModalSource(null)}
                    className="agg-btn-outline"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!selectedMergeTargetId || isMerging}
                    onClick={handleMergeConfirm}
                    className="agg-btn-primary"
                  >
                    {isMerging ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitMerge className="w-3.5 h-3.5" />}
                    <span>{isMerging ? 'Merging...' : 'Confirm Merge'}</span>
                  </button>
                </div>
              </div>
            ),
          })}

        {/* A. Detect Duplicates Modal */}
        {showDuplicateModal &&
          renderModalShell({
            isOpen: showDuplicateModal,
            onClose: () => setShowDuplicateModal(false),
            title: 'Duplicate & Overlapping Request Detection',
            subtitle: isLiveBackend
              ? 'Semantic grouping · Grounded workspace signals'
              : 'Demo semantic grouping · Grounded customer signals',
            maxWidth: 'max-w-xl',
            children: (
              <div className="space-y-4">
                {isDetectingDuplicates ? (
                  <div className="py-10 text-center text-[12px] text-[var(--agg-muted-foreground)] space-y-2">
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--agg-primary)] mx-auto" />
                    <p className="font-medium text-[var(--agg-foreground)]">
                      Scanning workspace feedback for duplicate relationships...
                    </p>
                  </div>
                ) : duplicateError ? (
                  <div className="p-3 rounded-[6px] bg-[color-mix(in_oklch,var(--agg-destructive)_12%,transparent)] border border-[color-mix(in_oklch,var(--agg-destructive)_28%,transparent)] text-[12px] text-[var(--agg-destructive)]">
                    {duplicateError}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-[11px] font-medium text-[var(--agg-positive)] bg-[color-mix(in_oklch,var(--agg-positive)_12%,transparent)] border border-[color-mix(in_oklch,var(--agg-positive)_25%,transparent)]">
                      ✓ Scan complete
                    </span>

                    {duplicateResults.length === 0 ? (
                      <p className="text-[12.5px] text-[var(--agg-muted-foreground)] leading-relaxed">
                        All evaluated feedback requests represent distinct capabilities with no overlapping requirements.
                      </p>
                    ) : (
                      duplicateResults.map((dup, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-[7px] bg-[var(--agg-background)] border border-[var(--agg-border)] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--agg-caution)]">
                              {dup.duplicate_type || dup.duplicateType || 'Overlap Detected'}
                            </span>
                            {dup.confidence && (
                              <span className="font-mono text-[10px] text-[var(--agg-muted-foreground)] agg-tabular">
                                Confidence {Math.round(dup.confidence * 100)}%
                              </span>
                            )}
                          </div>
                          <p className="text-[12.5px] text-[var(--agg-foreground)] leading-relaxed">
                            {dup.similarity_explanation || dup.similarityExplanation}
                          </p>
                          {dup.recommendation && (
                            <p className="text-[11.5px] text-[var(--agg-muted-foreground)]">
                              {dup.recommendation}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                <div className="flex justify-end pt-3 border-t border-[var(--agg-border)]">
                  <button
                    type="button"
                    onClick={() => setShowDuplicateModal(false)}
                    className="agg-btn-primary"
                  >
                    Done
                  </button>
                </div>
              </div>
            ),
          })}
      </div>
    </div>
  )
}

export default AggregationPage
