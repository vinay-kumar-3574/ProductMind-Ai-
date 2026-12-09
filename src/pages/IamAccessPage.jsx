import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShieldCheck,
  UserPlus,
  Check,
  X,
  Trash2,
  Loader2,
  Lock,
  Users,
  Sparkles,
  AlertCircle,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext'
import { useApp } from '../context/AppContext'
import { workspaceService } from '../services/api/workspaceService'
import { Modal } from '../components/common'
import './iam.css'

const ROLE_OPTIONS = [
  'Product Manager',
  'Staff Software Architect',
  'Lead Product Architect',
  'Head of Product Operations',
  'VP of Product & Strategy',
  'Viewer',
  'Workspace Admin',
]

const FALLBACK_MODULES = [
  { key: 'dashboard', label: 'Dashboard', path: '/', description: 'Workspace overview & KPIs' },
  { key: 'analytics', label: 'Product Analytics', path: '/analytics', description: 'Telemetry ingestion & usage charts' },
  { key: 'feedback', label: 'Feedback Explorer', path: '/feedback', description: 'Customer feedback & AI analysis' },
  { key: 'aggregation', label: 'Feature Aggregation', path: '/aggregation', description: 'AI clustering & duplicate merging' },
  { key: 'prioritization', label: 'Prioritization', path: '/prioritization', description: '6-factor AI scoring & ranking' },
  { key: 'prd', label: 'PRD Studio', path: '/prd-generator', description: 'AI PRD authoring & approvals' },
  { key: 'roadmap', label: 'Roadmap', path: '/roadmap', description: 'Release planning & timelines' },
  { key: 'copilot', label: 'AI Copilot', path: '/copilot', description: 'Conversational PM intelligence' },
  { key: 'reports', label: 'Reports & Analytics', path: '/reports', description: 'Executive reports & exports' },
  { key: 'iam', label: 'IAM Access', path: '/iam-access', description: 'Manage workspace employee access' },
]

