"""
ProductMind AI — Workspace Notifications Endpoints
Provides authenticated, workspace-scoped MongoDB Atlas persistence for
operational notifications (list, create, mark read, read all, clear all).
"""

from datetime import datetime, timezone
import logging
from typing import List, Literal, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, ConfigDict, Field

from app.api.dependencies import (
    get_current_user,
    get_mongo_db,
    get_workspace_membership_repository,
    get_workspace_repository,
)
from app.api.workspace_access import load_accessible_workspace
from app.database.collections import Collections
from app.models.auth import User
from app.repositories import WorkspaceMembershipRepository, WorkspaceRepository

logger = logging.getLogger("productmind.api.notifications")

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class NotificationCreate(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")
    title: str = Field(..., min_length=1, max_length=200)
    message: str = Field(..., min_length=1, max_length=1000)
    type: Literal["info", "success", "warning", "error"] = "info"
    link: Optional[str] = Field(default=None, max_length=300)


class NotificationItemResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: str
    workspace_id: str = Field(alias="workspaceId")
    title: str
    message: str
    type: str = "info"
    link: Optional[str] = None
    read: bool = False
    timestamp: str
    created_at: Optional[datetime] = Field(default=None, alias="createdAt")


class NotificationListResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    items: List[NotificationItemResponse] = Field(default_factory=list)
    total: int
    unread_count: int = Field(alias="unreadCount")


def _format_relative_timestamp(dt: Optional[datetime]) -> str:
    if not dt:
        return "Just now"
    now = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    diff = max(0, int((now - dt).total_seconds()))
    if diff < 60:
        return "Just now"
    if diff < 3600:
        mins = diff // 60
        return f"{mins}m ago"
    if diff < 86400:
        hrs = diff // 3600
        return f"{hrs}h ago"
    days = diff // 86400
    return f"{days}d ago"


def _doc_to_response(doc: dict) -> NotificationItemResponse:
    created = doc.get("createdAt")
    return NotificationItemResponse(
        id=str(doc["_id"]),
        workspaceId=str(doc["workspaceId"]),
        title=doc.get("title", "Workspace Alert"),
        message=doc.get("message", ""),
        type=doc.get("type", "info"),
        link=doc.get("link"),
        read=bool(doc.get("read", False)),
        timestamp=doc.get("timestampLabel") or _format_relative_timestamp(created),
        createdAt=created,
    )


async def _bootstrap_workspace_notifications_if_needed(
    db: AsyncIOMotorDatabase,
    ws_oid: ObjectId,
) -> None:
    """
    On first fetch for a workspace (no notification docs and no cleared marker),
    synthesizes grounded notifications from live workspace collections in Atlas.
    """
    col = db[Collections.NOTIFICATIONS]
    existing_count = await col.count_documents({"workspaceId": ws_oid}, limit=1)
    if existing_count > 0:
        return

    now = datetime.now(timezone.utc)
    await col.insert_one(
        {
            "workspaceId": ws_oid,
            "isMarker": True,
            "bootstrapped": True,
            "createdAt": now,
        }
    )

    seeded_docs = []

    urgent_count = await db[Collections.FEEDBACK_ITEMS].count_documents(
        {"workspaceId": ws_oid, "priority": {"$in": ["Urgent", "urgent", "Critical", "critical"]}}
    )
    if urgent_count > 0:
        seeded_docs.append(
            {
                "workspaceId": ws_oid,
                "title": f"{urgent_count} Urgent Feedback Signals",
                "message": "High-urgency customer requests require triage in Feedback Explorer.",
                "type": "warning",
                "link": "/feedback",
                "read": False,
                "createdAt": now,
            }
        )

    pending_prd = await db[Collections.PRDS].find_one(
        {"workspaceId": ws_oid, "status": {"$in": ["Pending Review", "In Review"]}}
    )
    if pending_prd:
        seeded_docs.append(
            {
                "workspaceId": ws_oid,
                "title": "PRD Awaiting Review",
                "message": f"\"{pending_prd.get('title', 'Product Spec')}\" is ready for PM approval.",
                "type": "info",
                "link": "/prd-generator",
                "read": False,
                "createdAt": now,
            }
        )

    approved_prd = await db[Collections.PRDS].find_one(
        {"workspaceId": ws_oid, "status": "Approved"}
    )
    if approved_prd:
        seeded_docs.append(
            {
                "workspaceId": ws_oid,
                "title": "Approved PRD Ready for Roadmap",
                "message": f"\"{approved_prd.get('title', 'Approved PRD')}\" can be promoted to Roadmap.",
                "type": "success",
                "link": "/roadmap",
                "read": False,
                "createdAt": now,
            }
        )

    if seeded_docs:
        await col.insert_many(seeded_docs)


@router.get(
    "",
    status_code=status.HTTP_200_OK,
    response_model=NotificationListResponse,
    summary="List Workspace Notifications",
)
async def list_notifications(
    workspace_id: str = Query(..., alias="workspaceId", description="Target workspace ObjectId"),
    limit: int = Query(default=30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_mongo_db),
    workspace_repo: WorkspaceRepository = Depends(get_workspace_repository),
    membership_repo: WorkspaceMembershipRepository = Depends(get_workspace_membership_repository),
) -> NotificationListResponse:
    """Returns persisted workspace notifications ordered newest first."""
    await load_accessible_workspace(workspace_id, current_user, workspace_repo, membership_repo)
    ws_oid = ObjectId(workspace_id)

    await _bootstrap_workspace_notifications_if_needed(db, ws_oid)

    col = db[Collections.NOTIFICATIONS]
    query = {"workspaceId": ws_oid, "isMarker": {"$ne": True}}
    docs = await col.find(query).sort("createdAt", -1).limit(limit).to_list(length=limit)
    unread_count = await col.count_documents({**query, "read": False})

    items = [_doc_to_response(d) for d in docs]
    return NotificationListResponse(items=items, total=len(items), unreadCount=unread_count)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=NotificationItemResponse,
    summary="Create Workspace Notification",
)
async def create_notification(
    payload: NotificationCreate,
    workspace_id: str = Query(..., alias="workspaceId", description="Target workspace ObjectId"),
    current_user: User = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_mongo_db),
    workspace_repo: WorkspaceRepository = Depends(get_workspace_repository),
    membership_repo: WorkspaceMembershipRepository = Depends(get_workspace_membership_repository),
) -> NotificationItemResponse:
    """Creates and persists a workspace notification in MongoDB Atlas."""
    await load_accessible_workspace(workspace_id, current_user, workspace_repo, membership_repo)
    ws_oid = ObjectId(workspace_id)
    now = datetime.now(timezone.utc)

    col = db[Collections.NOTIFICATIONS]
    doc = {
        "workspaceId": ws_oid,
        "createdBy": current_user.id,
        "title": payload.title.strip(),
        "message": payload.message.strip(),
        "type": payload.type,
        "link": payload.link,
        "read": False,
        "createdAt": now,
    }
    res = await col.insert_one(doc)
    doc["_id"] = res.inserted_id
    return _doc_to_response(doc)


