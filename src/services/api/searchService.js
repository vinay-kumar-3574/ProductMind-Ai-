/**
 * ProductMind AI — Global Workspace Search Service
 * Connects GlobalSearchModal to GET /api/v1/search in MongoDB Atlas.
 */
import { apiClient, isBackendConfigured } from './apiClient'
import { API_ENDPOINTS } from './types'

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/

export const searchService = {
  /**
   * Executes workspace-scoped global search across features, feedback, PRDs, and roadmap items.
   */
  async globalSearch(workspaceId, query, limit = 5) {
    const q = (query || '').trim()
    if (!q) {
      return { query: '', total: 0, features: [], feedback: [], prds: [], roadmap: [], isDemo: true }
    }

    if (!isBackendConfigured() || !workspaceId || !OBJECT_ID_RE.test(workspaceId)) {
      return { query: q, total: 0, features: [], feedback: [], prds: [], roadmap: [], isDemo: true }
    }

    const res = await apiClient.get(API_ENDPOINTS.SEARCH.GLOBAL, {
      params: {
        workspaceId,
        q,
        limit,
      },
    })

    if (!res.success) {
      const err = new Error(res.error || 'Workspace search failed')
      err.status = res.status
      throw err
    }

    const payload = res.data || {}
    return {
      query: payload.query || q,
      total: payload.total ?? 0,
      features: Array.isArray(payload.features) ? payload.features : [],
      feedback: Array.isArray(payload.feedback) ? payload.feedback : [],
      prds: Array.isArray(payload.prds) ? payload.prds : [],
      roadmap: Array.isArray(payload.roadmap) ? payload.roadmap : [],
      isDemo: Boolean(res.isDemo),
    }
  },
}

export default searchService