export default function IamAccessPage() {
  const navigate = useNavigate()
  const { currentWorkspace, currentWorkspaceId, refreshIamPermissions, deleteWorkspace } = useWorkspace()
  const { addToast } = useApp()

  const [modules, setModules] = useState(FALLBACK_MODULES)
  const [members, setMembers] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [savingUserId, setSavingUserId] = useState(null)
  const [removingUserId, setRemovingUserId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')

  // Add Employee Modal State
  const [showAddModal, setShowAddModal] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('Product Manager')
  const [invitePermissions, setInvitePermissions] = useState(
    FALLBACK_MODULES.filter((m) => m.key !== 'iam').map((m) => m.key)
  )
  const [isAdding, setIsAdding] = useState(false)

  // Delete Workspace Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteConfirmName, setDeleteConfirmName] = useState('')
  const [isDeletingWorkspace, setIsDeletingWorkspace] = useState(false)

  const loadIamMembers = useCallback(async () => {
    if (!currentWorkspaceId) return
    setIsLoading(true)
    setError(null)
    try {
      const data = await workspaceService.listIamMembers(currentWorkspaceId)
      if (Array.isArray(data?.modules) && data.modules.length > 0) {
        setModules(data.modules)
      }
      setMembers(Array.isArray(data?.members) ? data.members : [])
    } catch (err) {
      setError(err?.message || 'Unable to load workspace IAM members')
    } finally {
      setIsLoading(false)
    }
  }, [currentWorkspaceId])

  useEffect(() => {
    loadIamMembers()
  }, [loadIamMembers])

  const handleTogglePermission = async (member, moduleKey) => {
    if (member.isOwner || savingUserId === member.userId) return
    const currentPerms = Array.isArray(member.permissions) ? member.permissions : []
    const hasPerm = currentPerms.includes(moduleKey)
    const nextPerms = hasPerm
      ? currentPerms.filter((k) => k !== moduleKey)
      : [...currentPerms, moduleKey]

    // Optimistic update
    setMembers((prev) =>
      prev.map((m) => (m.userId === member.userId ? { ...m, permissions: nextPerms } : m))
    )
    setSavingUserId(member.userId)
    try {
      const updated = await workspaceService.updateIamMemberPermissions(
        currentWorkspaceId,
        member.userId,
        { permissions: nextPerms, role: member.role }
      )
      setMembers((prev) =>
        prev.map((m) => (m.userId === member.userId ? updated : m))
      )
      await refreshIamPermissions?.()
      addToast(`Updated IAM access for ${member.name}`, 'success')
    } catch (err) {
      // Revert on failure
      setMembers((prev) =>
        prev.map((m) => (m.userId === member.userId ? member : m))
      )
      addToast(err?.message || 'Failed to update IAM permissions', 'error')
    } finally {
      setSavingUserId(null)
    }
  }

  const handleRoleChange = async (member, newRole) => {
    if (member.isOwner || savingUserId === member.userId) return
    setSavingUserId(member.userId)
    try {
      const updated = await workspaceService.updateIamMemberPermissions(
        currentWorkspaceId,
        member.userId,
        { permissions: member.permissions || [], role: newRole }
      )
      setMembers((prev) =>
        prev.map((m) => (m.userId === member.userId ? updated : m))
      )
      await refreshIamPermissions?.()
      addToast(`Updated role for ${member.name} to ${newRole}`, 'success')
    } catch (err) {
      addToast(err?.message || 'Failed to update role', 'error')
    } finally {
      setSavingUserId(null)
    }
  }

  const handleApplyPreset = async (member, presetKeys) => {
    if (member.isOwner || savingUserId === member.userId) return
    setSavingUserId(member.userId)
    try {
      const updated = await workspaceService.updateIamMemberPermissions(
        currentWorkspaceId,
        member.userId,
        { permissions: presetKeys, role: member.role }
      )
      setMembers((prev) =>
        prev.map((m) => (m.userId === member.userId ? updated : m))
      )
      await refreshIamPermissions?.()
      addToast(`Updated module preset for ${member.name}`, 'success')
    } catch (err) {
      addToast(err?.message || 'Failed to update permissions', 'error')
    } finally {
      setSavingUserId(null)
    }
  }

  const handleRemoveMember = async (member) => {
    if (member.isOwner || removingUserId === member.userId) return
    setRemovingUserId(member.userId)
    try {
      await workspaceService.removeMember(currentWorkspaceId, member.userId)
      setMembers((prev) => prev.filter((m) => m.userId !== member.userId))
      addToast(`Removed ${member.name} from workspace`, 'info')
    } catch (err) {
      addToast(err?.message || 'Failed to remove employee', 'error')
    } finally {
      setRemovingUserId(null)
    }
  }

  const handleAddMember = async (e) => {
    e.preventDefault()
    if (!inviteEmail.trim() || isAdding) return
    setIsAdding(true)
    try {
      const created = await workspaceService.addIamMember(currentWorkspaceId, {
        email: inviteEmail.trim(),
        role: inviteRole,
        permissions: invitePermissions,
      })
      setMembers((prev) => [...prev, created])
      setInviteEmail('')
      setShowAddModal(false)
      addToast(`Granted workspace access to ${created.name}`, 'success')
    } catch (err) {
      addToast(err?.message || 'Failed to add employee to workspace', 'error')
    } finally {
      setIsAdding(false)
    }
  }

  const filteredMembers = members.filter((m) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      (m.name || '').toLowerCase().includes(q) ||
      (m.email || '').toLowerCase().includes(q) ||
      (m.role || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="iam-root space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[1px] text-[var(--iam-primary)] bg-[color-mix(in_oklch,var(--iam-primary)_11%,transparent)] border border-[color-mix(in_oklch,var(--iam-primary)_26%,transparent)] mb-2">
            <ShieldCheck className="w-3 h-3" />
            Workspace Governance
          </span>
          <h1 className="text-[24px] sm:text-[27px] font-semibold tracking-[-0.02em] text-[var(--iam-foreground)] leading-tight">
            IAM Access
          </h1>
          <p className="text-[12px] text-[var(--iam-muted-foreground)] mt-1">
            Control which modules each employee can access in{' '}
            <span className="font-medium text-[var(--iam-foreground)]">
              {currentWorkspace?.name || 'this workspace'}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadIamMembers}
            disabled={isLoading}
            className="iam-btn-outline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="iam-btn-primary"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="iam-panel p-4 flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--iam-muted-foreground)]">
              Workspace Employees
            </div>
            <div className="text-[22px] font-semibold text-[var(--iam-foreground)] mt-1">
              {members.length}
            </div>
          </div>
          <Users className="w-5 h-5 text-[var(--iam-primary)]" />
        </div>

        <div className="iam-panel p-4 flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--iam-muted-foreground)]">
              Protected Modules
            </div>
            <div className="text-[22px] font-semibold text-[var(--iam-foreground)] mt-1">
              {modules.length}
            </div>
          </div>
          <Lock className="w-5 h-5 text-[var(--iam-electric)]" />
        </div>

        <div className="iam-panel p-4 flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--iam-muted-foreground)]">
              Enforcement Mode
            </div>
            <div className="text-[14px] font-semibold text-[var(--iam-positive)] mt-1.5">
              UI + Backend API Enforced
            </div>
          </div>
          <Sparkles className="w-5 h-5 text-[var(--iam-positive)]" />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter employees by name, email, or role..."
          className="w-full sm:w-80 h-9 px-3 rounded-[6px] text-[12px] bg-[var(--iam-card)] border border-[var(--iam-border)] text-[var(--iam-foreground)] placeholder:text-[var(--iam-muted-foreground)] focus:outline-none focus:border-[var(--iam-primary)]"
        />
      </div>

      {/* Employee Permissions List */}
      {isLoading ? (
        <div className="iam-panel p-12 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--iam-primary)] mx-auto" />
          <p className="text-[12px] text-[var(--iam-muted-foreground)]">
            Loading workspace IAM access matrix...
          </p>
        </div>
      ) : error ? (
        <div className="iam-panel p-6 text-center space-y-3">
          <AlertCircle className="w-6 h-6 text-[var(--iam-destructive)] mx-auto" />
          <p className="text-[12.5px] text-[var(--iam-destructive)]">{error}</p>
          <button type="button" onClick={loadIamMembers} className="iam-btn-outline">
            Retry
          </button>
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="iam-panel p-10 text-center space-y-2">
          <Users className="w-7 h-7 text-[var(--iam-muted-foreground)] mx-auto opacity-60" />
          <p className="text-[13px] font-semibold text-[var(--iam-foreground)]">
            No matching employees found
          </p>
          <p className="text-[12px] text-[var(--iam-muted-foreground)]">
            Add an employee to this workspace to assign module permissions.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMembers.map((member) => {
            const isSaving = savingUserId === member.userId
            const isRemoving = removingUserId === member.userId
            const perms = Array.isArray(member.permissions) ? member.permissions : []

            return (
              <div key={member.userId} className="iam-panel p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[color-mix(in_oklch,var(--iam-primary)_18%,transparent)] border border-[color-mix(in_oklch,var(--iam-primary)_35%,transparent)] flex items-center justify-center text-[12px] font-semibold text-[var(--iam-primary)] shrink-0">
                      {(member.name || 'U').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13.5px] font-semibold text-[var(--iam-foreground)] truncate">
                          {member.name}
                        </span>
                        {member.isOwner && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-[0.5px] text-[var(--iam-primary)] bg-[color-mix(in_oklch,var(--iam-primary)_14%,transparent)] border border-[color-mix(in_oklch,var(--iam-primary)_30%,transparent)]">
                            Owner
                          </span>
                        )}
                        {isSaving && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--iam-muted-foreground)]">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Saving...
                          </span>
                        )}
                      </div>
                      <div className="text-[11.5px] text-[var(--iam-muted-foreground)] truncate">
                        {member.email || member.userId}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      disabled={member.isOwner || isSaving}
                      onChange={(e) => handleRoleChange(member, e.target.value)}
                      className="h-8 px-2.5 rounded-[6px] text-[11.5px] bg-[var(--iam-secondary)] border border-[var(--iam-border)] text-[var(--iam-foreground)] disabled:opacity-60"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>

                    {!member.isOwner && (
                      <>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            handleApplyPreset(
                              member,
                              modules.filter((m) => m.key !== 'iam').map((m) => m.key)
                            )
                          }
                          className="iam-btn-outline h-8 text-[11px]"
                        >
                          All Product
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleApplyPreset(member, ['dashboard'])}
                          className="iam-btn-outline h-8 text-[11px]"
                        >
                          Dashboard Only
                        </button>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => handleRemoveMember(member)}
                          className="iam-btn-outline h-8 px-2 text-[var(--iam-destructive)]"
                          title="Remove employee from workspace"
                          aria-label={`Remove ${member.name}`}
                        >
                          {isRemoving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Module Permission Pills */}
                <div className="pt-2 border-t border-[var(--iam-border)]">
                  <div className="font-mono text-[10px] uppercase tracking-[1px] text-[var(--iam-muted-foreground)] mb-2">
                    Allowed Workspace Modules ({perms.length}/{modules.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {modules.map((mod) => {
                      const granted = perms.includes(mod.key)
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          disabled={member.isOwner || isSaving}
                          onClick={() => handleTogglePermission(member, mod.key)}
                          title={mod.description}
                          className={`iam-perm-pill ${granted ? 'is-granted' : ''}`}
                        >
                          {granted ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <X className="w-3 h-3 opacity-50" />
                          )}
                          <span>{mod.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add Employee Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => !isAdding && setShowAddModal(false)}
        title="Grant Workspace IAM Access"
      >
        <form onSubmit={handleAddMember} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium mb-1">Employee Email</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="employee@company.com"
              className="w-full h-9 px-3 rounded-[6px] text-[12.5px] bg-slate-900/5 dark:bg-white/5 border border-slate-200 dark:border-white/10"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1">Workspace Role</label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="w-full h-9 px-3 rounded-[6px] text-[12.5px] bg-slate-900/5 dark:bg-white/5 border border-slate-200 dark:border-white/10"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1.5">
              Module Permissions ({invitePermissions.length}/{modules.length})
            </label>
            <div className="flex flex-wrap gap-1.5">
              {modules.map((mod) => {
                const selected = invitePermissions.includes(mod.key)
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() =>
                      setInvitePermissions((prev) =>
                        selected ? prev.filter((k) => k !== mod.key) : [...prev, mod.key]
                      )
                    }
                    className={`iam-perm-pill ${selected ? 'is-granted' : ''}`}
                  >
                    {selected ? <Check className="w-3 h-3" /> : <X className="w-3 h-3 opacity-50" />}
                    <span>{mod.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              disabled={isAdding}
              className="iam-btn-outline"
            >
              Cancel
            </button>
            <button type="submit" disabled={isAdding} className="iam-btn-primary">
              {isAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>{isAdding ? 'Adding...' : 'Grant Access'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Danger Zone: Delete Workspace */}
      <div className="iam-panel p-5 border-[color-mix(in_oklch,var(--iam-destructive)_32%,transparent)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--iam-destructive)]">
              <AlertTriangle className="w-4 h-4" />
              <span>Danger Zone — Delete Workspace</span>
            </div>
            <p className="text-[12px] text-[var(--iam-muted-foreground)]">
              Deleting{' '}
              <span className="font-medium text-[var(--iam-foreground)]">
                {currentWorkspace?.name || 'this workspace'}
              </span>{' '}
              archives the workspace and revokes access for all employees. Only the workspace owner can perform this action.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setDeleteConfirmName('')
              setShowDeleteModal(true)
            }}
            disabled={!currentWorkspaceId}
            className="iam-btn-outline shrink-0 border-[color-mix(in_oklch,var(--iam-destructive)_45%,transparent)] text-[var(--iam-destructive)] hover:bg-[color-mix(in_oklch,var(--iam-destructive)_10%,transparent)]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Workspace</span>
          </button>
        </div>
      </div>

      {/* Delete Workspace Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => !isDeletingWorkspace && setShowDeleteModal(false)}
        title="Delete Workspace"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!currentWorkspaceId || isDeletingWorkspace) return
            const expected = (currentWorkspace?.name || '').trim()
            if (expected && deleteConfirmName.trim() !== expected) {
              addToast(`Type "${expected}" exactly to confirm deletion.`, 'warning')
              return
            }
            setIsDeletingWorkspace(true)
            const res = await deleteWorkspace(currentWorkspaceId)
            setIsDeletingWorkspace(false)
            if (res?.success) {
              setShowDeleteModal(false)
              addToast(`Workspace "${expected}" deleted.`, 'info')
              navigate('/')
            } else {
              addToast(res?.error || 'Failed to delete workspace', 'error')
            }
          }}
          className="space-y-4"
        >
          <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
            This will archive <span className="font-semibold">{currentWorkspace?.name}</span> and remove it from your active workspaces. Type{' '}
            <span className="font-mono font-semibold text-rose-500">{currentWorkspace?.name}</span> below to confirm.
          </p>
          <input
            type="text"
            required
            value={deleteConfirmName}
            onChange={(e) => setDeleteConfirmName(e.target.value)}
            placeholder={currentWorkspace?.name || 'Workspace name'}
            className="w-full h-9 px-3 rounded-[6px] text-[12.5px] bg-slate-900/5 dark:bg-white/5 border border-slate-200 dark:border-white/10"
          />
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              disabled={isDeletingWorkspace}
              className="iam-btn-outline"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isDeletingWorkspace ||
                (Boolean(currentWorkspace?.name) && deleteConfirmName.trim() !== currentWorkspace?.name.trim())
              }
              className="h-8 px-3 rounded-[6px] inline-flex items-center gap-1.5 text-[12px] font-medium bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-45 cursor-pointer"
            >
              {isDeletingWorkspace ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>{isDeletingWorkspace ? 'Deleting...' : 'Confirm Delete'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
