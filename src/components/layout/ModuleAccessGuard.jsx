import React from 'react'
import { Link } from 'react-router-dom'
import { ShieldAlert, ArrowLeft } from 'lucide-react'
import { useWorkspace } from '../../context/WorkspaceContext'

export function ModuleAccessGuard({ moduleKey, children }) {
  const { hasModuleAccess, currentWorkspace, isLoadingPermissions } = useWorkspace()

  if (isLoadingPermissions || !moduleKey || hasModuleAccess(moduleKey)) {
    return children
  }

  return (
    <div className="max-w-xl mx-auto mt-16 p-6 rounded-[7px] border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#141726]/80 text-center space-y-3">
      <div className="w-11 h-11 rounded-full bg-rose-500/10 border border-rose-500/25 flex items-center justify-center mx-auto">
        <ShieldAlert className="w-5 h-5 text-rose-500" />
      </div>
      <h2 className="text-[18px] font-semibold text-slate-900 dark:text-slate-100">
        Access Restricted (403)
      </h2>
      <p className="text-[12.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
        You do not have IAM permission to access <span className="font-mono">{moduleKey}</span> in{' '}
        <span className="font-medium text-slate-800 dark:text-slate-200">
          {currentWorkspace?.name || 'this workspace'}
        </span>
        . Contact your Workspace Admin to request access.
      </p>
      <div className="pt-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-[12px] font-medium bg-violet-600 text-white hover:bg-violet-500 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    </div>
  )
}