@router.patch(
    "/{notification_id}/read",
    status_code=status.HTTP_200_OK,
    response_model=NotificationItemResponse,
    summary="Mark Notification as Read",
)
async def mark_notification_read(
    notification_id: str = Path(..., description="Notification ObjectId"),
    workspace_id: str = Query(..., alias="workspaceId", description="Target workspace ObjectId"),
    current_user: User = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_mongo_db),
    workspace_repo: WorkspaceRepository = Depends(get_workspace_repository),
    membership_repo: WorkspaceMembershipRepository = Depends(get_workspace_membership_repository),
) -> NotificationItemResponse:
    """Marks a single workspace notification as read."""
    await load_accessible_workspace(workspace_id, current_user, workspace_repo, membership_repo)
    if not ObjectId.is_valid(notification_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid notification ID")

    ws_oid = ObjectId(workspace_id)
    notif_oid = ObjectId(notification_id)
    col = db[Collections.NOTIFICATIONS]

    updated = await col.find_one_and_update(
        {"_id": notif_oid, "workspaceId": ws_oid, "isMarker": {"$ne": True}},
        {"$set": {"read": True, "readAt": datetime.now(timezone.utc)}},
        return_document=True,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    return _doc_to_response(updated)


@router.post(
    "/read-all",
    status_code=status.HTTP_200_OK,
    summary="Mark All Notifications as Read",
)
async def mark_all_notifications_read(
    workspace_id: str = Query(..., alias="workspaceId", description="Target workspace ObjectId"),
    current_user: User = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_mongo_db),
    workspace_repo: WorkspaceRepository = Depends(get_workspace_repository),
    membership_repo: WorkspaceMembershipRepository = Depends(get_workspace_membership_repository),
) -> dict:
    """Marks all notifications in the workspace as read."""
    await load_accessible_workspace(workspace_id, current_user, workspace_repo, membership_repo)
    ws_oid = ObjectId(workspace_id)
    col = db[Collections.NOTIFICATIONS]

    res = await col.update_many(
        {"workspaceId": ws_oid, "isMarker": {"$ne": True}, "read": False},
        {"$set": {"read": True, "readAt": datetime.now(timezone.utc)}},
    )
    return {"success": True, "modifiedCount": res.modified_count}


@router.delete(
    "",
    status_code=status.HTTP_200_OK,
    summary="Clear All Workspace Notifications",
)
async def clear_notifications(
    workspace_id: str = Query(..., alias="workspaceId", description="Target workspace ObjectId"),
    current_user: User = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_mongo_db),
    workspace_repo: WorkspaceRepository = Depends(get_workspace_repository),
    membership_repo: WorkspaceMembershipRepository = Depends(get_workspace_membership_repository),
) -> dict:
    """Clears all persisted notifications in the workspace while preserving the bootstrap sentinel."""
    await load_accessible_workspace(workspace_id, current_user, workspace_repo, membership_repo)
    ws_oid = ObjectId(workspace_id)
    col = db[Collections.NOTIFICATIONS]

    res = await col.delete_many({"workspaceId": ws_oid, "isMarker": {"$ne": True}})
    await col.update_one(
        {"workspaceId": ws_oid, "isMarker": True},
        {"$set": {"bootstrapped": True, "clearedAt": datetime.now(timezone.utc)}},
        upsert=True,
    )
    return {"success": True, "deletedCount": res.deleted_count}
