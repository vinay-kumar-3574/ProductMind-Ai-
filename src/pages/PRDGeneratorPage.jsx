import React, { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import {
  FileText,
  Plus,
  Sparkles,
  Download,
  Copy,
  Printer,
  Save,
  CheckCircle2,
  Trash2,
  Edit2,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Layers,
  Link as LinkIcon,
  Brain,
  Loader2,
  Check,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Lock,
  RefreshCw,
  MessageSquare,
  ShieldCheck,
  ListChecks,
  Calendar,
} from 'lucide-react'
import { Card, Badge, Button, Modal } from '../components/common'
import { prdService, normalizePlanSections } from '../services/api/prdService'
import { aggregationService } from '../services/api/aggregationService'
import { prioritizationService } from '../services/api/prioritizationService'
import { useWorkspace } from '../context/WorkspaceContext'
import PRDValidationPanel from '../components/planning/validation/PRDValidationPanel'
import UserStoryStudio from '../components/planning/UserStoryStudio'
import {
  parseTextToStories,
  formatStoriesToText,
  formatCriteriaToText,
} from '../components/planning/storyHelpers'
import './prd.css'

export function PRDGeneratorPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const targetFeatureId = searchParams.get('featureId') || location.state?.featureId

  const {
    features,
    feedback,
    addToast,
  } = useApp()
  const { currentWorkspace } = useWorkspace()

  // Authoritative MongoDB Atlas PRD list & selection
  const [plans, setPlans] = useState([])
  const [isLoadingPlans, setIsLoadingPlans] = useState(true)
  const [plansError, setPlansError] = useState(null)
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [activePlan, setActivePlan] = useState(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)

  // Draft editing state
  const [editableSections, setEditableSections] = useState({})
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [conflictError, setConflictError] = useState(null)

  // Structured User Stories state
  const [structuredStories, setStructuredStories] = useState([])
  const [isSavingStories, setIsSavingStories] = useState(false)

  // Section regeneration state
  const [isRegeneratingSection, setIsRegeneratingSection] = useState(null)
  const [regenerateModal, setRegenerateModal] = useState(null) // { sectionKey, title }
  const [customInstructions, setCustomInstructions] = useState('')

  // Human Review state
  const [isReviewing, setIsReviewing] = useState(false)
  const [confirmApproveModal, setConfirmApproveModal] = useState(false)
  const [rejectModal, setRejectModal] = useState(false)
  const [reviewNotes, setReviewNotes] = useState('')

  // PRD Quality & Validation state
  const [validationResult, setValidationResult] = useState(null)
  const [isValidating, setIsValidating] = useState(false)
  const [showValidationPanel, setShowValidationPanel] = useState(false)
  const [unresolvedWarningModal, setUnresolvedWarningModal] = useState(null)

  // Available workspace features state
  const [availableFeatures, setAvailableFeatures] = useState([])
  const [isLoadingFeatures, setIsLoadingFeatures] = useState(false)
  const [featuresError, setFeaturesError] = useState(null)
  const [isGeneratingStoriesAI, setIsGeneratingStoriesAI] = useState(false)

  // Generation Modal state
  const [showNewModal, setShowNewModal] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationError, setGenerationError] = useState(null)
  const [generationStatusMessage, setGenerationStatusMessage] = useState(null)
  const [selectedFeatureId, setSelectedFeatureId] = useState(() => targetFeatureId || '')
  const [customTitle, setCustomTitle] = useState('')

  // 13 canonical sections configuration
  const sectionsConfig = [
    { key: 'overview', title: '1. Overview' },
    { key: 'problemStatement', title: '2. Problem Statement' },
    { key: 'targetUsers', title: '3. Target Users' },
    { key: 'customerPainPoints', title: '4. Customer Pain Points' },
    { key: 'proposedSolution', title: '5. Proposed Solution' },
    { key: 'goalsAndSuccessMetrics', title: '6. Goals and Success Metrics' },
    { key: 'functionalRequirements', title: '7. Functional Requirements' },
    { key: 'nonFunctionalRequirements', title: '8. Non-Functional Requirements' },
    { key: 'userStories', title: '9. User Stories' },
    { key: 'acceptanceCriteria', title: '10. Acceptance Criteria' },
    { key: 'dependenciesAndConstraints', title: '11. Dependencies and Constraints' },
    { key: 'risksAndMitigations', title: '12. Risks and Mitigations' },
    { key: 'releasePlan', title: '13. Release Plan' },
  ]

  // Approval protection status
  const normalizedStatus = String(activePlan?.status || 'draft').toLowerCase().replace(/[\s-]+/g, '_')
  const isApproved = normalizedStatus === 'approved'
  const isPendingReview = normalizedStatus === 'pending_review' || normalizedStatus === 'in_review'
  const isRejected = normalizedStatus === 'rejected' || normalizedStatus === 'changes_requested'
  const isDraft = normalizedStatus === 'draft' || (!isApproved && !isPendingReview && !isRejected)

  // Extract structured stories from a plan document
  const extractStories = useCallback((plan) => {
    if (!plan) return []
    if (Array.isArray(plan.user_stories) && plan.user_stories.length > 0) {
      return plan.user_stories
    }
    if (Array.isArray(plan.userStories) && plan.userStories.length > 0) {
      return plan.userStories
    }
    return parseTextToStories(plan.sections?.userStories, plan.sections?.acceptanceCriteria)
  }, [])

  // Synchronize text sections whenever structured stories are updated
  const syncSectionsFromStories = useCallback((stories) => {
    const textStories = formatStoriesToText(stories)
    const textAC = formatCriteriaToText(stories)
    setEditableSections(prev => ({
      ...prev,
      userStories: textStories,
      acceptanceCriteria: textAC,
    }))
  }, [])

  // Fetch plans from MongoDB Atlas with workspace switch and stale response protection
  const loadWorkspacePlans = useCallback(async (preferredPlanId = null) => {
    const wsId = currentWorkspace?.id
    if (!wsId) {
      setPlans([])
      setActivePlan(null)
      setStructuredStories([])
      setEditableSections({})
      setIsLoadingPlans(false)
      setPlansError(null)
      return
    }

    setIsLoadingPlans(true)
    setPlansError(null)
    setConflictError(null)
    setSaveError(null)

    try {
      const docs = await prdService.listProductPlans(wsId)
      setPlans(docs)

      if (docs.length > 0) {
        let target = null
        if (preferredPlanId) {
          target = docs.find(p => p.id === preferredPlanId || p.planning_id === preferredPlanId)
        }
        if (!target && targetFeatureId) {
          target = docs.find(p => p.featureId === targetFeatureId || p.feature_group_id === targetFeatureId)
        }
        if (!target && selectedPlanId) {
          target = docs.find(p => p.id === selectedPlanId || p.planning_id === selectedPlanId)
        }
        if (!target) {
          target = docs[0]
        }
        setSelectedPlanId(target.id)
        setActivePlan(target)
        setStructuredStories(extractStories(target))
        setEditableSections(target.sections || {})
        setIsEditing(false)
      } else {
        setSelectedPlanId(null)
        setActivePlan(null)
        setStructuredStories([])
        setEditableSections({})
        setIsEditing(false)
      }
    } catch (err) {
      setPlansError(err.message || 'Failed to load product plans from MongoDB Atlas.')
      setPlans([])
      setActivePlan(null)
      setStructuredStories([])
      setEditableSections({})
    } finally {
      setIsLoadingPlans(false)
    }
  }, [currentWorkspace?.id, targetFeatureId, selectedPlanId, extractStories])

  // Fetch available feature requests and prioritization scores for PRD generation
  const loadAvailableFeatures = useCallback(async (wsId) => {
    if (!wsId) {
      setAvailableFeatures([])
      return
    }
    setIsLoadingFeatures(true)
    setFeaturesError(null)
    try {
      const [groups, prioResults] = await Promise.all([
        aggregationService.getFeatureGroups(wsId).catch(err => {
          console.warn('Failed to load feature groups:', err)
          return []
        }),
        prioritizationService.getPrioritizationResults(wsId).catch(err => {
          console.warn('Failed to load prioritization results:', err)
          return []
        }),
      ])

      const prioMap = new Map()
      if (Array.isArray(prioResults)) {
        prioResults.forEach(p => {
          const fid = String(p.feature_group_id || p.featureGroupId || p.id || '')
          if (fid) {
            prioMap.set(fid, p)
          }
        })
      }

      let merged = []
      if (Array.isArray(groups) && groups.length > 0) {
        merged = groups.map(g => {
          const gid = String(g.id || g.feature_group_id || '')
          const prio = prioMap.get(gid)
          const score = prio?.score ?? prio?.priority_score ?? g.priority_score ?? g.score ?? null
          const tier = prio?.tier ?? prio?.priority_tier ?? g.priority_tier ?? 'Unscored'
          return {
            id: gid,
            name: g.title || g.name || g.group_name || 'Untitled Feature Request',
            title: g.title || g.name || g.group_name || 'Untitled Feature Request',
            description: g.description || g.consolidated_description || g.feature_summary || '',
            demandCount: g.count || g.total_request_count || g.feedback_count || 0,
            painPoints: g.pain_points || g.painPoints || [],
            score: typeof score === 'number' ? score : (score ? Number(score) : null),
            tier: tier,
            category: g.category || 'Feature',
            evidence: g.evidence || [],
          }
        })
      } else if (Array.isArray(features) && features.length > 0) {
        merged = features.map(f => ({
          id: String(f.id),
          name: f.name || f.title || 'Untitled Feature',
          title: f.name || f.title || 'Untitled Feature',
          description: f.description || '',
          demandCount: f.feedbackCount || f.demandCount || 1,
          painPoints: f.painPoints || [],
          score: f.score || null,
          tier: f.tier || 'Unscored',
          category: f.category || 'Feature',
          evidence: [],
        }))
      }

      setAvailableFeatures(merged)
      if (merged.length > 0) {
        setSelectedFeatureId(prev => {
          if (prev && merged.some(f => f.id === prev)) return prev
          if (targetFeatureId && merged.some(f => f.id === targetFeatureId)) return targetFeatureId
          return merged[0].id
        })
      }
    } catch (err) {
      console.error('Failed to load available features:', err)
      setFeaturesError(err.message || 'Failed to load feature requests')
      if (Array.isArray(features) && features.length > 0) {
        setAvailableFeatures(features)
      }
    } finally {
      setIsLoadingFeatures(false)
    }
  }, [targetFeatureId, features])

  // Refetch when workspace changes or on mount
  useEffect(() => {
    let isCancelled = false
    const wsId = currentWorkspace?.id

    if (!wsId) {
      setPlans([])
      setActivePlan(null)
      setStructuredStories([])
      setEditableSections({})
      setAvailableFeatures([])
      setIsLoadingPlans(false)
      setPlansError(null)
      return
    }

    loadAvailableFeatures(wsId)

    setIsLoadingPlans(true)
    setPlansError(null)
    setConflictError(null)
    setSaveError(null)

    prdService.listProductPlans(wsId)
      .then(docs => {
        if (isCancelled) return
        setPlans(docs)
        if (docs.length > 0) {
          let target = null
          if (targetFeatureId) {
            target = docs.find(p => p.featureId === targetFeatureId || p.feature_group_id === targetFeatureId)
          }
          if (!target) {
            target = docs[0]
          }
          setSelectedPlanId(target.id)
          setActivePlan(target)
          setStructuredStories(extractStories(target))
          setEditableSections(target.sections || {})
          setIsEditing(false)
        } else {
          setSelectedPlanId(null)
          setActivePlan(null)
          setStructuredStories([])
          setEditableSections({})
        }
      })
      .catch(err => {
        if (isCancelled) return
        setPlansError(err.message || 'Failed to load product plans from MongoDB Atlas.')
        setPlans([])
        setActivePlan(null)
        setStructuredStories([])
        setEditableSections({})
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingPlans(false)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [currentWorkspace?.id, extractStories, targetFeatureId, loadAvailableFeatures])

  // Select a PRD and load its full details
  const handleSelectPlan = async (plan) => {
    if (!plan) return
    setSelectedPlanId(plan.id)
    setIsEditing(false)
    setConflictError(null)
    setSaveError(null)
    setValidationResult(null)

    setIsLoadingDetail(true)
    try {
      const detail = await prdService.getProductPlan(plan.id, currentWorkspace?.id)
      setActivePlan(detail)
      setStructuredStories(extractStories(detail))
      setEditableSections(detail.sections || {})
    } catch {
      setActivePlan(plan)
      setStructuredStories(extractStories(plan))
      setEditableSections(plan.sections || {})
    } finally {
      setIsLoadingDetail(false)
    }
  }

  // Auto-generate from selected feature via real backend service
  const handleGenerateFromFeature = async () => {
    const wsId = currentWorkspace?.id
    if (!wsId) {
      addToast('Active workspace is required.', 'error')
      return
    }
    if (!selectedFeatureId) {
      addToast('Please select a feature request to generate a PRD.', 'warning')
      return
    }
    const feat = availableFeatures.find(f => f.id === selectedFeatureId) || features.find(f => f.id === selectedFeatureId)
    setIsGenerating(true)
    setGenerationError(null)
    setGenerationStatusMessage('Synthesizing 13-section specification with AI grounding...')

    try {
      const docTitle = customTitle.trim() || (feat ? `${feat.name} Specification` : 'Product Requirements Document')
      const canStream =
        typeof prdService.streamGenerateProductPlan === 'function' &&
        typeof ReadableStream !== 'undefined' &&
        typeof fetch === 'function'

      const plan = canStream
        ? await prdService.streamGenerateProductPlan({
            workspaceId: wsId,
            featureGroupId: selectedFeatureId,
            strategicContext: docTitle,
            onStage: (stageInfo) => {
              const completed = stageInfo?.completed || 0
              const total = stageInfo?.total || 4
              const pct = stageInfo?.progress || Math.round((completed / total) * 100)
              setGenerationStatusMessage(
                `Streaming PRD stages (${completed}/${total} complete · ${pct}%)...`
              )
              if (stageInfo?.sections && Object.keys(stageInfo.sections).length > 0) {
                setEditableSections((prev) => ({ ...(prev || {}), ...stageInfo.sections }))
                setActivePlan((prev) => ({
                  ...(prev || {
                    id: `streaming-${selectedFeatureId}`,
                    title: stageInfo.title || docTitle,
                    version: '1.0.0',
                    status: 'draft',
                    featureId: selectedFeatureId,
                  }),
                  title: stageInfo.title || prev?.title || docTitle,
                  sections: { ...(prev?.sections || {}), ...stageInfo.sections },
                }))
              }
            },
          })
        : await prdService.generateProductPlan({
            workspaceId: wsId,
            featureGroupId: selectedFeatureId,
            strategicContext: docTitle,
          })

      // Update plans list in Atlas state
      setPlans(prev => [plan, ...prev.filter(p => p.id !== plan.id)])
      setSelectedPlanId(plan.id)
      setActivePlan(plan)
      setStructuredStories(extractStories(plan))
      setEditableSections(plan.sections || {})
      setIsEditing(false)
      setShowNewModal(false)
      setCustomTitle('')
      setValidationResult(null)
      addToast('Product Requirements Document generated with AI grounding and persisted to Atlas!', 'success')
    } catch (err) {
      const isTimeout =
        err?.status === 408 ||
        err?.name === 'AbortError' ||
        err?.message?.toLowerCase().includes('time') ||
        err?.message?.toLowerCase().includes('timeout')

      if (isTimeout) {
        setGenerationStatusMessage('Generation is completing on server. Checking MongoDB Atlas...')
        let recoveredPlan = null
        for (let attempt = 0; attempt < 15; attempt++) {
          await new Promise(r => setTimeout(r, 3000))
          try {
            const latestPlans = await prdService.listProductPlans(wsId)
            if (Array.isArray(latestPlans) && latestPlans.length > 0) {
              const matched = latestPlans.find(
                p => p.featureId === selectedFeatureId || (feat && p.title?.includes(feat.name))
              )
              if (matched) {
                recoveredPlan = matched
                break
              }
            }
          } catch {
            // Continue polling
          }
        }

        if (recoveredPlan) {
          try {
            const detail = await prdService.getProductPlan(recoveredPlan.id, wsId)
            setPlans(prev => [detail, ...prev.filter(p => p.id !== detail.id)])
            setSelectedPlanId(detail.id)
            setActivePlan(detail)
            setStructuredStories(extractStories(detail))
            setEditableSections(detail.sections || {})
          } catch {
            setPlans(prev => [recoveredPlan, ...prev.filter(p => p.id !== recoveredPlan.id)])
            setSelectedPlanId(recoveredPlan.id)
            setActivePlan(recoveredPlan)
            setStructuredStories(extractStories(recoveredPlan))
            setEditableSections(recoveredPlan.sections || {})
          }
          setIsEditing(false)
          setShowNewModal(false)
          setCustomTitle('')
          setValidationResult(null)
          addToast('PRD successfully generated and recovered from MongoDB Atlas!', 'success')
          return
        }
      }

      setGenerationError(err?.message || 'Failed to generate PRD')
      addToast(err?.message || 'Failed to generate PRD', 'error')
    } finally {
      setIsGenerating(false)
      setGenerationStatusMessage(null)
    }
  }

  // Generate / Regenerate User Stories specifically with AI
  const handleGenerateUserStoriesAI = async () => {
    if (!activePlan) return
    if (isApproved) {
      addToast('Cannot modify an approved PRD. Modifications are protected.', 'warning')
      return
    }
    const wsId = currentWorkspace?.id || activePlan.workspace_id || activePlan.workspaceId
    if (!wsId) {
      addToast('Active workspace is required.', 'error')
      return
    }
    setIsGeneratingStoriesAI(true)
    try {
      const updatedPlan = await prdService.generateUserStories({
        workspaceId: wsId,
        featureGroupId: activePlan.featureId || activePlan.feature_group_id,
        planningId: activePlan.id || activePlan.planning_id,
        strategicContext: activePlan.title,
      })

      setActivePlan(updatedPlan)
      setPlans(prev => prev.map(p => (p.id === updatedPlan.id ? updatedPlan : p)))
      const newStories = extractStories(updatedPlan)
      setStructuredStories(newStories)
      if (updatedPlan.sections) {
        setEditableSections(updatedPlan.sections)
      } else {
        syncSectionsFromStories(newStories)
      }
      addToast('User stories and Given-When-Then criteria generated with AI!', 'success')
    } catch (err) {
      console.error('Error generating user stories with AI:', err)
      addToast(err?.message || 'Failed to generate user stories with AI.', 'error')
    } finally {
      setIsGeneratingStoriesAI(false)
    }
  }

  // Handle updates to user stories from UserStoryStudio
  const handleStoriesChange = (updatedStories) => {
    setStructuredStories(updatedStories)
    syncSectionsFromStories(updatedStories)
  }

  // Save structured user stories & criteria to Atlas
  const handleSaveStories = async (storiesToSave = structuredStories) => {
    if (!activePlan) return
    if (isApproved) {
      addToast('Cannot modify an approved PRD. Modifications are protected.', 'warning')
      return
    }

    setIsSavingStories(true)
    setSaveError(null)
    setConflictError(null)

    try {
      const updated = await prdService.updatePRDSections(activePlan.id, {
        sections: editableSections,
        userStories: storiesToSave,
        expectedVersion: activePlan.version,
        versionBump: 'patch',
        workspaceId: currentWorkspace?.id,
      })

      setActivePlan(updated)
      setStructuredStories(extractStories(updated))
      setEditableSections(updated.sections || {})
      setPlans(prev => prev.map(p => (p.id === updated.id ? updated : p)))
      setIsEditing(false)
      addToast(`User stories and acceptance criteria saved to Atlas (v${updated.version})!`, 'success')
    } catch (err) {
      if (err.status === 409 || err.message?.includes('409') || err.message?.toLowerCase().includes('concurrent')) {
        setConflictError(
          `Version conflict: This PRD has been updated in another session (current database version differs from expected v${activePlan.version}). Please reload the document.`
        )
        addToast('Concurrency Conflict: Version mismatch. Please reload.', 'error')
      } else {
        setSaveError(err.message || 'Failed to save user stories to MongoDB Atlas.')
        addToast(err.message || 'Failed to save user stories.', 'error')
      }
    } finally {
      setIsSavingStories(false)
    }
  }

  // Save changes to PRD with Atlas persistence & concurrency control
  const handleSaveSections = async () => {
    if (!activePlan) return
    if (isApproved) {
      addToast('Cannot edit an approved PRD. Modifications are protected.', 'warning')
      return
    }

    setIsSaving(true)
    setSaveError(null)
    setConflictError(null)

    try {
      // Isolate modified sections
      const originalSections = activePlan.sections || {}
      const modifiedSections = {}
      Object.entries(editableSections).forEach(([k, v]) => {
        if (v !== originalSections[k]) {
          modifiedSections[k] = v
        }
      })

      const payloadSections = Object.keys(modifiedSections).length > 0 ? modifiedSections : editableSections

      const updated = await prdService.updatePRDSections(activePlan.id, {
        sections: payloadSections,
        userStories: structuredStories,
        expectedVersion: activePlan.version,
        versionBump: 'patch',
        workspaceId: currentWorkspace?.id,
      })

      setActivePlan(updated)
      setStructuredStories(extractStories(updated))
      setEditableSections(updated.sections || {})
      setPlans(prev => prev.map(p => (p.id === updated.id ? updated : p)))
      setIsEditing(false)
      addToast(`PRD revisions persisted to MongoDB Atlas (v${updated.version})!`, 'success')
    } catch (err) {
      if (err.status === 409 || err.message?.includes('409') || err.message?.toLowerCase().includes('concurrent')) {
        setConflictError(
          `Version conflict: This PRD has been updated in another session (current database version differs from expected v${activePlan.version}). Please reload the document to merge or resolve differences.`
        )
        addToast('Concurrency Conflict: Document version mismatch. Please reload.', 'error')
      } else {
        setSaveError(err.message || 'Failed to save PRD revisions to MongoDB Atlas.')
        addToast(err.message || 'Failed to save revisions.', 'error')
      }
    } finally {
      setIsSaving(false)
    }
  }

  // Open section regeneration modal
  const handleOpenRegenerate = (sectionKey, title) => {
    if (isApproved) {
      addToast('Cannot regenerate sections on an approved PRD.', 'warning')
      return
    }
    setRegenerateModal({ sectionKey, title })
    setCustomInstructions('')
  }

  // Execute single-section regeneration via Groq LLM
  const handleConfirmRegenerate = async () => {
    if (!regenerateModal || !activePlan) return
    const { sectionKey, title } = regenerateModal
    setIsRegeneratingSection(sectionKey)

    try {
      const updated = await prdService.regenerateSection(activePlan.id, {
        sectionKey,
        customInstructions: customInstructions.trim() || null,
        workspaceId: currentWorkspace?.id,
      })

      const newSecs = updated.sections || {}
      const regeneratedContent = newSecs[sectionKey] || ''
      setEditableSections(prev => ({
        ...prev,
        [sectionKey]: regeneratedContent,
      }))

      if (sectionKey === 'userStories' || sectionKey === 'user_stories') {
        const regeneratedStories = extractStories(updated)
        setStructuredStories(regeneratedStories)
      }

      setActivePlan(updated)
      setPlans(prev => prev.map(p => (p.id === updated.id ? updated : p)))
      setRegenerateModal(null)
      addToast(`Section "${title}" regenerated and persisted to Atlas.`, 'success')
    } catch (err) {
      addToast(err.message || `Failed to regenerate section "${title}".`, 'error')
    } finally {
      setIsRegeneratingSection(null)
    }
  }

  // PRD Quality & Validation Handler
  const handleRunValidation = async (targetPlanId = null) => {
    const planIdToValidate = targetPlanId || activePlan?.id
    if (!planIdToValidate) {
      addToast('Please select a product plan to validate.', 'warning')
      return
    }
    setIsValidating(true)
    setShowValidationPanel(true)
    try {
      const result = await prdService.validateProductPlan(planIdToValidate, currentWorkspace?.id)
      setValidationResult(result)
      if (result.summary?.has_blocking_issues) {
        addToast(
          `Quality audit completed: ${result.summary.critical_issues + result.summary.high_severity_issues} blocking findings detected (Score: ${result.summary.quality_score}/100).`,
          'warning'
        )
      } else {
        addToast(`Quality audit passed! Score: ${result.summary?.quality_score || 100}/100.`, 'success')
      }
    } catch (err) {
      addToast(err.message || 'Failed to complete PRD validation audit.', 'error')
    } finally {
      setIsValidating(false)
    }
  }

  // Smooth scroll and visual highlight to section from validation findings
  const handleNavigateToSection = (sectionKey, relatedId) => {
    const keyMap = {
      overview: 'overview',
      problem_statement: 'problemStatement',
      target_users: 'targetUsers',
      customer_pain_points: 'customerPainPoints',
      proposed_solution: 'proposedSolution',
      goals_and_success_metrics: 'goalsAndSuccessMetrics',
      functional_requirements: 'functionalRequirements',
      non_functional_requirements: 'nonFunctionalRequirements',
      user_stories: 'userStories',
      acceptance_criteria: 'acceptanceCriteria',
      dependencies_and_constraints: 'dependenciesAndConstraints',
      risks_and_mitigations: 'risksAndMitigations',
      release_plan: 'releasePlan',
    }
    const targetKey = keyMap[sectionKey] || sectionKey
    const el = document.getElementById(`prd-section-${targetKey}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.add('ring-2', 'ring-brand-500', 'ring-offset-2')
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-brand-500', 'ring-offset-2')
      }, 2500)
    }
  }

  // Submit plan for human review
  const handleSubmitForReview = async (forceProceed = false) => {
    if (!activePlan) return
    // Check for unresolved blocking validation issues
    if (!forceProceed && validationResult?.summary?.has_blocking_issues) {
      setUnresolvedWarningModal({ action: 'submit' })
      return
    }
    setIsReviewing(true)
    try {
      const updated = await prdService.reviewProductPlan(activePlan.id, 'pending_review')
      setActivePlan(updated)
      setPlans(prev => prev.map(p => (p.id === updated.id ? updated : p)))
      setUnresolvedWarningModal(null)
      addToast('Document submitted for PM human review.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to submit plan for review.', 'error')
    } finally {
      setIsReviewing(false)
    }
  }

  // Approve plan
  const handleApprovePlan = async (forceProceed = false) => {
    if (!activePlan) return
    if (!forceProceed && validationResult?.summary?.has_blocking_issues) {
      setUnresolvedWarningModal({ action: 'approve' })
      return
    }
    setIsReviewing(true)
    try {
      const updated = await prdService.reviewProductPlan(activePlan.id, 'approved')
      setActivePlan(updated)
      setPlans(prev => prev.map(p => (p.id === updated.id ? updated : p)))
      setConfirmApproveModal(false)
      setUnresolvedWarningModal(null)
      setIsEditing(false)
      addToast('Plan approved successfully! Document modifications are now protected.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to approve plan.', 'error')
    } finally {
      setIsReviewing(false)
    }
  }

  // Reject plan with review feedback notes
  const handleRejectPlan = async () => {
    if (!activePlan) return
    if (!reviewNotes.trim()) {
      addToast('Please provide review notes explaining requested changes.', 'warning')
      return
    }
    setIsReviewing(true)
    try {
      const updated = await prdService.reviewProductPlan(activePlan.id, 'rejected', reviewNotes.trim())
      setActivePlan(updated)
      setPlans(prev => prev.map(p => (p.id === updated.id ? updated : p)))
      setRejectModal(false)
      setReviewNotes('')
      addToast('Review decision recorded: Changes Requested.', 'info')
    } catch (err) {
      addToast(err.message || 'Failed to update review status.', 'error')
    } finally {
      setIsReviewing(false)
    }
  }

  // Copy section text
  const copySection = (title, text) => {
    navigator.clipboard.writeText(`### ${title}\n\n${text}`)
    addToast(`Copied section "${title}" to clipboard`, 'info')
  }

  // Copy full document
  const copyFullDocument = () => {
    if (!activePlan) return
    let full = `# ${activePlan.title}\nVersion: ${activePlan.version} | Status: ${activePlan.status}\n\n`
    sectionsConfig.forEach(({ key, title }) => {
      full += `## ${title}\n${editableSections[key] || 'N/A'}\n\n`
    })
    navigator.clipboard.writeText(full)
    addToast('PRD copied', 'success')
  }

  // Export as Markdown file
  const exportMarkdown = () => {
    if (!activePlan) return
    let full = `# ${activePlan.title}\n\n**Version:** ${activePlan.version}\n**Status:** ${activePlan.status}\n**Last Updated:** ${activePlan.updatedAt}\n\n---\n\n`
    sectionsConfig.forEach(({ key, title }) => {
      full += `## ${title}\n\n${editableSections[key] || 'N/A'}\n\n`
    })

    const blob = new Blob([full], { type: 'text/markdown;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'product-requirements.md')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    addToast('Exported product-requirements.md', 'success')
  }

  const formatShortStatus = (status) => {
    const s = String(status || 'draft').toLowerCase().replace(/[\s-]+/g, '_')
    if (s === 'approved') return 'Approved'
    if (s === 'pending_review' || s === 'in_review') return 'In Review'
    if (s === 'rejected' || s === 'changes_requested') return 'Changes Requested'
    return 'Draft'
  }

  // Status badge component helper
  const renderStatusBadge = (status) => {
    const s = String(status || 'draft').toLowerCase().replace(/[\s-]+/g, '_')
    if (s === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Approved
        </span>
      )
    }
    if (s === 'pending_review' || s === 'in_review') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
          <AlertCircle className="w-3.5 h-3.5" />
          Pending Review
        </span>
      )
    }
    if (s === 'rejected' || s === 'changes_requested') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
          <XCircle className="w-3.5 h-3.5" />
          Changes Requested
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">
        Draft
      </span>
    )
  }

  const linkedFeatureObj =
    activePlan &&
    (availableFeatures.find(f => f.id === activePlan.featureId) ||
      features.find(f => f.id === activePlan.featureId))

  return (
    <div className="prd-root">
      <div className="prd-ambient-backdrop" aria-hidden="true" />

      <div className="prd-content max-w-7xl mx-auto">
        {/* Page Header & Global Actions */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[1px] text-[var(--prd-primary)] bg-[color-mix(in_oklch,var(--prd-primary)_11%,transparent)] border border-[color-mix(in_oklch,var(--prd-primary)_26%,transparent)] mb-2">
              Evidence → Execution
            </span>
            <h1 className="text-[24px] sm:text-[27px] font-semibold tracking-[-0.02em] text-[var(--prd-foreground)] leading-tight">
              PRD Studio
            </h1>
            <p className="text-[12px] text-[var(--prd-muted-foreground)] mt-1">
              Clear requirements. Aligned teams. Better products.
            </p>
          </div>

          <div className="prd-header-actions flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleRunValidation()}
              disabled={!activePlan || isValidating}
              className="prd-btn-outline"
              title="Run deterministic 6-category PRD Quality & Traceability Audit"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--prd-positive)]" />
              <span>
                {isValidating
                  ? 'Auditing...'
                  : validationResult
                  ? `Quality Audit (${validationResult.summary?.quality_score}/100)`
                  : 'Quality Audit'}
              </span>
            </button>

            <button
              type="button"
              onClick={copyFullDocument}
              disabled={!activePlan}
              className="prd-btn-outline"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy All</span>
            </button>

            <button
              type="button"
              onClick={exportMarkdown}
              disabled={!activePlan}
              className="prd-btn-outline"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .MD</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!activePlan}
              className="prd-btn-ghost"
              title="Print View"
              aria-label="Print View"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="prd-btn-premium"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI PRD Generator</span>
            </button>
          </div>
        </div>

        {/* Linked Feature Breadcrumb Banner */}
        {activePlan && (
          <div className="prd-demo-note flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[var(--prd-muted-foreground)]">Linked feature:</span>
              <Link
                to="/prioritization"
                className="inline-flex items-center gap-1 font-medium text-[var(--prd-primary)] hover:underline"
              >
                <span>{linkedFeatureObj?.name || activePlan.title || 'Prioritized Feature'}</span>
                <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <Link
              to="/aggregation"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--prd-muted-foreground)] hover:text-[var(--prd-foreground)] transition-colors"
            >
              <span>View aggregated evidence →</span>
            </Link>
          </div>
        )}

        {/* Dual-Pane Architecture */}
        <div className="prd-layout">
          {/* Left Sidebar: PRD Document Switcher */}
          <aside className="prd-aside space-y-3" aria-label="Workspace PRDs">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] uppercase tracking-[1.2px] text-[var(--prd-muted-foreground)] prd-tabular">
                Workspace PRDs ({plans.length})
              </span>
              {isLoadingPlans && <Loader2 className="w-3 h-3 animate-spin text-[var(--prd-primary)]" />}
            </div>

            {isLoadingPlans ? (
              <div className="p-4 text-center space-y-2">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--prd-primary)] mx-auto" />
                <p className="text-[11px] text-[var(--prd-muted-foreground)]">Loading workspace PRDs...</p>
              </div>
            ) : plansError ? (
              <div className="p-4 rounded-[7px] border border-[color-mix(in_oklch,var(--prd-destructive)_30%,transparent)] bg-[color-mix(in_oklch,var(--prd-destructive)_8%,transparent)] text-center space-y-2">
                <AlertCircle className="w-5 h-5 text-[var(--prd-destructive)] mx-auto" />
                <p className="text-[11.5px] font-medium text-[var(--prd-destructive)]">{plansError}</p>
                <button
                  type="button"
                  onClick={() => loadWorkspacePlans()}
                  className="prd-btn-outline h-7 text-[11px]"
                >
                  Retry
                </button>
              </div>
            ) : plans.length === 0 ? (
              <div className="p-5 rounded-[7px] border border-[var(--prd-border)] bg-[var(--prd-card)] text-center space-y-2.5">
                <FileText className="w-7 h-7 text-[var(--prd-muted-foreground)] opacity-60 mx-auto" />
                <p className="text-[12px] font-semibold text-[var(--prd-foreground)]">No PRDs Found</p>
                <p className="text-[11px] text-[var(--prd-muted-foreground)]">
                  No product plans stored in this workspace yet.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="prd-btn-premium h-7 text-[11px]"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Generate with AI</span>
                </button>
              </div>
            ) : (
              <div className="prd-aside-list space-y-1">
                {plans.map(doc => {
                  const isSelected = doc.id === activePlan?.id
                  const formattedDate = doc.updatedAt
                    ? new Date(doc.updatedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : 'Recent'
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectPlan(doc)}
                      className={`prd-doc-btn ${isSelected ? 'is-active' : ''}`}
                    >
                      <div className="text-xs font-medium text-[var(--prd-foreground)] line-clamp-1">
                        {doc.title}
                      </div>
                      <div className="font-mono text-[9px] text-[var(--prd-muted-foreground)] mt-1 prd-tabular">
                        v{doc.version} · {formatShortStatus(doc.status)} · {formattedDate}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </aside>

          {/* Right Pane: Document Authoring Surface */}
          <div className="prd-document-pane">
            {isLoadingDetail ? (
              <div className="prd-panel prd-document text-center py-14">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--prd-primary)] mx-auto mb-2" />
                <p className="text-[12px] text-[var(--prd-muted-foreground)]">Retrieving PRD details...</p>
              </div>
            ) : activePlan ? (
              <article className="prd-panel prd-document">
                {/* Concurrency Conflict Banner */}
                {conflictError && (
                  <div className="mb-5 p-3.5 rounded-[7px] bg-[color-mix(in_oklch,var(--prd-caution)_10%,transparent)] border border-[color-mix(in_oklch,var(--prd-caution)_30%,transparent)] text-[12px] flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-[var(--prd-caution)] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-[var(--prd-foreground)] block mb-0.5">
                          Optimistic Concurrency Conflict
                        </span>
                        <p className="text-[var(--prd-muted-foreground)]">{conflictError}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectPlan(activePlan)}
                        className="prd-btn-outline h-7 text-[11px]"
                      >
                        Reload from Atlas
                      </button>
                      <button
                        type="button"
                        onClick={() => setConflictError(null)}
                        className="text-[11px] text-[var(--prd-muted-foreground)] hover:text-[var(--prd-foreground)] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {/* Save Error Banner */}
                {saveError && (
                  <div className="mb-5 p-3.5 rounded-[7px] bg-[color-mix(in_oklch,var(--prd-destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--prd-destructive)_30%,transparent)] text-[var(--prd-destructive)] text-[12px] flex items-center justify-between">
                    <span>{saveError}</span>
                    <button
                      type="button"
                      onClick={() => setSaveError(null)}
                      className="text-[11px] underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Document Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[1.2px] text-[var(--prd-muted-foreground)] mb-1.5">
                      PRODUCT REQUIREMENTS DOCUMENT / V{activePlan.version}
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[var(--prd-foreground)] leading-snug">
                        {activePlan.title}
                      </h2>
                      {isApproved && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--prd-positive)] bg-[color-mix(in_oklch,var(--prd-positive)_12%,transparent)] px-2 py-0.5 rounded-full border border-[color-mix(in_oklch,var(--prd-positive)_25%,transparent)]">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap mt-2 text-[11.5px] text-[var(--prd-muted-foreground)]">
                      <span>
                        Author: <strong className="font-medium text-[var(--prd-foreground)]">{activePlan.author || 'Product Manager'}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Updated{' '}
                        {activePlan.updatedAt
                          ? new Date(activePlan.updatedAt).toLocaleDateString('en-US', {
                              month: 'long',
                              day: 'numeric',
                              year: 'numeric',
                            })
                          : 'Recently'}
                      </span>
                      {renderStatusBadge(activePlan.status)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={handleSaveSections}
                          className="prd-btn-premium"
                        >
                          {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                          <span>{isSaving ? 'Persisting to Atlas...' : 'Save Revisions'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditableSections(activePlan.sections || {})
                            setStructuredStories(extractStories(activePlan))
                            setIsEditing(false)
                            setSaveError(null)
                            setConflictError(null)
                          }}
                          className="prd-btn-outline"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isApproved}
                        title={isApproved ? 'Approved PRD is locked against modifications.' : 'Edit sections'}
                        onClick={() => setIsEditing(true)}
                        className="prd-btn-outline"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit Sections</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Review & Lifecycle Action Bar */}
                <div className="prd-review-bar">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        disabled={isValidating}
                        onClick={() => {
                          setShowValidationPanel(true)
                          if (!validationResult) {
                            handleRunValidation()
                          }
                        }}
                        className="prd-btn-ghost"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {isValidating
                            ? 'Auditing...'
                            : validationResult
                            ? `Audit: ${validationResult.summary?.quality_score}/100`
                            : 'Run Quality Audit'}
                        </span>
                      </button>

                      {(isDraft || isRejected) && (
                        <button
                          type="button"
                          disabled={isReviewing}
                          onClick={() => handleSubmitForReview(false)}
                          className="prd-btn-outline"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Submit for Review</span>
                        </button>
                      )}

                      {(isPendingReview || isDraft || isRejected) && (
                        <button
                          type="button"
                          disabled={isReviewing}
                          onClick={() => setConfirmApproveModal(true)}
                          className="prd-btn-premium"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Plan</span>
                        </button>
                      )}

                      {(isPendingReview || isDraft) && (
                        <button
                          type="button"
                          disabled={isReviewing}
                          onClick={() => {
                            setReviewNotes('')
                            setRejectModal(true)
                          }}
                          className="prd-btn-ghost"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Request Changes</span>
                        </button>
                      )}
                    </div>

                    {isApproved && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[11px] font-medium text-[var(--prd-positive)] bg-[color-mix(in_oklch,var(--prd-positive)_12%,transparent)] border border-[color-mix(in_oklch,var(--prd-positive)_25%,transparent)]">
                          <Lock className="w-3 h-3" />
                          Approved &amp; Protected
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate(`/roadmap?promotePrdId=${activePlan.id}`)}
                          className="prd-btn-premium"
                        >
                          <span>Promote to Roadmap ↗</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {activePlan.reviewNotes && (
                    <div className="mt-3 p-3 rounded-[6px] bg-[var(--prd-background)] border border-[var(--prd-border)] text-[12px]">
                      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--prd-caution)] block mb-1">
                        Reviewer Feedback / Notes:
                      </span>
                      <p className="text-[var(--prd-foreground)] whitespace-pre-line">{activePlan.reviewNotes}</p>
                      {activePlan.reviewedAt && (
                        <span className="font-mono text-[10px] text-[var(--prd-muted-foreground)] block mt-1">
                          Recorded on {new Date(activePlan.reviewedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Quality Validation Panel */}
                {showValidationPanel && (
                  <div className="mb-6">
                    <PRDValidationPanel
                      validationResult={validationResult}
                      isValidating={isValidating}
                      onRunValidation={() => handleRunValidation()}
                      onNavigateToSection={handleNavigateToSection}
                      onClose={() => setShowValidationPanel(false)}
                    />
                  </div>
                )}

                {/* 13 Complete PRD Sections */}
                <div className="space-y-4">
                  {sectionsConfig.map(({ key, title }) => {
                    const isRegeneratingThis = isRegeneratingSection === key

                    if (key === 'userStories') {
                      return (
                        <div key={key} id={`prd-section-${key}`} className="prd-section-block space-y-3">
                          <h3 className="prd-section-heading flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[var(--prd-primary)] prd-tabular">09.</span>
                            <span>{title}</span>
                          </h3>
                          <UserStoryStudio
                            stories={structuredStories}
                            isApproved={isApproved}
                            isSaving={isSavingStories}
                            isRegenerating={isRegeneratingThis}
                            onSaveStories={handleSaveStories}
                            onChangeStories={handleStoriesChange}
                            onRegenerate={() => handleOpenRegenerate(key, title)}
                          />
                        </div>
                      )
                    }

                    if (key === 'acceptanceCriteria') {
                      const totalCriteria = structuredStories.reduce(
                        (acc, s) => acc + (s.acceptance_criteria?.length || 0),
                        0
                      )
                      return (
                        <div key={key} id={`prd-section-${key}`} className="prd-section-block">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <h3 className="prd-section-heading flex items-center gap-2 !my-0">
                                <span className="font-mono text-[11px] text-[var(--prd-primary)] prd-tabular">10.</span>
                                <span>{title.replace(/^\d+\.\s*/, '')}</span>
                              </h3>
                              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full text-[var(--prd-positive)] bg-[color-mix(in_oklch,var(--prd-positive)_12%,transparent)] border border-[color-mix(in_oklch,var(--prd-positive)_25%,transparent)] prd-tabular">
                                {totalCriteria} Given-When-Then Criteria
                              </span>
                            </div>

                            <div className="prd-section-actions flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => copySection(title, editableSections[key] || '')}
                                className="p-1.5 rounded-[5px] text-[var(--prd-muted-foreground)] hover:text-[var(--prd-foreground)] hover:bg-[var(--prd-secondary)] cursor-pointer"
                                title="Copy section"
                                aria-label={`Copy ${title}`}
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="prd-section-body mt-2.5">
                            Acceptance criteria are managed directly within their parent user stories above to guarantee traceability and independent testability.
                          </p>

                          {totalCriteria > 0 && (
                            <div className="mt-3 space-y-2 max-h-60 overflow-y-auto pr-1">
                              {structuredStories
                                .filter(s => Array.isArray(s.acceptance_criteria) && s.acceptance_criteria.length > 0)
                                .map(s => (
                                  <div
                                    key={s.story_id}
                                    className="p-3 rounded-[6px] bg-[var(--prd-background)] border border-[var(--prd-border)] text-[12px]"
                                  >
                                    <span className="font-mono text-[11px] font-semibold text-[var(--prd-electric)] block mb-1">
                                      [{s.story_id}] {s.title}
                                    </span>
                                    <div className="pl-2.5 border-l border-[color-mix(in_oklch,var(--prd-primary)_35%,transparent)] space-y-1">
                                      {s.acceptance_criteria.map(ac => (
                                        <div key={ac.criterion_id} className="text-[var(--prd-muted-foreground)]">
                                          <span className="font-mono text-[10px] text-[var(--prd-foreground)] mr-1.5">
                                            [{ac.criterion_id}]
                                          </span>
                                          {ac.description}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                            </div>
                          )}
                        </div>
                      )
                    }

                    const secNum = title.split('.')[0].padStart(2, '0')
                    const secName = title.replace(/^\d+\.\s*/, '')
                    return (
                      <div key={key} id={`prd-section-${key}`} className="prd-section-block pt-3 border-t border-[var(--prd-border)] first:border-t-0 first:pt-0">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <h3 className="prd-section-heading flex items-center gap-2 !my-0">
                              <span className="font-mono text-[11px] text-[var(--prd-primary)] prd-tabular">{secNum}.</span>
                              <span>{secName}</span>
                            </h3>
                            {isRegeneratingThis && (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--prd-primary)]">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Regenerating...
                              </span>
                            )}
                          </div>

                          <div className="prd-section-actions flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenRegenerate(key, title)}
                              disabled={isApproved || Boolean(isRegeneratingSection)}
                              className="p-1.5 rounded-[5px] text-[var(--prd-muted-foreground)] hover:text-[var(--prd-primary)] hover:bg-[var(--prd-secondary)] disabled:opacity-35 cursor-pointer"
                              title={isApproved ? 'Section regeneration disabled on approved PRD' : `Regenerate ${title} with AI`}
                              aria-label={`Regenerate ${title}`}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => copySection(title, editableSections[key] || '')}
                              className="p-1.5 rounded-[5px] text-[var(--prd-muted-foreground)] hover:text-[var(--prd-foreground)] hover:bg-[var(--prd-secondary)] cursor-pointer"
                              title={`Copy ${title}`}
                              aria-label={`Copy ${title}`}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditing && !isApproved ? (
                          <textarea
                            rows={4}
                            value={editableSections[key] || ''}
                            onChange={e => setEditableSections({ ...editableSections, [key]: e.target.value })}
                            className="w-full p-3 text-[12px] rounded-[6px] bg-[var(--prd-background)] border border-[var(--prd-border)] text-[var(--prd-foreground)] focus:outline-none focus:border-[var(--prd-primary)]"
                          />
                        ) : (
                          <div className="prd-section-body">
                            {editableSections[key] || 'No specification written.'}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </article>
            ) : (
              <div className="prd-panel prd-document text-center py-14 space-y-3">
                <FileText className="w-10 h-10 text-[var(--prd-muted-foreground)] opacity-50 mx-auto" />
                <p className="text-[14px] font-semibold text-[var(--prd-foreground)]">No PRD Selected</p>
                <button type="button" onClick={() => setShowNewModal(true)} className="prd-btn-premium">
                  Generate PRD
                </button>
              </div>
            )}
          </div>
        </div>

      {/* Auto-Generate PRD Modal */}
      <Modal
        isOpen={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="AI Product Planning Agent (PRD Studio)"
        subtitle="Transform prioritized backlog features into complete 13-section specifications with user stories and acceptance criteria"
      >
        <div className="space-y-4">
          {generationError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs">
              {generationError}
            </div>
          )}

          {isGenerating && generationStatusMessage && (
            <div className="p-3.5 rounded-xl bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 text-xs flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{generationStatusMessage}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Select Feature Request to Specify *
            </label>
            {isLoadingFeatures ? (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
                Loading workspace feature requests...
              </div>
            ) : (availableFeatures.length === 0 && features.length === 0) ? (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-700 dark:text-amber-400 space-y-2">
                <p>No feature requests found in this workspace.</p>
                <p className="text-[11px] text-amber-600 dark:text-amber-500">
                  Import feedback and aggregate feature requests in Feature Aggregation first, or run Prioritization to evaluate demand.
                </p>
                <div className="flex gap-2 pt-1">
                  <Button size="xs" variant="outline" onClick={() => navigate('/aggregation')}>
                    Go to Feature Aggregation
                  </Button>
                </div>
              </div>
            ) : (
              <select
                value={selectedFeatureId}
                onChange={e => {
                  const val = e.target.value
                  setSelectedFeatureId(val)
                  const f = availableFeatures.find(item => item.id === val) || features.find(item => item.id === val)
                  if (f) setCustomTitle(`${f.name} Specification`)
                }}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
              >
                {(availableFeatures.length > 0 ? availableFeatures : features).map(f => (
                  <option key={f.id} value={f.id}>
                    {f.name} {f.demandCount ? `(${f.demandCount} requests)` : ''} {f.score !== null && f.score !== undefined ? `[Score: ${typeof f.score === 'number' ? f.score.toFixed(1) : f.score}]` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Selected Feature Request Details Card */}
          {(() => {
            const feat = availableFeatures.find(f => f.id === selectedFeatureId) || features.find(f => f.id === selectedFeatureId)
            if (!feat) return null
            return (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-navy-900/50 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">{feat.name}</span>
                  <div className="flex items-center gap-1.5">
                    {feat.tier && feat.tier !== 'Unscored' && (
                      <Badge variant={feat.tier === 'Tier 1' || feat.tier === 'P1' ? 'purple' : 'slate'} size="xs">
                        {feat.tier}
                      </Badge>
                    )}
                    {feat.demandCount > 0 && (
                      <Badge variant="blue" size="xs">
                        {feat.demandCount} requests
                      </Badge>
                    )}
                  </div>
                </div>
                {feat.description && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {feat.description}
                  </p>
                )}
                {feat.painPoints && feat.painPoints.length > 0 && (
                  <div className="text-[10px] text-slate-400">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">Grounded Pain Points:</span> {feat.painPoints.slice(0, 3).join('; ')}
                  </div>
                )}
              </div>
            )
          })()}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Custom Document Title (Optional)
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={e => setCustomTitle(e.target.value)}
              placeholder="e.g. Enterprise Dark Mode Architecture PRD v2"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-brand-50/60 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-bold text-brand-600 dark:text-brand-400 block mb-1">
              ⚡ Grounded AI Specification Architecture:
            </span>
            <p className="text-[11px] leading-relaxed">
              Synthesizes 13 sections grounded strictly in customer feedback quotes, user stories with Given/When/Then acceptance criteria, engineering technical specs, and null baseline metrics in accordance with product governance standards.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowNewModal(false)}>Cancel</Button>
            <Button
              variant="electric"
              disabled={isGenerating}
              icon={isGenerating ? Loader2 : Sparkles}
              onClick={handleGenerateFromFeature}
            >
              {isGenerating ? 'Synthesizing with AI...' : 'Generate 13 Sections with AI'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Single Section Regeneration Modal */}
      <Modal
        isOpen={Boolean(regenerateModal)}
        onClose={() => setRegenerateModal(null)}
        title={`Regenerate ${regenerateModal?.title || 'Section'}`}
        subtitle="Regenerate only this section using targeted Groq LLM inference without full-document loops"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            You are regenerating <strong className="text-brand-600 dark:text-brand-400">{regenerateModal?.title}</strong>. All other sections and existing edits will remain completely untouched.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Custom PM Instructions or Directives (Optional)
            </label>
            <textarea
              rows={3}
              value={customInstructions}
              onChange={e => setCustomInstructions(e.target.value)}
              placeholder="e.g. Focus on enterprise RBAC permissions and SOC2 compliance."
              className="w-full p-2.5 text-xs rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRegenerateModal(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              icon={isRegeneratingSection ? Loader2 : Sparkles}
              disabled={Boolean(isRegeneratingSection)}
              onClick={handleConfirmRegenerate}
            >
              {isRegeneratingSection ? 'Regenerating...' : 'Regenerate Section'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Approve Modal */}
      <Modal
        isOpen={confirmApproveModal}
        onClose={() => setConfirmApproveModal(false)}
        title="Confirm Plan Approval"
        subtitle="Approving this PRD marks it as production-ready and protects it from accidental edits"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Are you sure you want to approve <strong className="text-slate-900 dark:text-white">{activePlan?.title}</strong>? Once approved, direct edits and section regeneration will be locked to ensure governance.
          </p>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmApproveModal(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              icon={isReviewing ? Loader2 : CheckCircle2}
              disabled={isReviewing}
              onClick={handleApprovePlan}
            >
              {isReviewing ? 'Approving...' : 'Approve Plan'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Request Changes / Reject Modal */}
      <Modal
        isOpen={rejectModal}
        onClose={() => setRejectModal(false)}
        title="Request Changes on PRD"
        subtitle="Provide feedback or rejection notes for the product planning team"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Review Feedback & Notes *
            </label>
            <textarea
              rows={4}
              value={reviewNotes}
              onChange={e => setReviewNotes(e.target.value)}
              placeholder="e.g. Non-functional latency threshold needs to be reviewed by the infrastructure team before approval."
              className="w-full p-2.5 text-xs rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectModal(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={isReviewing ? Loader2 : MessageSquare}
              disabled={isReviewing}
              onClick={handleRejectPlan}
            >
              {isReviewing ? 'Submitting...' : 'Submit Changes Requested'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Unresolved Quality Issues Warning Modal */}
      <Modal
        isOpen={Boolean(unresolvedWarningModal)}
        onClose={() => setUnresolvedWarningModal(null)}
        title="Unresolved Blocking Quality Issues"
        subtitle="Deterministic PRD Quality & Traceability Audit detected blocking issues"
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-amber-900 dark:text-amber-200 block mb-1">
                  Quality Audit Warning (Score: {validationResult?.summary?.quality_score || 0}/100)
                </span>
                <p className="text-amber-700 dark:text-amber-300">
                  This PRD currently contains{' '}
                  <strong>{validationResult?.summary?.critical_issues || 0} critical</strong> and{' '}
                  <strong>{validationResult?.summary?.high_severity_issues || 0} high-severity</strong> blocking issues that should be addressed before review sign-off.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {validationResult?.issues
              ?.filter(i => i.severity === 'critical' || i.severity === 'high')
              ?.slice(0, 5)
              ?.map(issue => (
                <div
                  key={issue.issue_id}
                  className="p-2 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        issue.severity === 'critical'
                          ? 'bg-rose-500/10 text-rose-600'
                          : 'bg-amber-500/10 text-amber-600'
                      }`}
                    >
                      {issue.severity}
                    </span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      {issue.title}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {issue.section_key}
                  </span>
                </div>
              ))}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            As a Product Manager, you have authoritative override privilege. You may review and resolve these findings first, or proceed with{' '}
            {unresolvedWarningModal?.action === 'approve' ? 'approval' : 'submission'}.
          </p>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setUnresolvedWarningModal(null)
                setShowValidationPanel(true)
              }}
            >
              Review Issues First
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (unresolvedWarningModal?.action === 'approve') {
                  handleApprovePlan(true)
                } else {
                  handleSubmitForReview(true)
                }
              }}
            >
              Proceed Anyway
            </Button>
          </div>
        </div>
      </Modal>
      </div>
    </div>
  )
}

export default PRDGeneratorPage
