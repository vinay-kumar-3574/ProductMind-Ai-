"""
ProductMind AI — Workspace IAM Access Control Definitions & Helpers
Defines module-level permission keys, role presets, and effective permission resolution.
"""

from typing import Dict, List, Optional

from app.core.enums import UserRole

IAM_MODULES: List[Dict[str, str]] = [
    {"key": "dashboard", "label": "Dashboard", "path": "/", "description": "Workspace overview & KPIs"},
    {"key": "analytics", "label": "Product Analytics", "path": "/analytics", "description": "Telemetry ingestion & usage charts"},
    {"key": "feedback", "label": "Feedback Explorer", "path": "/feedback", "description": "Customer feedback & AI analysis"},
    {"key": "aggregation", "label": "Feature Aggregation", "path": "/aggregation", "description": "AI clustering & duplicate merging"},
    {"key": "prioritization", "label": "Prioritization", "path": "/prioritization", "description": "6-factor AI scoring & ranking"},
    {"key": "prd", "label": "PRD Studio", "path": "/prd-generator", "description": "AI PRD authoring & approvals"},
    {"key": "roadmap", "label": "Roadmap", "path": "/roadmap", "description": "Release planning & timelines"},
    {"key": "copilot", "label": "AI Copilot", "path": "/copilot", "description": "Conversational PM intelligence"},
    {"key": "reports", "label": "Reports & Analytics", "path": "/reports", "description": "Executive reports & exports"},
    {"key": "iam", "label": "IAM Access", "path": "/iam-access", "description": "Manage workspace employee access"},
]

ALL_IAM_MODULE_KEYS: List[str] = [m["key"] for m in IAM_MODULES]
VALID_IAM_MODULE_SET = set(ALL_IAM_MODULE_KEYS)

DEFAULT_PRODUCT_MODULES: List[str] = [
    "dashboard",
    "analytics",
    "feedback",
    "aggregation",
    "prioritization",
    "prd",
    "roadmap",
    "copilot",
    "reports",
]

VIEWER_DEFAULT_MODULES: List[str] = [
    "dashboard",
    "analytics",
    "feedback",
    "aggregation",
    "prioritization",
    "prd",
    "roadmap",
    "reports",
]


def normalize_iam_permissions(permissions: Optional[List[str]]) -> Optional[List[str]]:
    """Normalizes and deduplicates a permission key list preserving canonical module order."""
    if permissions is None:
        return None
    cleaned = {str(p).strip().lower() for p in permissions if str(p).strip().lower() in VALID_IAM_MODULE_SET}
    return [k for k in ALL_IAM_MODULE_KEYS if k in cleaned]


def default_permissions_for_role(role: Optional[UserRole]) -> List[str]:
    """Returns default module permissions for a workspace role when no custom IAM list is set."""
    if role == UserRole.ADMIN:
        return list(ALL_IAM_MODULE_KEYS)
    if role == UserRole.VIEWER:
        return list(VIEWER_DEFAULT_MODULES)
    return list(DEFAULT_PRODUCT_MODULES)


def get_effective_permissions(
    membership: Optional[object],
    is_owner: bool = False,
    is_platform_admin: bool = False,
) -> List[str]:
    """
    Computes the effective module keys for a user in a workspace.
    Workspace Owners and Platform Admins always retain full module access including 'iam'.
    """
    if is_owner or is_platform_admin:
        return list(ALL_IAM_MODULE_KEYS)

    if membership is None:
        return []

    raw_perms = getattr(membership, "permissions", None)
    if raw_perms is not None:
        normalized = normalize_iam_permissions(raw_perms)
        return normalized if normalized is not None else []

    role = getattr(membership, "role", None)
    return default_permissions_for_role(role)
