import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { workspaceService } from '../services/api/workspaceService'
import { apiClient, getActiveWorkspaceId, setActiveWorkspaceId, isBackendConfigured, getAuthToken } from '../services/api/apiClient'
import { useAuth } from './AuthContext'

const WorkspaceContext = createContext(null)

const DEFAULT_DEMO_WORKSPACE = {
  id: 'apex-saas-product-operations',
  name: 'Apex Product Ops',
  slug: 'apex-saas-product-operations',
  plan: 'enterprise',
}

const ALL_IAM_MODULE_KEYS = [
  'dashboard',
  'analytics',
  'feedback',
  'aggregation',
  'prioritization',
  'prd',
  'roadmap',
  'copilot',
  'reports',
  'iam',
]

export function WorkspaceProvider({ children }) {
  const auth = useAuth()
  const isAuthenticated = auth?.isAuthenticated ?? false
  const isAuthReady = auth?.isAuthReady ?? true
  const currentUser = auth?.currentUser ?? null
  const [workspaces, setWorkspaces] = useState([])
  const [currentWorkspace, setCurrentWorkspace] = useState(null)
  const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(false)
  const [workspaceError, setWorkspaceError] = useState(null)
  const [currentPermissions, setCurrentPermissions] = useState(ALL_IAM_MODULE_KEYS)
  const [isWorkspaceAdmin, setIsWorkspaceAdmin] = useState(true)
  const [isLoadingPermissions, setIsLoadingPermissions] = useState(false)

  const fetchIamPermissions = useCallback(async (wsId) => {
    const token = getAuthToken()
    if (!wsId || !isBackendConfigured() || !token || token.startsWith('mock_') || wsId === DEFAULT_DEMO_WORKSPACE.id) {
      setCurrentPermissions(ALL_IAM_MODULE_KEYS)
      setIsWorkspaceAdmin(true)
      return
    }

    setIsLoadingPermissions(true)
    try {
      const data = await workspaceService.getMyIamPermissions(wsId)
      const perms = Array.isArray(data?.permissions) ? data.permissions : ALL_IAM_MODULE_KEYS
      setCurrentPermissions(perms)
      setIsWorkspaceAdmin(Boolean(data?.isAdmin ?? data?.isOwner ?? perms.includes('iam')))
    } catch (err) {
      console.warn('Could not load IAM permissions for workspace:', err)
      setCurrentPermissions(ALL_IAM_MODULE_KEYS)
      setIsWorkspaceAdmin(false)
    } finally {
      setIsLoadingPermissions(false)
    }
  }, [])

  const fetchWorkspaces = useCallback(async () => {
    if (!isAuthReady) {
      return
    }

    if (!isAuthenticated) {
      setWorkspaces([])
      setCurrentWorkspace(null)
      return
    }

    const token = getAuthToken()
    if (!isBackendConfigured() || !token || token.startsWith('mock_')) {
      setWorkspaces([DEFAULT_DEMO_WORKSPACE])
      setCurrentWorkspace(DEFAULT_DEMO_WORKSPACE)
      setActiveWorkspaceId(DEFAULT_DEMO_WORKSPACE.id)
      return
    }

    setIsLoadingWorkspaces(true)
    setWorkspaceError(null)

    try {
      const list = await workspaceService.listWorkspaces()
      setWorkspaces(list)

      const storedId = getActiveWorkspaceId()
      let selected = null

      if (storedId && list.length > 0) {
        selected = list.find((w) => w.id === storedId || w.slug === storedId)
      }

      if (!selected && list.length > 0) {
        selected = list[0]
      }

      if (selected) {
        setCurrentWorkspace(selected)
        setActiveWorkspaceId(selected.id)
      } else {
        setCurrentWorkspace(null)
      }
    } catch (err) {
      console.warn('Could not fetch workspaces from backend:', err)
      setWorkspaceError(err?.message || 'Failed to load workspaces')
      // Fallback to default if no workspaces loaded
      if (!currentWorkspace) {
        setCurrentWorkspace(DEFAULT_DEMO_WORKSPACE)
        setActiveWorkspaceId(DEFAULT_DEMO_WORKSPACE.id)
      }
    } finally {
      setIsLoadingWorkspaces(false)
    }
  }, [isAuthReady, isAuthenticated])

  useEffect(() => {
    fetchWorkspaces()
  }, [fetchWorkspaces])

  useEffect(() => {
    if (currentWorkspace?.id && isAuthenticated) {
      fetchIamPermissions(currentWorkspace.id)
    } else {
      setCurrentPermissions(ALL_IAM_MODULE_KEYS)
      setIsWorkspaceAdmin(true)
    }
  }, [currentWorkspace?.id, isAuthenticated, fetchIamPermissions])

  const hasModuleAccess = useCallback(
    (moduleKey) => {
      if (!moduleKey) return true
      return currentPermissions.includes(moduleKey)
    },
    [currentPermissions]
  )

  const selectWorkspace = useCallback((workspaceId) => {
    const found = workspaces.find((w) => w.id === workspaceId || w.slug === workspaceId)
    if (found) {
      setCurrentWorkspace(found)
      setActiveWorkspaceId(found.id)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pmai:workspace_changed', { detail: { workspace: found, workspaceId: found.id } }))
      }
    }
  }, [workspaces])

  const createWorkspace = useCallback(async ({ name, slug, settings }) => {
    setIsLoadingWorkspaces(true)
    try {
      const created = await workspaceService.createWorkspace({ name, slug, settings })
      setWorkspaces((prev) => [...prev, created])
      setCurrentWorkspace(created)
      setActiveWorkspaceId(created.id)
      return { success: true, workspace: created }
    } catch (err) {
      const msg = err?.message || 'Failed to create workspace'
      setWorkspaceError(msg)
      return { success: false, error: msg }
    } finally {
      setIsLoadingWorkspaces(false)
    }
  }, [])

  const deleteWorkspace = useCallback(async (workspaceId) => {
    if (!workspaceId) return { success: false, error: 'Workspace ID is required' }
    setIsLoadingWorkspaces(true)
    try {
      if (typeof workspaceService.deleteWorkspace === 'function') {
        await workspaceService.deleteWorkspace(workspaceId)
      } else {
        const res = await apiClient.delete(`/api/v1/workspaces/${workspaceId}`)
        if (!res?.success) {
          throw new Error(res?.error || 'Failed to delete workspace')
        }
      }
      const remaining = workspaces.filter((w) => w.id !== workspaceId)
      setWorkspaces(remaining)
      const nextWorkspace = remaining[0] || null
      setCurrentWorkspace(nextWorkspace)
      setActiveWorkspaceId(nextWorkspace?.id || '')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pmai:workspace_changed', {
            detail: { workspace: nextWorkspace, workspaceId: nextWorkspace?.id || null },
          })
        )
      }
      return { success: true, nextWorkspace }
    } catch (err) {
      const msg = err?.message || 'Failed to delete workspace'
      setWorkspaceError(msg)
      return { success: false, error: msg }
    } finally {
      setIsLoadingWorkspaces(false)
    }
  }, [workspaces])

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        currentWorkspace,
        currentWorkspaceId: currentWorkspace?.id || null,
        isLoadingWorkspaces,
        workspaceError,
        currentPermissions,
        isWorkspaceAdmin,
        isLoadingPermissions,
        hasModuleAccess,
        refreshIamPermissions: () => fetchIamPermissions(currentWorkspace?.id),
        selectWorkspace,
        createWorkspace,
        deleteWorkspace,
        refreshWorkspaces: fetchWorkspaces,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  )
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) {
    return {
      workspaces: [DEFAULT_DEMO_WORKSPACE],
      currentWorkspace: DEFAULT_DEMO_WORKSPACE,
      currentWorkspaceId: DEFAULT_DEMO_WORKSPACE.id,
      isLoadingWorkspaces: false,
      workspaceError: null,
      currentPermissions: ALL_IAM_MODULE_KEYS,
      isWorkspaceAdmin: true,
      isLoadingPermissions: false,
      hasModuleAccess: () => true,
      refreshIamPermissions: () => {},
      selectWorkspace: () => {},
      createWorkspace: async () => ({ success: true }),
      deleteWorkspace: async () => ({ success: true }),
      refreshWorkspaces: () => {},
    }
  }
  return context
}

