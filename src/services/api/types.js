/**
 * ProductMind AI — Centralized API Types and Contracts
 * Defines standard schemas, endpoints, and request/response envelopes
 * for frontend-to-backend integration.
 */

/**
 * Standard API Response Envelope
 * @template T
 * @typedef {Object} ApiResponse
 * @property {boolean} success - Whether the request succeeded
 * @property {T} [data] - Response payload if successful
 * @property {string} [error] - Error message if failed
 * @property {number} status - HTTP status code
 * @property {boolean} isDemo - Flag indicating if response was resolved via frontend demo fallback
 * @property {string} [timestamp] - ISO timestamp of response
 */

/**
 * Configured API Endpoints matching FastAPI backend registered routes.
 */
export const API_ENDPOINTS = {
  // Authentication & Sessions
  AUTH: {
    REGISTER: '/api/v1/auth/register',
    LOGIN: '/api/v1/auth/login',
    LOGOUT: '/api/v1/auth/logout',
    SESSION: '/api/v1/auth/session',
    REFRESH: '/api/v1/auth/refresh',
    ME: '/api/v1/auth/me',
  },

  // Multi-Tenant Workspaces
  WORKSPACES: {
    LIST: '/api/v1/workspaces',
    CREATE: '/api/v1/workspaces',
    DETAIL: (id) => `/api/v1/workspaces/${id}`,
    MEMBERS: (id) => `/api/v1/workspaces/${id}/members`,
    IAM_ME: (id) => `/api/v1/workspaces/${id}/iam/me`,
    IAM_MEMBERS: (id) => `/api/v1/workspaces/${id}/iam/members`,
    IAM_MEMBER_PERMISSIONS: (id, userId) => `/api/v1/workspaces/${id}/iam/members/${userId}/permissions`,
  },

  // Customer Feedback Ingestion & Retrieval
  FEEDBACK: {
    LIST: '/api/v1/feedback',
    CREATE: '/api/v1/feedback',
    DETAIL: (id) => `/api/v1/feedback/${id}`,
    UPDATE: (id) => `/api/v1/feedback/${id}`,
    DELETE: (id) => `/api/v1/feedback/${id}`,
    BATCH_IMPORT: '/api/v1/feedback/batch',
    BATCH_STATUS: (batchId) => `/api/v1/feedback/batch/${batchId}`,
  },

  // AI Feedback Intelligence Agent
  AI_FEEDBACK: {
    ANALYZE: (id) => `/api/v1/ai/feedback/${id}/analyze`,
    ANALYSIS: (id) => `/api/v1/ai/feedback/${id}/analysis`,
    BATCH_ANALYZE: '/api/v1/ai/feedback/analyze-batch',
  },

  // AI Feature Intelligence Agent (Clustering & Deduplication)
  AI_FEATURES: {
    GROUP: '/api/v1/ai/features/group',
    GROUPS: '/api/v1/ai/features/groups',
    GROUP_DETAIL: (id) => `/api/v1/ai/features/groups/${id}`,
    GROUP_BY_ID: (id) => `/api/v1/ai/features/groups/${id}`,
    GROUP_FEEDBACK: (id) => `/api/v1/ai/features/groups/${id}/feedback`,
    DUPLICATES: '/api/v1/ai/features/detect-duplicates',
    DETECT_DUPLICATES: '/api/v1/ai/features/detect-duplicates',
    MERGE: '/api/v1/ai/features/merge',
  },

  // AI Prioritization Agent (6-Factor Scoring Engine)
  AI_PRIORITIZATION: {
    ANALYZE: '/api/v1/ai/prioritization/analyze',
    RESULTS: '/api/v1/ai/prioritization/results',
    RESULT_DETAIL: (id) => `/api/v1/ai/prioritization/results/${id}`,
    RANK: '/api/v1/ai/prioritization/rank',
  },

  // AI Product Planning Agent (PRDs & User Stories)
  AI_PLANNING: {
    GENERATE: '/api/v1/ai/planning/generate',
    GENERATE_STREAM: '/api/v1/ai/planning/generate/stream',
    GENERATE_PRD: '/api/v1/ai/planning/generate-prd',
    GENERATE_STORIES: '/api/v1/ai/planning/generate-user-stories',
    LIST: '/api/v1/ai/planning/',
    DETAIL: (id) => `/api/v1/ai/planning/${id}`,
    REVIEW: (id) => `/api/v1/ai/planning/${id}/review`,
    SECTIONS: (id) => `/api/v1/ai/planning/${id}/sections`,
    REGENERATE_SECTION: (id) => `/api/v1/ai/planning/${id}/regenerate-section`,
    VALIDATE: (id) => `/api/v1/ai/planning/${id}/validate`,
  },

  // AI Orchestrator Pipeline
  AI_ORCHESTRATOR: {
    RUN: '/api/v1/orchestrator/run',
    STATUS: (runId) => `/api/v1/orchestrator/runs/${runId}`,
    HEALTH: '/api/v1/orchestrator/health',
  },

  // Product Analytics
  ANALYTICS: {
    OVERVIEW: '/api/v1/analytics/overview',
    USAGE_TRENDS: '/api/v1/analytics/usage-trends',
    FEATURE_ADOPTION: '/api/v1/analytics/features',
    FUNNEL: '/api/v1/analytics/funnel',
    UPLOAD_DATASET: '/api/v1/analytics/datasets/upload',
    UPLOAD_BATCH: '/api/v1/analytics/events/batch',
    LIST_DATASETS: '/api/v1/analytics/datasets',
    DATASET_DETAIL: (batchId) => `/api/v1/analytics/datasets/${batchId}`,
  },

  // Conversational Product Copilot
  COPILOT: {
    CHAT: '/api/v1/copilot/chat',
    CHAT_STREAM: '/api/v1/copilot/chat/stream',
    CONVERSATIONS: '/api/v1/copilot/conversations',
    CONVERSATION: (conversationId) => `/api/v1/copilot/conversations/${conversationId}`,
    ARCHIVE: (conversationId) => `/api/v1/copilot/conversations/${conversationId}`,
  },

  // Roadmap & Execution Planning
  ROADMAP: {
    LIST: '/api/v1/roadmap/',
    CREATE: '/api/v1/roadmap/',
    DETAIL: (id) => `/api/v1/roadmap/${id}`,
    UPDATE: (id) => `/api/v1/roadmap/${id}`,
    ARCHIVE: (id) => `/api/v1/roadmap/${id}`,
    ITEMS: '/api/v1/roadmap/items',
    ITEM_CREATE: '/api/v1/roadmap/items',
    ITEM_DETAIL: (id) => `/api/v1/roadmap/items/${id}`,
    ITEM_UPDATE: (id) => `/api/v1/roadmap/items/${id}`,
    ITEM_DELETE: (id) => `/api/v1/roadmap/items/${id}`,
    CANDIDATES: '/api/v1/roadmap/candidates',
    PROMOTE_PRD: '/api/v1/roadmap/promote-prd',
  },

  // Executive Reporting & Intelligence
  REPORTS: {
    EXECUTIVE_SUMMARY: '/api/v1/reports/executive-summary',
    DELIVERY_RISK: '/api/v1/reports/delivery-risk',
    SAVED_LIST: '/api/v1/reports/saved',
    SAVED_CREATE: '/api/v1/reports/saved',
    SAVED_DETAIL: (id) => `/api/v1/reports/saved/${id}`,
    SAVED_UPDATE: (id) => `/api/v1/reports/saved/${id}`,
    SAVED_DELETE: (id) => `/api/v1/reports/saved/${id}`,
    EXPORT: '/api/v1/reports/export',
    BRIEFING: '/api/v1/reports/executive-briefing',
  },

  // Global Workspace Search
  SEARCH: {
    GLOBAL: '/api/v1/search',
  },

  // Workspace Notifications
  NOTIFICATIONS: {
    LIST: '/api/v1/notifications',
    CREATE: '/api/v1/notifications',
    MARK_READ: (id) => `/api/v1/notifications/${id}/read`,
    READ_ALL: '/api/v1/notifications/read-all',
    CLEAR_ALL: '/api/v1/notifications',
  },
}
