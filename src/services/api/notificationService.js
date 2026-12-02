/**
 * ProductMind AI — Workspace Notifications Service
 * Connects TopNavbar & AppContext to FastAPI /api/v1/notifications endpoints.
 */
import { apiClient, isBackendConfigured } from './apiClient'
import { API_ENDPOINTS } from './types'

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/

function isLiveWorkspace(workspaceId) {
  return isBackendConfigured() && Boolean(workspaceId) && OBJECT_ID_RE.test(workspaceId)
}

export const notificationService = {
  isLiveWorkspace,

  async listNotifications(workspaceId, limit = 30) {
    if (!isLiveWorkspace(workspaceId)) {
      return { items: [], total: 0, unreadCount: 0, isDemo: true }
    }
    const res = await apiClient.get(API_ENDPOINTS.NOTIFICATIONS.LIST, {
      params: { workspaceId, limit },
    })
    if (!res.success) {
      throw new Error(res.error || 'Failed to load workspace notifications')
    }
    const data = res.data || {}
    return {
      items: Array.isArray(data.items) ? data.items : [],
      total: data.total ?? 0,
      unreadCount: data.unreadCount ?? 0,
      isDemo: Boolean(res.isDemo),
    }
  },

  async createNotification(workspaceId, payload) {
    if (!isLiveWorkspace(workspaceId)) {
      return null
    }
    const res = await apiClient.post(
      `${API_ENDPOINTS.NOTIFICATIONS.CREATE}?workspaceId=${encodeURIComponent(workspaceId)}`,
      payload
    )
    if (!res.success) {
      throw new Error(res.error || 'Failed to create notification')
    }
    return res.data
  },

  async markAsRead(workspaceId, notificationId) {
    if (!isLiveWorkspace(workspaceId) || !OBJECT_ID_RE.test(notificationId || '')) {
      return null
    }
    const res = await apiClient.patch(
      `${API_ENDPOINTS.NOTIFICATIONS.MARK_READ(notificationId)}?workspaceId=${encodeURIComponent(workspaceId)}`,
      {}
    )
    if (!res.success) {
      throw new Error(res.error || 'Failed to mark notification as read')
    }
    return res.data
  },

  async markAllAsRead(workspaceId) {
    if (!isLiveWorkspace(workspaceId)) {
      return { success: true }
    }
    const res = await apiClient.post(
      `${API_ENDPOINTS.NOTIFICATIONS.READ_ALL}?workspaceId=${encodeURIComponent(workspaceId)}`,
      {}
    )
    if (!res.success) {
      throw new Error(res.error || 'Failed to mark all notifications as read')
    }
    return res.data
  },

  async clearAll(workspaceId) {
    if (!isLiveWorkspace(workspaceId)) {
      return { success: true }
    }
    const res = await apiClient.delete(
      `${API_ENDPOINTS.NOTIFICATIONS.CLEAR_ALL}?workspaceId=${encodeURIComponent(workspaceId)}`
    )
    if (!res.success) {
      throw new Error(res.error || 'Failed to clear notifications')
    }
    return res.data
  },
}

export default notificationService
