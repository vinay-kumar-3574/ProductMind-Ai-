import React, { useState, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import {
  Search,
  Plus,
  Upload,
  Download,
  Trash2,
  Edit2,
  Link as LinkIcon,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  LayoutGrid,
  Table as TableIcon,
  ChevronLeft,
  ChevronRight,
  X,
  FileSpreadsheet,
  Layers,
  ExternalLink,
  MessageSquareText,
  Loader2,
  Brain,
  Quote,
  RefreshCw,
} from 'lucide-react'
import { Badge, Button, AIClassificationCard } from '../components/common'
import { parseFeedbackCSV, generateSampleCSV, exportFeedbackToCSV } from '../services/csvService'
import { feedbackService } from '../services/api/feedbackService'
import { feedbackAiQueue, AI_STATUS } from '../services/api/feedbackAiQueue'
import { isBackendConfigured } from '../services/api/apiClient'
import { useWorkspace } from '../context/WorkspaceContext'
import { InsightsPage } from './InsightsPage'
import './feedback.css'

export function FeedbackPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'insights' ? 'insights' : 'feedback'

  const handleTabChange = (tab) => {
    if (tab === 'insights') {
      setSearchParams({ tab: 'insights' })
    } else {
      setSearchParams({})
    }
  }

  const {
    feedback,
    features,
    addFeedback,
    updateFeedback,
    deleteFeedback,
    bulkUpdateFeedback,
    bulkDeleteFeedback,
    importFeedbackBatch,
    savedViews,
    setSavedViews,
    addToast,
  } = useApp()

  // View mode
  const [viewMode, setViewMode] = useState('table') // 'table' or 'card'

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedSentiment, setSelectedSentiment] = useState('All')
  const [selectedPriority, setSelectedPriority] = useState('All')
  const [selectedAiStatus, setSelectedAiStatus] = useState('All') // 'All', 'Completed', 'Analyzing', 'Pending'
  const [linkedFilter, setLinkedFilter] = useState('all') // 'all', 'linked', 'unlinked'
  const [sortBy, setSortBy] = useState('newest') // 'newest', 'oldest', 'priority'

  // Pagination state
  const [pageSize, setPageSize] = useState(8)
  const [currentPage, setCurrentPage] = useState(1)

  // Selection for bulk actions
  const [selectedIds, setSelectedIds] = useState([])

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const { currentWorkspace } = useWorkspace()
  const [backendFeedback, setBackendFeedback] = useState(null)
  const [isLoadingBackendFeedback, setIsLoadingBackendFeedback] = useState(false)

  const isValidObjectId = (id) => typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id)

  const mapBackendItem = (item) => {
    const rawSourceType = item.sourceType || item.source_type || 'manual'
    const rawPriority = item.sourcePriority || item.source_priority
    const rawCustomer = item.customerName || item.customer_name || item.customer || 'Customer'
    const rawCompany = item.companyName || item.company_name || item.company || 'Organization'
    const rawCreated = item.createdAt || item.created_at
    const rawFeatureId = item.promotedFeatureId || item.promoted_feature_id || item.linked_feature_id || item.linkedFeatureId
    const rawAnalysis = item.aiAnalysis || item.ai_analysis || item.analysis
    const rawAiStatus = (item.aiStatus || item.ai_status || '').toLowerCase()
    const rawError = item.aiError || item.ai_error || null
    const id = String(item.id || item._id)
    const queuedStatus = feedbackAiQueue.getStatus(id)

    let aiStatus = AI_STATUS.AWAITING_ANALYSIS
    if (rawAnalysis || rawAiStatus === 'completed' || rawAiStatus === 'analyzed') {
      aiStatus = AI_STATUS.COMPLETED
    } else if (rawAiStatus === 'analyzing') {
      aiStatus = AI_STATUS.ANALYZING
    } else if (rawAiStatus === 'queued') {
      aiStatus = AI_STATUS.QUEUED
    } else if (rawAiStatus === 'rate_limited') {
      aiStatus = AI_STATUS.RATE_LIMITED
    } else if (rawAiStatus === 'failed') {
      aiStatus = AI_STATUS.FAILED
    } else if (queuedStatus && queuedStatus !== AI_STATUS.AWAITING_ANALYSIS) {
      aiStatus = queuedStatus
    }

    return {
      id,
      title: item.title,
      description: item.description || '',
      customer: rawCustomer,
      company: rawCompany,
      category: item.category ? item.category.replace(/_/g, ' ') : 'Feature Requests',
      sentiment: item.sentiment ? item.sentiment.charAt(0).toUpperCase() + item.sentiment.slice(1) : 'Neutral',
      priority: rawPriority ? rawPriority.charAt(0).toUpperCase() + rawPriority.slice(1) : 'Medium',
      tags: item.tags || [],
      sourceType: rawSourceType,
      source_type: rawSourceType,
      date: rawCreated ? String(rawCreated).split('T')[0] : new Date().toISOString().split('T')[0],
      linkedFeatureId: rawFeatureId || null,
      analysis: rawAnalysis || null,
      aiStatus,
      aiError: rawError,
      batchId: item.batchId || item.batch_id || null,
    }
  }

  // Subscribe to AI queue updates to refresh state reactively
  React.useEffect(() => {
    const unsubscribe = feedbackAiQueue.subscribe(({ feedbackId, status, data, error }) => {
      setBackendFeedback(prev => {
        if (!prev) return prev
        return prev.map(item => {
          if (item.id === feedbackId) {
            const updated = { ...item, aiStatus: status }
            if (status === AI_STATUS.COMPLETED && data?.analysis) {
              updated.analysis = data.analysis
              if (data.analysis.category) updated.category = data.analysis.category.replace(/_/g, ' ')
              if (data.analysis.sentiment) updated.sentiment = data.analysis.sentiment
              if (data.analysis.urgency) {
                updated.priority = data.analysis.urgency === 'Critical' ? 'Urgent' : data.analysis.urgency
              }
            }
            return updated
          }
          return item
        })
      })

      setInspectingFeedbackItem(prev => {
        if (prev && prev.id === feedbackId) {
          const updated = { ...prev, aiStatus: status }
          if (status === AI_STATUS.COMPLETED && data?.analysis) {
            updated.analysis = data.analysis
          }
          return updated
        }
        return prev
      })

      if (status === AI_STATUS.COMPLETED && data?.analysis) {
        setAiAnalysis(data.analysis)
        setIsLoadingAnalysis(false)
        setAnalysisError(null)
      } else if (status === AI_STATUS.ANALYZING) {
        setIsLoadingAnalysis(true)
      } else if (status === AI_STATUS.RATE_LIMITED) {
        setIsLoadingAnalysis(false)
        setAnalysisError('AI rate limit reached (Groq free-tier). Please retry manually in a few moments.')
      } else if (status === AI_STATUS.FAILED) {
        setIsLoadingAnalysis(false)
        setAnalysisError(error?.message || 'AI analysis failed')
      }
    })
    return unsubscribe
  }, [])

  // Fetch workspace-scoped feedback on workspace switch when backend is configured
  React.useEffect(() => {
    if (!isValidObjectId(currentWorkspace?.id) || !isBackendConfigured()) {
      setBackendFeedback(null)
      return
    }
    let cancelled = false
    setIsLoadingBackendFeedback(true)
    feedbackService.getFeedbackList({ workspaceId: currentWorkspace.id })
      .then((data) => {
        if (!cancelled && data?.items) {
          setBackendFeedback(data.items.map(mapBackendItem))
        }
      })
      .catch((err) => {
        console.warn('Could not fetch workspace feedback:', err)
      })
      .finally(() => {
        if (!cancelled) setIsLoadingBackendFeedback(false)
      })
    return () => { cancelled = true }
  }, [currentWorkspace?.id])
  const [inspectingFeedbackItem, setInspectingFeedbackItem] = useState(null)
  const [aiAnalysis, setAiAnalysis] = useState(null)
  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState(false)
  const [analysisError, setAnalysisError] = useState(null)
  const [isBatchAnalyzing, setIsBatchAnalyzing] = useState(false)
  const [showCSVModal, setShowCSVModal] = useState(false)
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(null) // holds matched duplicates
  const [csvBatchSummary, setCsvBatchSummary] = useState(null)
  const [isRetryingBatchAi, setIsRetryingBatchAi] = useState(false)

  // Create/Edit form state
  const [formTitle, setFormTitle] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formCustomer, setFormCustomer] = useState('')
  const [formCompany, setFormCompany] = useState('')
  const [formCategory, setFormCategory] = useState('Feature Requests')
  const [formSentiment, setFormSentiment] = useState('Neutral')
  const [formPriority, setFormPriority] = useState('Medium')
  const [formSourceType, setFormSourceType] = useState('manual')
  const [formTags, setFormTags] = useState([])
  const [formTagInput, setFormTagInput] = useState('')
  const [formLinkedFeatureId, setFormLinkedFeatureId] = useState('')

  // CSV Import state
  const [csvPreview, setCsvPreview] = useState(null)
  const [csvError, setCsvError] = useState('')

  // Recover active batch summary on page load or refresh
  React.useEffect(() => {
    const savedBatchId = sessionStorage.getItem('productmind_active_batch_id')
    if (savedBatchId && isValidObjectId(currentWorkspace?.id) && isBackendConfigured()) {
      feedbackService.getBatchStatus(savedBatchId, currentWorkspace.id)
        .then(status => {
          if (status) {
            setCsvBatchSummary({
              batchId: savedBatchId,
              totalRows: status.totalRows,
              acceptedRows: status.acceptedRows,
              rejectedRows: status.rejectedRows,
              duplicateRows: status.duplicateRows,
            })
          }
        })
        .catch(() => {
          sessionStorage.removeItem('productmind_active_batch_id')
        })
    }
  }, [currentWorkspace?.id])

  // Automatically poll feedback list when background AI analysis is in flight
  React.useEffect(() => {
    const hasActiveAi = backendFeedback?.some(
      f => f.aiStatus === AI_STATUS.ANALYZING || f.aiStatus === AI_STATUS.QUEUED
    )
    if (!hasActiveAi || !isValidObjectId(currentWorkspace?.id) || !isBackendConfigured()) return

    const interval = setInterval(() => {
      feedbackService.getFeedbackList({ workspaceId: currentWorkspace.id })
        .then(data => {
          if (data?.items) {
            setBackendFeedback(data.items.map(mapBackendItem))
          }
        })
        .catch(err => console.warn('Background AI poll warning:', err))
    }, 3000)

    return () => clearInterval(interval)
  }, [backendFeedback, currentWorkspace?.id])

  // Categories list
  const categories = ['All', 'Performance', 'Integrations', 'Usability', 'Reliability', 'Pricing', 'Feature Requests', 'Satisfaction']
  const sentiments = ['All', 'Positive', 'Neutral', 'Negative']
  const priorities = ['All', 'Urgent', 'High', 'Medium', 'Low']

  // Update title
  const handleTitleChange = (val) => {
    setFormTitle(val)
  }

  // Filtered and Sorted list
  const activeFeedback = backendFeedback !== null ? backendFeedback : feedback

  // AI Corpus & Analysis Metrics
  const aiStats = useMemo(() => {
    const total = activeFeedback.length
    const completed = activeFeedback.filter(
      f => Boolean(f.analysis) || f.aiStatus === AI_STATUS.COMPLETED
    ).length
    const analyzing = activeFeedback.filter(
      f => f.aiStatus === AI_STATUS.ANALYZING || f.aiStatus === AI_STATUS.QUEUED
    ).length
    const rateLimited = activeFeedback.filter(
      f => f.aiStatus === AI_STATUS.RATE_LIMITED
    ).length
    const pending = total - completed - analyzing
    const supportTickets = activeFeedback.filter(
      f => f.sourceType === 'support_ticket' || f.source_type === 'support_ticket'
    ).length
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0

    return {
      total,
      completed,
      analyzing,
      pending: Math.max(0, pending),
      rateLimited,
      supportTickets,
      percent,
    }
  }, [activeFeedback])

  // Active CSV Batch AI Progress
  const csvBatchProgress = useMemo(() => {
    if (!csvBatchSummary) return null
    const batchItems = (backendFeedback || []).filter(item => item.batchId === csvBatchSummary.batchId)
    const targetCount = csvBatchSummary.acceptedRows || batchItems.length
    if (targetCount === 0) return null

    const completed = batchItems.filter(i => i.aiStatus === AI_STATUS.COMPLETED || Boolean(i.analysis)).length
    const inFlight = batchItems.filter(i => i.aiStatus === AI_STATUS.ANALYZING || i.aiStatus === AI_STATUS.QUEUED).length
    const rateLimited = batchItems.filter(i => i.aiStatus === AI_STATUS.RATE_LIMITED).length
    const failed = batchItems.filter(i => i.aiStatus === AI_STATUS.FAILED).length
    const percent = Math.min(100, Math.round((completed / targetCount) * 100))
    const isDone = inFlight === 0 && (completed + failed + rateLimited >= targetCount)
    const failedOrRateLimited = failed + rateLimited

    return {
      total: targetCount,
      completed,
      inFlight,
      rateLimited,
      failed,
      failedOrRateLimited,
      percent,
      isDone,
    }
  }, [csvBatchSummary, backendFeedback])

  const filteredFeedback = useMemo(() => {
    return activeFeedback.filter(item => {
      // Text search
      if (searchTerm) {
        const q = searchTerm.toLowerCase()
        const matchTitle = item.title.toLowerCase().includes(q)
        const matchDesc = item.description.toLowerCase().includes(q)
        const matchCust = item.customer.toLowerCase().includes(q)
        const matchComp = item.company.toLowerCase().includes(q)
        const matchTags = item.tags?.some(t => t.toLowerCase().includes(q))
        if (!matchTitle && !matchDesc && !matchCust && !matchComp && !matchTags) return false
      }

      // Category filter
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false

      // Sentiment filter
      if (selectedSentiment !== 'All' && item.sentiment !== selectedSentiment) return false

      // Priority filter
      if (selectedPriority !== 'All' && item.priority !== selectedPriority) return false

      // AI Status filter
      if (selectedAiStatus === 'Completed') {
        const isDone = Boolean(item.analysis) || item.aiStatus === AI_STATUS.COMPLETED
        if (!isDone) return false
      } else if (selectedAiStatus === 'Analyzing') {
        const isAnalyzing = item.aiStatus === AI_STATUS.ANALYZING || item.aiStatus === AI_STATUS.QUEUED
        if (!isAnalyzing) return false
      } else if (selectedAiStatus === 'Pending') {
        const isPending = !item.analysis && item.aiStatus !== AI_STATUS.COMPLETED && item.aiStatus !== AI_STATUS.ANALYZING && item.aiStatus !== AI_STATUS.QUEUED
        if (!isPending) return false
      }

      // Linked status filter
      if (linkedFilter === 'linked' && !item.linkedFeatureId) return false
      if (linkedFilter === 'unlinked' && item.linkedFeatureId) return false

      return true
    }).sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.date) - new Date(a.date)
      if (sortBy === 'oldest') return new Date(a.date) - new Date(b.date)
      if (sortBy === 'priority') {
        const pOrder = { Urgent: 4, High: 3, Medium: 2, Low: 1 }
        return (pOrder[b.priority] || 0) - (pOrder[a.priority] || 0)
      }
      return 0
    })
  }, [activeFeedback, searchTerm, selectedCategory, selectedSentiment, selectedPriority, selectedAiStatus, linkedFilter, sortBy])

  // Pagination slicing
  const totalPages = Math.ceil(filteredFeedback.length / pageSize) || 1
  const paginatedFeedback = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredFeedback.slice(start, start + pageSize)
  }, [filteredFeedback, currentPage, pageSize])

  // Clear filters
  const clearFilters = () => {
    setSearchTerm('')
    setSelectedCategory('All')
    setSelectedSentiment('All')
    setSelectedPriority('All')
    setSelectedAiStatus('All')
    setLinkedFilter('all')
    setSortBy('newest')
    setCurrentPage(1)
  }

  // Active filters count
  const hasActiveFilters = searchTerm || selectedCategory !== 'All' || selectedSentiment !== 'All' || selectedPriority !== 'All' || selectedAiStatus !== 'All' || linkedFilter !== 'all'

  // Open Inspect and load AI Intelligence
  const handleOpenInspect = async (item) => {
    setInspectingFeedbackItem(item)
    setAiAnalysis(item.analysis || null)
    setAnalysisError(null)

    if (item.id) {
      try {
        const cached = await feedbackService.getFeedbackAnalysis(item.id)
        if (cached?.analysis) {
          setAiAnalysis(cached.analysis)
        }
      } catch {
        // Not analyzed yet
      }
    }
  }

  // Trigger real Feedback Intelligence Agent analysis
  const handleRunAIAnalysis = async (force = true) => {
    if (!inspectingFeedbackItem?.id) return
    setIsLoadingAnalysis(true)
    setAnalysisError(null)

    feedbackAiQueue.enqueue(inspectingFeedbackItem.id, {
      forceReanalyze: force,
      onSuccess: (res) => {
        if (res?.analysis) {
          setAiAnalysis(res.analysis)
          addToast('Feedback Intelligence analysis complete!', 'success')
        }
      },
      onError: (err, isRateLimit) => {
        const msg = isRateLimit
          ? 'Groq free-tier rate limit reached. Please retry manually in a few moments.'
          : (err?.message || 'AI analysis request failed')
        setAnalysisError(msg)
        addToast(msg, 'error')
      },
    })
  }

  // Submit Feedback
  const handleSaveFeedback = async (forceProceed = false) => {
    if (!formTitle.trim()) {
      addToast('Please provide a feedback title', 'warning')
      return
    }

    // Check duplicates if creating new
    if (!editingItem && !forceProceed) {
      const activeList = backendFeedback !== null ? backendFeedback : feedback
      const duplicates = activeList.filter(
        f => f.title.toLowerCase().trim() === formTitle.toLowerCase().trim()
      )
      if (duplicates.length > 0) {
        setShowDuplicateWarning(duplicates)
        return
      }
    }

    const payload = {
      title: formTitle.trim(),
      description: formDescription.trim(),
      customer: formCustomer || 'Anonymous Customer',
      company: formCompany || 'Independent Account',
      category: formCategory,
      sentiment: formSentiment,
      priority: formPriority,
      source_type: formSourceType,
      sourceType: formSourceType,
      tags: formTags.length > 0 ? formTags : ['general'],
      linkedFeatureId: formLinkedFeatureId || null,
      workspaceId: currentWorkspace?.id,
    }

    if (editingItem) {
      if (isBackendConfigured() && isValidObjectId(currentWorkspace?.id)) {
        try {
          await feedbackService.updateFeedback(editingItem.id, payload)
          setBackendFeedback(prev => prev ? prev.map(f => f.id === editingItem.id ? { ...f, ...payload, sourceType: formSourceType, source_type: formSourceType } : f) : null)
          addToast('Feedback record updated in workspace', 'success')
        } catch (err) {
          addToast(err?.message || 'Failed to update feedback on backend', 'error')
          return
        }
      }
      updateFeedback(editingItem.id, payload)
    } else {
      if (isBackendConfigured() && isValidObjectId(currentWorkspace?.id)) {
        try {
          const created = await feedbackService.createFeedback(payload)
          const mapped = mapBackendItem(created)
          mapped.aiStatus = AI_STATUS.QUEUED
          setBackendFeedback(prev => [mapped, ...(prev || [])])
          addToast(`${formSourceType === 'support_ticket' ? 'Support ticket' : 'Customer feedback'} saved to workspace. Automatic AI analysis queued...`, 'success')

          // Automatically trigger existing FeedbackIntelligenceAgent via serial queue
          feedbackAiQueue.enqueue(mapped.id, {
            forceReanalyze: false,
            onSuccess: () => {
              addToast(`AI analysis ready for "${mapped.title}"`, 'success')
            },
            onError: (err, isRateLimit) => {
              if (isRateLimit) {
                addToast('AI rate limited on Groq free-tier. Status marked as Rate Limited; retry manually when ready.', 'warning')
              } else {
                addToast('AI analysis encountered an issue; original record safely stored.', 'warning')
              }
            },
          })
        } catch (err) {
          addToast(err?.message || 'Failed to create feedback on backend', 'error')
          return
        }
      } else {
        await addFeedback(payload)
      }
    }

    setShowCreateModal(false)
    setEditingItem(null)
    setShowDuplicateWarning(null)
    resetForm()
  }

  const handleDeleteFeedback = async (id) => {
    if (isBackendConfigured() && isValidObjectId(currentWorkspace?.id)) {
      try {
        await feedbackService.deleteFeedback(id, currentWorkspace.id)
        setBackendFeedback(prev => prev ? prev.filter(f => f.id !== id) : null)
        addToast('Feedback item removed from workspace', 'warning')
      } catch (err) {
        console.error('Backend delete failed:', err)
        addToast(err?.message || 'Failed to delete record on backend', 'error')
        return
      }
    } else {
      setBackendFeedback(prev => prev ? prev.filter(f => f.id !== id) : null)
    }
    deleteFeedback(id)
  }

  const resetForm = () => {
    setFormTitle('')
    setFormDescription('')
    setFormCustomer('')
    setFormCompany('')
    setFormCategory('Feature Requests')
    setFormSentiment('Neutral')
    setFormPriority('Medium')
    setFormSourceType('manual')
    setFormTags([])
    setFormLinkedFeatureId('')
  }

  const handleEdit = (item) => {
    setEditingItem(item)
    setFormTitle(item.title)
    setFormDescription(item.description)
    setFormCustomer(item.customer)
    setFormCompany(item.company)
    setFormCategory(item.category)
    setFormSentiment(item.sentiment)
    setFormPriority(item.priority)
    setFormSourceType(item.sourceType || item.source_type || 'manual')
    setFormTags(item.tags || [])
    setFormLinkedFeatureId(item.linkedFeatureId || '')
    setShowCreateModal(true)
  }

  // Tag helper
  const addTag = () => {
    if (formTagInput.trim() && !formTags.includes(formTagInput.trim())) {
      setFormTags([...formTags, formTagInput.trim().toLowerCase()])
      setFormTagInput('')
    }
  }

  const removeTag = (t) => {
    setFormTags(formTags.filter(x => x !== t))
  }

  // Bulk actions
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(paginatedFeedback.map(f => f.id))
    } else {
      setSelectedIds([])
    }
  }

  const toggleSelectOne = (id) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  // CSV file upload handler
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const text = event.target?.result
      if (typeof text === 'string') {
        const parsed = parseFeedbackCSV(text)
        if (parsed.success) {
          setCsvPreview(parsed)
          setCsvError('')
        } else {
          setCsvError(parsed.error || 'Failed to parse CSV file.')
          setCsvPreview(null)
        }
      }
    }
    reader.readAsText(file)
  }

  const handleRetryBatchAi = async () => {
    if (!csvBatchSummary?.batchId || !isValidObjectId(currentWorkspace?.id)) return
    setIsRetryingBatchAi(true)
    try {
      const res = await feedbackService.retryBatchAi(csvBatchSummary.batchId, currentWorkspace.id)
      addToast(`Re-queued ${res.requeuedRows} failed/rate-limited items for AI analysis`, 'success')
      const fresh = await feedbackService.getFeedbackList({ workspaceId: currentWorkspace.id })
      if (fresh?.items) {
        setBackendFeedback(fresh.items.map(mapBackendItem))
      }
    } catch (err) {
      addToast(err?.message || 'Failed to retry batch AI analysis', 'error')
    } finally {
      setIsRetryingBatchAi(false)
    }
  }

  const confirmCSVImport = async () => {
    if (csvPreview && csvPreview.records.length > 0) {
      if (isBackendConfigured() && isValidObjectId(currentWorkspace?.id)) {
        try {
          const res = await feedbackService.batchImport(csvPreview.records, currentWorkspace.id)
          const accepted = res?.acceptedRows ?? res?.summary?.acceptedRows ?? csvPreview.records.length
          const batchId = res?.batchId || res?.batch_id
          if (batchId) {
            sessionStorage.setItem('productmind_active_batch_id', batchId)
            setCsvBatchSummary({
              batchId,
              totalRows: res.totalRows || csvPreview.records.length,
              acceptedRows: accepted,
              rejectedRows: res.rejectedRows || 0,
              duplicateRows: res.duplicateRows || 0,
            })
          }
          addToast(`Imported ${accepted} feedback records into workspace (AI queue started)`, 'success')
          const fresh = await feedbackService.getFeedbackList({ workspaceId: currentWorkspace.id })
          if (fresh?.items) {
            setBackendFeedback(fresh.items.map(mapBackendItem))
          }
        } catch (err) {
          addToast(err?.message || 'CSV batch import failed on backend', 'error')
          return
        }
      } else {
        importFeedbackBatch(csvPreview.records)
        addToast(`Imported ${csvPreview.records.length} records locally`, 'info')
      }
      setShowCSVModal(false)
      setCsvPreview(null)
    }
  }

  const downloadSample = () => {
    const sample = generateSampleCSV()
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'product_mind_sample_feedback.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const exportCurrentFiltered = () => {
    const csvContent = exportFeedbackToCSV(filteredFeedback)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `feedback_export_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    addToast(`Exported ${filteredFeedback.length} feedback items to CSV`, 'success')
  }

  const rootRef = useRef(null)

  const handleCursorMove = (e) => {
    if (!rootRef.current) return
    rootRef.current.style.setProperty('--fb-mx', `${e.clientX}px`)
    rootRef.current.style.setProperty('--fb-my', `${e.clientY}px`)
  }

  const formatRecordCode = (rawId) => {
    const s = String(rawId || '1000')
    if (/^fb[-_]/i.test(s)) return s.toUpperCase()
    return `FB-${s.slice(-4).toUpperCase()}`
  }

  const getSentimentChipClass = (sentiment) => {
    const s = String(sentiment || '').toLowerCase()
    if (s === 'positive') return 'fb-chip fb-chip-positive'
    if (s === 'negative') return 'fb-chip fb-chip-negative'
    return 'fb-chip fb-chip-neutral'
  }

  const getPriorityChipClass = (priority) => {
    const p = String(priority || '').toLowerCase()
    if (p === 'urgent') return 'fb-chip fb-chip-negative'
    if (p === 'high') return 'fb-chip fb-chip-caution'
    if (p === 'medium') return 'fb-chip fb-chip-electric'
    return 'fb-chip fb-chip-neutral'
  }

  const getAiStatusMeta = (item) => {
    const isCompleted = Boolean(item.analysis) || item.aiStatus === AI_STATUS.COMPLETED
    if (isCompleted) return { label: 'Analyzed', cls: 'fb-chip fb-chip-positive' }
    if (item.aiStatus === AI_STATUS.ANALYZING || item.aiStatus === AI_STATUS.QUEUED) {
      return { label: 'In Flight', cls: 'fb-chip fb-chip-electric' }
    }
    if (item.aiStatus === AI_STATUS.RATE_LIMITED) {
      return { label: 'Rate Limited', cls: 'fb-chip fb-chip-caution' }
    }
    if (item.aiStatus === AI_STATUS.FAILED) {
      return { label: 'Failed', cls: 'fb-chip fb-chip-negative' }
    }
    return { label: 'Awaiting Analysis', cls: 'fb-chip fb-chip-caution' }
  }

  const workspaceSubtitle = `${currentWorkspace?.name || 'Demo workspace'} · Customer evidence`

  const renderModalShell = ({ isOpen, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) => {
    if (!isOpen) return null
    const modalContent = (
      <div
        className="fb-modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-3 sm:p-6 sm:pt-20 sm:pb-6 bg-black/65 backdrop-blur-md"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
      >
        <div
          className={`fb-modal-panel w-full ${maxWidth} max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-6.5rem)] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-[8px]`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--fb-border)] shrink-0">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[var(--fb-foreground)] truncate">{title}</h3>
              {subtitle && (
                <p className="text-[11px] font-mono text-[var(--fb-muted-foreground)] mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[6px] text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)] hover:bg-[var(--fb-secondary)] transition-colors cursor-pointer shrink-0"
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
    <div ref={rootRef} onMouseMove={handleCursorMove} className="fb-root">
      <div className="fb-ambient-backdrop" aria-hidden="true" />
      <div className="fb-cursor-spotlight" aria-hidden="true" />

      <div className="fb-content space-y-5 max-w-7xl mx-auto">
        {/* Section 1: Navigation Switcher & Header */}
        <div className="fb-stagger-1 space-y-4">
          {/* Navigation Switcher */}
          <div className="flex items-center gap-2 flex-wrap border-b border-[var(--fb-border)] pb-2.5">
            <button
              type="button"
              onClick={() => handleTabChange('feedback')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] text-[12px] font-medium transition-colors cursor-pointer ${
                activeTab === 'feedback'
                  ? 'bg-[var(--fb-secondary)] text-[var(--fb-foreground)] border border-[var(--fb-border)]'
                  : 'text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)] hover:bg-[var(--fb-secondary)]'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span>Feedback Records & Triage</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('insights')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] text-[12px] font-medium transition-colors cursor-pointer ${
                activeTab === 'insights'
                  ? 'bg-[var(--fb-secondary)] text-[var(--fb-foreground)] border border-[var(--fb-border)]'
                  : 'text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)] hover:bg-[var(--fb-secondary)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Insights & Clustering</span>
              <span className="font-mono text-[9px] px-1.5 py-0.5 rounded-[4px] text-[var(--fb-primary)] border border-[color-mix(in_oklch,var(--fb-primary)_35%,transparent)] bg-[color-mix(in_oklch,var(--fb-primary)_10%,transparent)]">
                NLP Intelligence
              </span>
            </button>
          </div>

          {activeTab === 'feedback' && (
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[1.3px] text-[var(--fb-muted-foreground)] mb-1">
                  [INTELLIGENCE CORPUS]
                </div>
                <h2 className="text-[24px] sm:text-[27px] font-semibold tracking-[-0.025em] text-[var(--fb-foreground)] leading-tight">
                  Customer Feedback Explorer
                </h2>
                <p className="text-[13px] text-[var(--fb-muted-foreground)] mt-1 fb-tabular">
                  {aiStats.completed} / {aiStats.total} records analyzed · Customer signals, without the noise.
                </p>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                <Link to="/aggregation" className="fb-btn-outline">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Clusters</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setShowCSVModal(true)}
                  className="fb-btn-outline"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import CSV</span>
                </button>

                <button
                  type="button"
                  onClick={exportCurrentFiltered}
                  className="fb-btn-outline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetForm()
                    setEditingItem(null)
                    setShowCreateModal(true)
                  }}
                  className="fb-btn-primary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Feedback</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {activeTab === 'insights' ? (
          <InsightsPage />
        ) : (
          <>
            {/* CSV Batch Ingestion & AI Queue Banner */}
            {csvBatchSummary && (
              <div className="fb-surface p-4 border-[color-mix(in_oklch,var(--fb-primary)_35%,transparent)]">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileSpreadsheet className="w-4 h-4 text-[var(--fb-primary)]" />
                      <span className="text-[13px] font-semibold text-[var(--fb-foreground)]">
                        CSV Ingestion & Automatic AI Pipeline
                      </span>
                      {csvBatchProgress && (
                        <span className={`fb-chip font-mono text-[10px] ${
                          csvBatchProgress.isDone
                            ? (csvBatchProgress.failedOrRateLimited > 0 ? 'fb-chip-caution' : 'fb-chip-positive')
                            : 'fb-chip-primary'
                        }`}>
                          {!csvBatchProgress.isDone
                            ? `Processing Queue (${csvBatchProgress.percent}%)`
                            : csvBatchProgress.failedOrRateLimited > 0
                            ? `Completed with ${csvBatchProgress.failedOrRateLimited} pending/failed`
                            : 'AI Analysis Complete (100%)'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-[11px] font-mono text-[var(--fb-muted-foreground)] flex-wrap fb-tabular">
                      <span>Total Rows: <strong className="text-[var(--fb-foreground)]">{csvBatchSummary.totalRows}</strong></span>
                      <span className="text-[var(--fb-positive)]">Imported: <strong>{csvBatchSummary.acceptedRows}</strong></span>
                      {csvBatchSummary.rejectedRows > 0 && (
                        <span className="text-[var(--fb-destructive)]">Invalid: <strong>{csvBatchSummary.rejectedRows}</strong></span>
                      )}
                      {csvBatchSummary.duplicateRows > 0 && (
                        <span className="text-[var(--fb-caution)]">Duplicates: <strong>{csvBatchSummary.duplicateRows}</strong></span>
                      )}
                      {csvBatchProgress && (
                        <span>AI Analyzed: <strong className="text-[var(--fb-foreground)]">{csvBatchProgress.completed} / {csvBatchProgress.total}</strong></span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {csvBatchProgress && csvBatchProgress.failedOrRateLimited > 0 && !csvBatchProgress.inFlight && (
                      <button
                        type="button"
                        disabled={isRetryingBatchAi}
                        onClick={handleRetryBatchAi}
                        className="fb-btn-outline text-[11px]"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRetryingBatchAi ? 'animate-spin' : ''}`} />
                        <span>{isRetryingBatchAi ? 'Re-queueing...' : 'Retry Failed'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        sessionStorage.removeItem('productmind_active_batch_id')
                        setCsvBatchSummary(null)
                      }}
                      className="p-1 rounded-[5px] text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)] hover:bg-[var(--fb-secondary)] cursor-pointer"
                      title="Dismiss Banner"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Section 2: 4-Card KPI Metric Row */}
            <div className="fb-stagger-2 grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* 1. AI Analyzed */}
              <button
                type="button"
                onClick={() => {
                  setSelectedAiStatus(prev => (prev === 'Completed' ? 'All' : 'Completed'))
                  setCurrentPage(1)
                }}
                className={`fb-kpi-card ${selectedAiStatus === 'Completed' ? 'is-active' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--fb-muted-foreground)]">AI Analyzed</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--fb-positive)]" />
                </div>
                <div className="mt-2 fb-kpi-value">{aiStats.completed}</div>
                <p className="text-[11px] text-[var(--fb-muted-foreground)] mt-1">
                  Customer feedback records
                </p>
              </button>

              {/* 2. Total Corpus */}
              <button
                type="button"
                onClick={() => {
                  setSelectedAiStatus('All')
                  setCurrentPage(1)
                }}
                className={`fb-kpi-card ${selectedAiStatus === 'All' ? 'is-active' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--fb-muted-foreground)]">Total Corpus</span>
                  <MessageSquareText className="w-3.5 h-3.5 text-[var(--fb-primary)]" />
                </div>
                <div className="mt-2 fb-kpi-value">{aiStats.total}</div>
                <p className="text-[11px] text-[var(--fb-muted-foreground)] mt-1">
                  Customer feedback records
                </p>
              </button>

              {/* 3. In-Flight AI */}
              <button
                type="button"
                onClick={() => {
                  setSelectedAiStatus(prev => (prev === 'Analyzing' ? 'All' : 'Analyzing'))
                  setCurrentPage(1)
                }}
                className={`fb-kpi-card ${selectedAiStatus === 'Analyzing' ? 'is-active' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--fb-muted-foreground)]">In-Flight AI</span>
                  <Brain className="w-3.5 h-3.5 text-[var(--fb-electric)]" />
                </div>
                <div className="mt-2 fb-kpi-value">{aiStats.analyzing}</div>
                <p className="text-[11px] text-[var(--fb-muted-foreground)] mt-1">
                  Customer feedback records
                </p>
              </button>

              {/* 4. Awaiting Analysis */}
              <button
                type="button"
                onClick={() => {
                  setSelectedAiStatus(prev => (prev === 'Pending' ? 'All' : 'Pending'))
                  setCurrentPage(1)
                }}
                className={`fb-kpi-card ${selectedAiStatus === 'Pending' ? 'is-active' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--fb-muted-foreground)]">Awaiting Analysis</span>
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--fb-caution)]" />
                </div>
                <div className="mt-2 fb-kpi-value">{aiStats.pending}</div>
                <p className="text-[11px] text-[var(--fb-muted-foreground)] mt-1">
                  Customer feedback records
                </p>
              </button>
            </div>

            {/* Section 3: Filter & View Toolbar */}
            <div className="fb-stagger-3 fb-surface p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {/* Compact Search Input */}
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-[var(--fb-muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={e => {
                      setSearchTerm(e.target.value)
                      setCurrentPage(1)
                    }}
                    placeholder="Search feedback, customers, or companies..."
                    className="fb-control w-full pl-8 pr-3 placeholder:text-[var(--fb-muted-foreground)]"
                  />
                </div>

                {/* Category Dropdown */}
                <select
                  aria-label="Filter by category"
                  value={selectedCategory}
                  onChange={e => {
                    setSelectedCategory(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="fb-control px-2.5 cursor-pointer"
                >
                  <option value="All">All categories</option>
                  {categories.filter(c => c !== 'All').map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                {/* Sentiment Dropdown */}
                <select
                  aria-label="Filter by sentiment"
                  value={selectedSentiment}
                  onChange={e => {
                    setSelectedSentiment(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="fb-control px-2.5 cursor-pointer"
                >
                  <option value="All">All sentiment</option>
                  {sentiments.filter(s => s !== 'All').map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                {/* AI Status Dropdown */}
                <select
                  aria-label="Filter by AI status"
                  value={selectedAiStatus}
                  onChange={e => {
                    setSelectedAiStatus(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="fb-control px-2.5 cursor-pointer"
                >
                  <option value="All">All status</option>
                  <option value="Completed">Analyzed ({aiStats.completed})</option>
                  <option value="Analyzing">In Flight ({aiStats.analyzing})</option>
                  <option value="Pending">Awaiting Analysis ({aiStats.pending})</option>
                </select>

                {/* Ghost Clear Filters */}
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters}
                  className="px-2.5 py-1.5 rounded-[6px] text-[12px] font-medium text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)] hover:bg-[var(--fb-secondary)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  Clear filters
                </button>

                {/* Right-aligned View Switch: Table | Card */}
                <div className="ml-auto inline-flex items-center p-0.5 rounded-[6px] border border-[var(--fb-border)] bg-[var(--fb-background)]">
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer ${
                      viewMode === 'table'
                        ? 'bg-[color-mix(in_oklch,var(--fb-primary)_16%,transparent)] text-[var(--fb-foreground)]'
                        : 'text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)]'
                    }`}
                  >
                    <TableIcon className="w-3.5 h-3.5" />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('card')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer ${
                      viewMode === 'card'
                        ? 'bg-[color-mix(in_oklch,var(--fb-primary)_16%,transparent)] text-[var(--fb-foreground)]'
                        : 'text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Card</span>
                  </button>
                </div>
              </div>

              {/* Bulk Selection Bar */}
              {selectedIds.length > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--fb-border)] text-[12px]">
                  <span className="font-mono text-[11px] text-[var(--fb-primary)] fb-tabular">
                    {selectedIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      bulkDeleteFeedback(selectedIds)
                      setSelectedIds([])
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-[11px] font-medium text-[var(--fb-destructive)] bg-[color-mix(in_oklch,var(--fb-destructive)_12%,transparent)] hover:bg-[color-mix(in_oklch,var(--fb-destructive)_20%,transparent)] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete Selected</span>
                  </button>
                </div>
              )}
            </div>

            {/* Section 4: Data Table / Card View / Skeleton Loading */}
            <div className="fb-stagger-4 space-y-4">
              {isLoadingBackendFeedback && backendFeedback === null ? (
                <div className="fb-table-panel p-4 space-y-3" aria-label="Loading feedback records">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="grid grid-cols-[1.8fr_1fr_0.8fr_0.7fr_0.7fr_0.8fr] gap-4 items-center py-2">
                      <div className="space-y-1.5">
                        <div className="fb-skeleton-bar h-3.5 w-3/4" />
                        <div className="fb-skeleton-bar h-2.5 w-1/3" />
                      </div>
                      <div className="fb-skeleton-bar h-3 w-2/3" />
                      <div className="fb-skeleton-bar h-5 w-20 rounded-full" />
                      <div className="fb-skeleton-bar h-5 w-16 rounded-full" />
                      <div className="fb-skeleton-bar h-5 w-14 rounded-full" />
                      <div className="fb-skeleton-bar h-5 w-20 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : filteredFeedback.length === 0 ? (
                <div className="fb-table-panel p-12 text-center">
                  <MessageSquareText className="w-10 h-10 text-[var(--fb-muted-foreground)] opacity-45 mx-auto mb-3" />
                  <h3 className="text-[14px] font-semibold text-[var(--fb-foreground)]">
                    No feedback records match your filters
                  </h3>
                  <p className="text-[12px] text-[var(--fb-muted-foreground)] mt-1 max-w-sm mx-auto">
                    Try adjusting your search query, clearing filters, or adding new customer records.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="fb-btn-outline mt-4"
                  >
                    Clear filters
                  </button>
                </div>
              ) : viewMode === 'table' ? (
                <div className="fb-table-panel">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="fb-table-head-row">
                          <th className="fb-table-th w-8">
                            <input
                              type="checkbox"
                              aria-label="Select all visible records"
                              onChange={handleSelectAll}
                              checked={selectedIds.length === paginatedFeedback.length && paginatedFeedback.length > 0}
                              className="rounded border-[var(--fb-border)] accent-[var(--fb-primary)] cursor-pointer"
                            />
                          </th>
                          <th className="fb-table-th">Feedback record</th>
                          <th className="fb-table-th">Customer</th>
                          <th className="fb-table-th">Category</th>
                          <th className="fb-table-th">Sentiment</th>
                          <th className="fb-table-th">Priority</th>
                          <th className="fb-table-th">AI Status</th>
                          <th className="fb-table-th text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedFeedback.map(item => {
                          const isTicket = item.sourceType === 'support_ticket' || item.source_type === 'support_ticket'
                          const aiMeta = getAiStatusMeta(item)
                          return (
                            <tr key={item.id} className="fb-table-row">
                              <td className="py-3 px-3.5 align-middle">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${item.title}`}
                                  checked={selectedIds.includes(item.id)}
                                  onChange={() => toggleSelectOne(item.id)}
                                  className="rounded border-[var(--fb-border)] accent-[var(--fb-primary)] cursor-pointer"
                                />
                              </td>
                              <td className="py-3 px-3.5 max-w-sm">
                                <div className="fb-row-shift flex flex-col">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenInspect(item)}
                                    className="fb-row-title text-left text-[12px] line-clamp-1 cursor-pointer"
                                  >
                                    {item.title}
                                  </button>
                                  <span className="font-mono text-[10px] text-[var(--fb-muted-foreground)] mt-0.5 fb-tabular">
                                    {isTicket ? 'Support Ticket' : 'Feedback'} · {formatRecordCode(item.id)}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-3.5">
                                <div className="text-[12px] font-medium text-[var(--fb-foreground)] whitespace-nowrap">
                                  {item.customer}
                                </div>
                                <div className="text-[10.5px] text-[var(--fb-muted-foreground)] whitespace-nowrap">
                                  {item.company}
                                </div>
                              </td>
                              <td className="py-3 px-3.5">
                                <span className="fb-chip fb-chip-primary">{item.category}</span>
                              </td>
                              <td className="py-3 px-3.5">
                                <span className={getSentimentChipClass(item.sentiment)}>
                                  {item.sentiment}
                                </span>
                              </td>
                              <td className="py-3 px-3.5">
                                <span className={getPriorityChipClass(item.priority)}>
                                  {item.priority}
                                </span>
                              </td>
                              <td className="py-3 px-3.5">
                                <span className={`font-mono text-[10.5px] ${aiMeta.cls}`}>
                                  {aiMeta.label}
                                </span>
                              </td>
                              <td className="py-3 px-3.5 text-right">
                                <div className="fb-row-actions inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenInspect(item)}
                                    className="p-1.5 rounded-[5px] text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)] hover:bg-[var(--fb-background)] cursor-pointer transition-colors"
                                    title="Inspect Feedback & AI Classification"
                                    aria-label={`Inspect ${item.title}`}
                                  >
                                    <Search className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleEdit(item)}
                                    className="p-1.5 rounded-[5px] text-[var(--fb-muted-foreground)] hover:text-[var(--fb-foreground)] hover:bg-[var(--fb-background)] cursor-pointer transition-colors"
                                    title="Edit Feedback"
                                    aria-label={`Edit ${item.title}`}
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteFeedback(item.id)}
                                    className="p-1.5 rounded-[5px] text-[var(--fb-muted-foreground)] hover:text-[var(--fb-destructive)] hover:bg-[color-mix(in_oklch,var(--fb-destructive)_12%,transparent)] cursor-pointer transition-colors"
                                    title="Delete Feedback"
                                    aria-label={`Delete ${item.title}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* Card View: Responsive 2-column grid */
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {paginatedFeedback.map(item => {
                    const aiMeta = getAiStatusMeta(item)
                    return (
                      <div key={item.id} className="fb-grid-card flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className={getSentimentChipClass(item.sentiment)}>
                              {item.sentiment}
                            </span>
                            <span className={`font-mono text-[10px] ${aiMeta.cls}`}>
                              {aiMeta.label}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenInspect(item)}
                            className="text-[14px] font-semibold text-[var(--fb-foreground)] hover:text-[var(--fb-primary)] text-left line-clamp-1 transition-colors cursor-pointer"
                          >
                            {item.title}
                          </button>

                          <p className="text-[12px] text-[var(--fb-muted-foreground)] mt-1.5 leading-relaxed line-clamp-2 italic">
                            &ldquo;{item.description || 'No description provided.'}&rdquo;
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[var(--fb-border)] flex items-center justify-between gap-3">
                          <div className="text-[11px] text-[var(--fb-muted-foreground)] truncate">
                            <span className="text-[var(--fb-foreground)] font-medium">{item.customer}</span>
                            <span> · {item.company}</span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenInspect(item)}
                              className="fb-btn-outline py-1 px-2.5 text-[11px]"
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFeedback(item.id)}
                              className="p-1.5 rounded-[5px] text-[var(--fb-muted-foreground)] hover:text-[var(--fb-destructive)] hover:bg-[color-mix(in_oklch,var(--fb-destructive)_12%,transparent)] cursor-pointer transition-colors"
                              title="Delete Feedback"
                              aria-label={`Delete ${item.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Section 5: Pagination */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="font-mono text-[11px] text-[var(--fb-muted-foreground)] fb-tabular">
                  {filteredFeedback.length} records · Page {currentPage} of {totalPages}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Records per page"
                    value={pageSize}
                    onChange={e => {
                      setPageSize(Number(e.target.value))
                      setCurrentPage(1)
                    }}
                    className="fb-control px-2.5 font-mono text-[11px] fb-tabular cursor-pointer"
                  >
                    <option value={5}>5 / page</option>
                    <option value={8}>8 / page</option>
                    <option value={15}>15 / page</option>
                    <option value={30}>30 / page</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="fb-btn-outline text-[11px]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="fb-btn-outline text-[11px]"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Create / Edit Feedback Modal */}
            {renderModalShell({
              isOpen: showCreateModal,
              onClose: () => {
                setShowCreateModal(false)
                setEditingItem(null)
              },
              title: editingItem ? 'Edit Feedback Record' : 'Record New Customer Feedback',
              subtitle: workspaceSubtitle,
              maxWidth: 'max-w-xl',
              children: (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                      Title *
                    </label>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={e => handleTitleChange(e.target.value)}
                      placeholder="e.g. Slow table rendering with 5,000+ customer records"
                      className="fb-control w-full px-3"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                      Quote / Description
                    </label>
                    <textarea
                      rows={3}
                      value={formDescription}
                      onChange={e => setFormDescription(e.target.value)}
                      placeholder="What specifically happened? What pain or opportunity was described?"
                      className="w-full px-3 py-2 text-[12px] rounded-[6px] bg-[var(--fb-background)] border border-[var(--fb-border)] text-[var(--fb-foreground)] focus:outline-none focus:border-[color-mix(in_oklch,var(--fb-primary)_65%,transparent)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                        Customer Name
                      </label>
                      <input
                        type="text"
                        value={formCustomer}
                        onChange={e => setFormCustomer(e.target.value)}
                        placeholder="e.g. Maya Singh"
                        className="fb-control w-full px-3"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                        Company / Account
                      </label>
                      <input
                        type="text"
                        value={formCompany}
                        onChange={e => setFormCompany(e.target.value)}
                        placeholder="e.g. Northstar Labs"
                        className="fb-control w-full px-3"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                        Category
                      </label>
                      <select
                        value={formCategory}
                        onChange={e => setFormCategory(e.target.value)}
                        className="fb-control w-full px-2.5"
                      >
                        {categories.filter(c => c !== 'All').map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                        Sentiment
                      </label>
                      <select
                        value={formSentiment}
                        onChange={e => setFormSentiment(e.target.value)}
                        className="fb-control w-full px-2.5"
                      >
                        <option value="Positive">Positive</option>
                        <option value="Neutral">Neutral</option>
                        <option value="Negative">Negative</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                        Priority
                      </label>
                      <select
                        value={formPriority}
                        onChange={e => setFormPriority(e.target.value)}
                        className="fb-control w-full px-2.5"
                      >
                        <option value="Urgent">Urgent</option>
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                        Source Type
                      </label>
                      <select
                        value={formSourceType}
                        onChange={e => setFormSourceType(e.target.value)}
                        className="fb-control w-full px-2.5"
                      >
                        <option value="manual">Customer Feedback (Manual)</option>
                        <option value="support_ticket">Support Ticket</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                        Associated Feature
                      </label>
                      <select
                        value={formLinkedFeatureId}
                        onChange={e => setFormLinkedFeatureId(e.target.value)}
                        className="fb-control w-full px-2.5"
                      >
                        <option value="">None (Unlinked)</option>
                        {features.map(f => (
                          <option key={f.id} value={f.id}>{f.name} (Score: {f.score.toFixed(2)})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[var(--fb-muted-foreground)] mb-1">
                      Smart Tags
                    </label>
                    <div className="flex gap-2 mb-2">
                      <input
                        type="text"
                        value={formTagInput}
                        onChange={e => setFormTagInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addTag())}
                        placeholder="Type tag and press Enter"
                        className="fb-control flex-1 px-3"
                      />
                      <button type="button" onClick={addTag} className="fb-btn-outline">Add</button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {formTags.map(tag => (
                        <span key={tag} className="fb-chip fb-chip-primary font-mono text-[10px]">
                          #{tag}
                          <button type="button" onClick={() => removeTag(tag)} className="hover:text-[var(--fb-destructive)] cursor-pointer">×</button>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--fb-border)] flex justify-end gap-2">
                    <button type="button" onClick={() => setShowCreateModal(false)} className="fb-btn-outline">
                      Cancel
                    </button>
                    <button type="button" onClick={() => handleSaveFeedback(false)} className="fb-btn-primary">
                      {editingItem ? 'Save Changes' : 'Create Record'}
                    </button>
                  </div>
                </div>
              ),
            })}

            {/* Duplicate Detection Warning Modal */}
            {renderModalShell({
              isOpen: !!showDuplicateWarning,
              onClose: () => setShowDuplicateWarning(null),
              title: 'Potential Duplicate Feedback Detected',
              subtitle: 'Similarity engine identified matching records in your workspace',
              maxWidth: 'max-w-lg',
              children: (
                <div className="space-y-4">
                  <div className="p-3 rounded-[6px] bg-[color-mix(in_oklch,var(--fb-caution)_10%,transparent)] border border-[color-mix(in_oklch,var(--fb-caution)_28%,transparent)] text-[12px] flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[var(--fb-caution)] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[var(--fb-foreground)]">Similar Customer Request Found</p>
                      <p className="text-[var(--fb-muted-foreground)] mt-0.5 leading-relaxed">
                        Consider consolidating this feedback or linking to the existing master feature.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {showDuplicateWarning?.map(({ feedback: dup, similarity }) => (
                      <div key={dup.id} className="p-3 rounded-[6px] bg-[var(--fb-background)] border border-[var(--fb-border)] text-[12px]">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-semibold text-[var(--fb-foreground)]">{dup.title}</span>
                          <Badge variant="warning">{similarity}% Match</Badge>
                        </div>
                        <p className="text-[var(--fb-muted-foreground)] line-clamp-2">{dup.description}</p>
                        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--fb-muted-foreground)] mt-2">
                          <span>{dup.customer} ({dup.company})</span>
                          <span>{formatRecordCode(dup.id)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[var(--fb-border)] flex justify-end gap-2">
                    <button type="button" onClick={() => setShowDuplicateWarning(null)} className="fb-btn-outline">
                      Cancel & Review
                    </button>
                    <button type="button" onClick={() => handleSaveFeedback(true)} className="fb-btn-primary">
                      Proceed Anyway
                    </button>
                  </div>
                </div>
              ),
            })}

            {/* CSV Import Modal */}
            {renderModalShell({
              isOpen: showCSVModal,
              onClose: () => {
                setShowCSVModal(false)
                setCsvPreview(null)
                setCsvError('')
              },
              title: 'Import Customer Feedback via CSV',
              subtitle: 'Batch upload with automatic column mapping, validation, and smart tagging',
              maxWidth: 'max-w-lg',
              children: (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 rounded-[6px] bg-[var(--fb-background)] border border-[var(--fb-border)] text-[12px]">
                    <div className="flex items-center gap-2.5">
                      <FileSpreadsheet className="w-4 h-4 text-[var(--fb-primary)]" />
                      <div>
                        <p className="font-semibold text-[var(--fb-foreground)]">Need a CSV template?</p>
                        <p className="text-[11px] text-[var(--fb-muted-foreground)]">Download formatted sample headers</p>
                      </div>
                    </div>
                    <button type="button" onClick={downloadSample} className="fb-btn-outline text-[11px]">
                      <Download className="w-3.5 h-3.5" />
                      <span>Sample CSV</span>
                    </button>
                  </div>

                  <div className="border border-dashed border-[var(--fb-border)] rounded-[7px] p-6 text-center hover:border-[color-mix(in_oklch,var(--fb-primary)_50%,transparent)] transition-colors">
                    <Upload className="w-7 h-7 text-[var(--fb-muted-foreground)] mx-auto mb-2" />
                    <p className="text-[12px] font-medium text-[var(--fb-foreground)]">
                      Select a .csv export file to import
                    </p>
                    <input
                      type="file"
                      accept=".csv"
                      onChange={handleFileUpload}
                      className="mt-3 block w-full text-[11px] text-[var(--fb-muted-foreground)] file:mr-3 file:py-1.5 file:px-3 file:rounded-[5px] file:border file:border-[var(--fb-border)] file:text-[11px] file:font-medium file:bg-[var(--fb-secondary)] file:text-[var(--fb-foreground)] cursor-pointer"
                    />
                  </div>

                  {csvError && (
                    <div className="p-3 rounded-[6px] bg-[color-mix(in_oklch,var(--fb-destructive)_12%,transparent)] border border-[color-mix(in_oklch,var(--fb-destructive)_28%,transparent)] text-[12px] text-[var(--fb-destructive)]">
                      {csvError}
                    </div>
                  )}

                  {csvPreview && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-medium text-[var(--fb-positive)] flex items-center gap-1.5 fb-tabular">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Validated {csvPreview.records.length} records ready to import</span>
                        </span>
                        {csvPreview.errors.length > 0 && (
                          <span className="text-[var(--fb-caution)] text-[11px] fb-tabular">{csvPreview.errors.length} skipped</span>
                        )}
                      </div>

                      <div className="max-h-44 overflow-y-auto border border-[var(--fb-border)] rounded-[6px] divide-y divide-[var(--fb-border)]">
                        {csvPreview.records.slice(0, 5).map((r, i) => (
                          <div key={i} className="p-2.5 text-[12px]">
                            <p className="font-medium text-[var(--fb-foreground)] line-clamp-1">{r.title}</p>
                            <p className="text-[11px] text-[var(--fb-muted-foreground)]">{r.customer} · {r.category} · {r.priority}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-[var(--fb-border)] flex justify-end gap-2">
                    <button type="button" onClick={() => setShowCSVModal(false)} className="fb-btn-outline">
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!csvPreview || csvPreview.records.length === 0}
                      onClick={confirmCSVImport}
                      className="fb-btn-primary"
                    >
                      Confirm Import ({csvPreview?.records?.length || 0})
                    </button>
                  </div>
                </div>
              ),
            })}

            {/* Feedback Detail & AI Classification Inspection Modal */}
            {inspectingFeedbackItem && renderModalShell({
              isOpen: Boolean(inspectingFeedbackItem),
              onClose: () => setInspectingFeedbackItem(null),
              title: 'Feedback Detail & AI Classification',
              subtitle: `${formatRecordCode(inspectingFeedbackItem.id)} · ${inspectingFeedbackItem.customer} (${inspectingFeedbackItem.company})`,
              maxWidth: 'max-w-2xl',
              children: (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={getSentimentChipClass(inspectingFeedbackItem.sentiment)}>
                      {inspectingFeedbackItem.sentiment}
                    </span>
                    <span className={getPriorityChipClass(inspectingFeedbackItem.priority)}>
                      {inspectingFeedbackItem.priority} Priority
                    </span>
                    <span className="fb-chip fb-chip-primary">{inspectingFeedbackItem.category}</span>
                  </div>

                  <h4 className="text-[16px] font-semibold text-[var(--fb-foreground)] leading-snug">
                    {inspectingFeedbackItem.title}
                  </h4>

                  {/* Large Quoted Customer Statement */}
                  <div className="p-4 rounded-[7px] bg-[var(--fb-background)] border border-[var(--fb-border)] space-y-1.5">
                    <span className="font-mono text-[9.5px] uppercase tracking-[1px] text-[var(--fb-muted-foreground)] block">
                      Customer Statement
                    </span>
                    <p className="text-[13px] text-[var(--fb-foreground)] leading-relaxed italic">
                      &ldquo;{inspectingFeedbackItem.description || 'No detailed quote captured.'}&rdquo;
                    </p>
                    <div className="pt-1 font-mono text-[10.5px] text-[var(--fb-muted-foreground)]">
                      {inspectingFeedbackItem.customer} · {inspectingFeedbackItem.company} · {inspectingFeedbackItem.date}
                    </div>
                  </div>

                  {/* Inner Feedback Intelligence Agent Card */}
                  <div className="fb-agent-card p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[var(--fb-primary)]" />
                        <span className="text-[12.5px] font-semibold text-[var(--fb-foreground)]">
                          Feedback Intelligence Agent
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isLoadingAnalysis}
                        onClick={() => handleRunAIAnalysis(Boolean(aiAnalysis))}
                        className="fb-btn-primary py-1.5 px-3 text-[11px]"
                      >
                        {isLoadingAnalysis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isLoadingAnalysis
                            ? 'Analyzing...'
                            : aiAnalysis
                            ? 'Re-analyze with AI'
                            : 'Analyze with AI'}
                        </span>
                      </button>
                    </div>

                    {analysisError && (
                      <div className="p-2.5 rounded-[6px] bg-[color-mix(in_oklch,var(--fb-destructive)_12%,transparent)] border border-[color-mix(in_oklch,var(--fb-destructive)_28%,transparent)] text-[11.5px] text-[var(--fb-destructive)]">
                        {analysisError}
                      </div>
                    )}

                    <AIClassificationCard
                      category={aiAnalysis?.category || inspectingFeedbackItem.category || '—'}
                      sentiment={aiAnalysis?.sentiment || inspectingFeedbackItem.sentiment || '—'}
                      sentimentExplanation={aiAnalysis?.sentiment_explanation || null}
                      mainTheme={aiAnalysis?.main_theme || null}
                      themes={aiAnalysis ? (aiAnalysis.secondary_tags || aiAnalysis.subthemes || []) : []}
                      confidence={aiAnalysis?.confidence ?? null}
                      status={
                        isLoadingAnalysis
                          ? 'Analyzing'
                          : inspectingFeedbackItem.aiStatus === 'Rate Limited'
                          ? 'Rate Limited'
                          : inspectingFeedbackItem.aiStatus === 'Queued'
                          ? 'Queued'
                          : aiAnalysis
                          ? 'Completed'
                          : (inspectingFeedbackItem.aiStatus || 'Awaiting Analysis')
                      }
                      onRetry={() => handleRunAIAnalysis(true)}
                    />

                    {aiAnalysis?.suggested_action && (
                      <div className="p-3 rounded-[6px] bg-[color-mix(in_oklch,var(--fb-positive)_10%,transparent)] border border-[color-mix(in_oklch,var(--fb-positive)_22%,transparent)] text-[12px]">
                        <span className="font-mono text-[9.5px] uppercase tracking-[1px] text-[var(--fb-positive)] block mb-1">
                          Recommended Action
                        </span>
                        <p className="text-[var(--fb-foreground)]">{aiAnalysis.suggested_action}</p>
                      </div>
                    )}

                    {aiAnalysis?.evidence && aiAnalysis.evidence.length > 0 && (
                      <div className="p-3 rounded-[6px] bg-[var(--fb-background)] border border-[var(--fb-border)] text-[12px] space-y-1.5">
                        <div className="flex items-center gap-1.5 font-mono text-[9.5px] text-[var(--fb-muted-foreground)] uppercase tracking-[1px]">
                          <Quote className="w-3 h-3 text-[var(--fb-primary)]" />
                          <span>Grounded Evidence Excerpts</span>
                        </div>
                        <ul className="list-disc list-inside space-y-1 text-[var(--fb-muted-foreground)] italic">
                          {aiAnalysis.evidence.map((quote, idx) => (
                            <li key={idx} className="line-clamp-2">&ldquo;{quote}&rdquo;</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Downstream Traceability Links */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="xs"
                      icon={Layers}
                      onClick={() => {
                        setInspectingFeedbackItem(null)
                        navigate('/aggregation')
                      }}
                    >
                      View in Feature Aggregation
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      icon={LinkIcon}
                      onClick={() => {
                        setInspectingFeedbackItem(null)
                        navigate('/prioritization')
                      }}
                    >
                      View Prioritization Matrix
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      icon={ExternalLink}
                      onClick={() => {
                        const linkedId = inspectingFeedbackItem.linkedFeatureId
                        setInspectingFeedbackItem(null)
                        if (linkedId) {
                          navigate(`/prd-generator?featureId=${linkedId}`, { state: { featureId: linkedId } })
                        } else {
                          navigate('/prd-generator')
                        }
                      }}
                    >
                      Specifications (PRDs)
                    </Button>
                  </div>

                  <div className="flex justify-end pt-3 border-t border-[var(--fb-border)]">
                    <button type="button" onClick={() => setInspectingFeedbackItem(null)} className="fb-btn-outline">
                      Close
                    </button>
                  </div>
                </div>
              ),
            })}
          </>
        )}
      </div>
    </div>
  )
}

export default FeedbackPage
