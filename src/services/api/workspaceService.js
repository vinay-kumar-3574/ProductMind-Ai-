/**
 * ProductMind AI — Workspace Service
 * Handles workspace listing, creation, and selection via FastAPI endpoints.
 */

import { apiClient } from './apiClient'
import { API_ENDPOINTS } from './types'

function generateSlug(name) {
  const base = (name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!base || base.length < 3) {
    return `ws-${Math.random().toString(36).substring(2, 8)}`
  }
  return base.slice(0, 60)
}

export const workspaceService = {
  /**
   * List all workspaces accessible to the authenticated user
   */
  async listWorkspaces() {
    const response = await apiClient.get(API_ENDPOINTS.WORKSPACES.LIST)
    return response.data || []
  },

  /**
   * Get details for a specific workspace
   */
  async getWorkspace(workspaceId) {
    const url = typeof API_ENDPOINTS.WORKSPACES.DETAIL === 'function'
      ? API_ENDPOINTS.WORKSPACES.DETAIL(workspaceId)
      : API_ENDPOINTS.WORKSPACES.DETAIL.replace(':id', workspaceId)
    const response = await apiClient.get(url)
    return response.data
  },

  /**
   * Create a new workspace
   */
  async createWorkspace({ name, slug, settings }) {
    const finalSlug = slug ? slug.trim().toLowerCase() : generateSlug(name)
    const payload = {
      name: name.trim(),
      slug: finalSlug,
      ...(settings ? { settings } : {}),
    }
    const response = await apiClient.post(API_ENDPOINTS.WORKSPACES.LIST, payload)
    return response.data
  },

  /**
   * Update workspace settings or name
   */
  async updateWorkspace(workspaceId, data) {
    const url = API_ENDPOINTS.WORKSPACES.DETAIL(workspaceId)
    const response = await apiClient.patch(url, data)
    return response.data
  },

  /**
   * Delete (archive) a workspace
   */
  async deleteWorkspace(workspaceId) {
    const url = API_ENDPOINTS.WORKSPACES.DETAIL(workspaceId)
    const response = await apiClient.delete(url)
    if (!response?.success) {
      throw new Error(response?.error || 'Failed to delete workspace')
    }
    return response.data
  },

  /**
   * List all members of a workspace
   */
  async getMembers(workspaceId, params = {}) {
    const url = API_ENDPOINTS.WORKSPACES.MEMBERS(workspaceId)
    const response = await apiClient.get(url, { params })
    return response.data || []
  },

  /**
   * Add an active user to the workspace by email
   */
  async addMember(workspaceId, { email, role = 'member' }) {
    const url = API_ENDPOINTS.WORKSPACES.MEMBERS(workspaceId)
    const response = await apiClient.post(url, { email, role })
    return response.data
  },

  /**
   * Update a workspace member's role (admin, member, viewer)
   */
  async updateMemberRole(workspaceId, userId, role) {
    const url = `${API_ENDPOINTS.WORKSPACES.MEMBERS(workspaceId)}/${userId}`
    const response = await apiClient.patch(url, { role })
    return response.data
  },

  /**
   * Remove a member from the workspace
   */
  async removeMember(workspaceId, userId) {
    const url = `${API_ENDPOINTS.WORKSPACES.MEMBERS(workspaceId)}/${userId}`
    const response = await apiClient.delete(url)
    return response.data
  },

  /**
   * Get current user's effective IAM permissions for a workspace
   */
  async getMyIamPermissions(workspaceId) {
    const url = API_ENDPOINTS.WORKSPACES.IAM_ME(workspaceId)
    const response = await apiClient.get(url)
    return response.data
  },

  /**
   * List all workspace employees and their IAM module permissions
   */
  async listIamMembers(workspaceId) {
    const url = API_ENDPOINTS.WORKSPACES.IAM_MEMBERS(workspaceId)
    const response = await apiClient.get(url)
    return response.data
  },

  /**
   * Add an employee to a workspace with specific IAM module permissions
   */
  async addIamMember(workspaceId, { email, role, permissions }) {
    const url = API_ENDPOINTS.WORKSPACES.IAM_MEMBERS(workspaceId)
    const response = await apiClient.post(url, { email, role, permissions })
    return response.data
  },

  /**
   * Update an employee's IAM module permissions (and optionally role)
   */
  async updateIamMemberPermissions(workspaceId, userId, { permissions, role }) {
    const url = API_ENDPOINTS.WORKSPACES.IAM_MEMBER_PERMISSIONS(workspaceId, userId)
    const payload = role ? { permissions, role } : { permissions }
    const response = await apiClient.patch(url, payload)
    return response.data
  },

  /**
   * Leave the workspace (current user)
   */
  async leaveWorkspace(workspaceId) {
    const url = `${API_ENDPOINTS.WORKSPACES.MEMBERS(workspaceId)}/me`
    const response = await apiClient.delete(url)
    return response.data
  },
}

export default workspaceService

