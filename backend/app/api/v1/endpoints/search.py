"""
ProductMind AI — Global Workspace Search Endpoint
Provides authenticated, strictly workspace-scoped full-text / pattern search
across Features & Feature Groups, Customer Feedback, PRDs, and Roadmap Items.
"""

import asyncio
import logging
import re
from typing import Any, Dict, List
from bson import ObjectId
from fastapi import APIRouter, Depends, Query, status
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

logger = logging.getLogger("productmind.api.search")

router = APIRouter(prefix="/search", tags=["Workspace Search"])


class SearchResultFeature(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: str
    name: str
    description: str = ""
    category: str = "General"
    score: float = 0.0
    type: str = "feature"
    route: str = "/prioritization"


class SearchResultFeedback(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: str
    title: str
    description: str = ""
    customer: str = "Anonymous"
    company: str = ""
    category: str = "General"
    sentiment: str = "Neutral"
    priority: str = "Medium"
    type: str = "feedback"
    route: str = "/feedback"


class SearchResultPRD(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: str
    title: str
    version: str = "1.0.0"
    status: str = "Draft"
    type: str = "prd"
    route: str = "/prd-generator"


class SearchResultRoadmap(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: str
    title: str
    milestone: str = ""
    status: str = "Planned"
    progress: float = 0.0
    type: str = "roadmap"
    route: str = "/roadmap"


class WorkspaceSearchResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    query: str
    workspace_id: str = Field(alias="workspaceId")
    total: int
    features: List[SearchResultFeature] = Field(default_factory=list)
    feedback: List[SearchResultFeedback] = Field(default_factory=list)
    prds: List[SearchResultPRD] = Field(default_factory=list)
    roadmap: List[SearchResultRoadmap] = Field(default_factory=list)


@router.get(
    "",
    status_code=status.HTTP_200_OK,
    response_model=WorkspaceSearchResponse,
    summary="Global Workspace Search",
    description="Searches across workspace-scoped features, feature groups, customer feedback, PRDs, and roadmap milestones.",
)
async def global_workspace_search(
    workspace_id: str = Query(..., alias="workspaceId", description="Target workspace ObjectId"),
    q: str = Query(..., min_length=1, max_length=200, description="Search query string"),
    limit: int = Query(default=5, ge=1, le=20, description="Maximum items per category"),
    current_user: User = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_mongo_db),
    workspace_repo: WorkspaceRepository = Depends(get_workspace_repository),
    membership_repo: WorkspaceMembershipRepository = Depends(get_workspace_membership_repository),
) -> WorkspaceSearchResponse:
    """Performs authenticated, workspace-scoped search across MongoDB Atlas collections."""
    await load_accessible_workspace(workspace_id, current_user, workspace_repo, membership_repo)

    ws_oid = ObjectId(workspace_id)
    cleaned_q = q.strip()
    if not cleaned_q:
        return WorkspaceSearchResponse(query="", workspaceId=workspace_id, total=0)

    regex = {"$regex": re.escape(cleaned_q), "$options": "i"}

    async def _search_features() -> List[SearchResultFeature]:
        group_cursor = db[Collections.FEATURE_GROUPS].find(
            {
                "workspaceId": ws_oid,
                "$or": [
                    {"groupName": regex},
                    {"name": regex},
                    {"title": regex},
                    {"consolidatedDescription": regex},
                    {"description": regex},
                    {"category": regex},
                ],
            }
        ).limit(limit)
        feat_cursor = db[Collections.FEATURES].find(
            {
                "workspaceId": ws_oid,
                "$or": [
                    {"name": regex},
                    {"title": regex},
                    {"description": regex},
                ],
            }
        ).limit(limit)

        groups, feats = await asyncio.gather(
            group_cursor.to_list(length=limit),
            feat_cursor.to_list(length=limit),
        )

        seen_ids = set()
        results: List[SearchResultFeature] = []
        for doc in groups + feats:
            doc_id = str(doc["_id"])
            if doc_id in seen_ids:
                continue
            seen_ids.add(doc_id)
            raw_score = doc.get("score") or doc.get("promotedFeatureScore") or (
                float(doc["groupingConfidence"]) * 100 if doc.get("groupingConfidence") is not None else 0.0
            )
            results.append(
                SearchResultFeature(
                    id=doc_id,
                    name=doc.get("groupName") or doc.get("name") or doc.get("title") or "Untitled Feature",
                    description=doc.get("consolidatedDescription") or doc.get("description") or doc.get("featureSummary") or "",
                    category=doc.get("category") or "Feature",
                    score=float(raw_score or 0.0),
                )
            )
            if len(results) >= limit:
                break
        return results

    async def _search_feedback() -> List[SearchResultFeedback]:
        cursor = db[Collections.FEEDBACK_ITEMS].find(
            {
                "workspaceId": ws_oid,
                "$or": [
                    {"title": regex},
                    {"description": regex},
                    {"customerName": regex},
                    {"companyName": regex},
                    {"category": regex},
                    {"tags": regex},
                ],
            }
        ).limit(limit)
        docs = await cursor.to_list(length=limit)
        return [
            SearchResultFeedback(
                id=str(doc["_id"]),
                title=doc.get("title") or "Feedback Record",
                description=doc.get("description") or "",
                customer=doc.get("customerName") or doc.get("customer") or "Customer",
                company=doc.get("companyName") or doc.get("company") or "",
                category=str(doc.get("category") or "General").replace("_", " "),
                sentiment=str(doc.get("sentiment") or "Neutral"),
                priority=str(doc.get("priority") or doc.get("sourcePriority") or "Medium"),
            )
            for doc in docs
        ]

    async def _search_prds() -> List[SearchResultPRD]:
        cursor = db[Collections.PRDS].find(
            {
                "workspaceId": ws_oid,
                "$or": [
                    {"title": regex},
                    {"version": regex},
                    {"status": regex},
                ],
            }
        ).limit(limit)
        docs = await cursor.to_list(length=limit)
        return [
            SearchResultPRD(
                id=str(doc["_id"]),
                title=doc.get("title") or "Untitled PRD",
                version=doc.get("version") or "1.0.0",
                status=str(doc.get("status") or "Draft"),
            )
            for doc in docs
        ]

    async def _search_roadmap() -> List[SearchResultRoadmap]:
        cursor = db[Collections.ROADMAP_ITEMS].find(
            {
                "workspaceId": ws_oid,
                "$or": [
                    {"title": regex},
                    {"milestone": regex},
                    {"description": regex},
                    {"owner": regex},
                ],
            }
        ).limit(limit)
        docs = await cursor.to_list(length=limit)
        return [
            SearchResultRoadmap(
                id=str(doc["_id"]),
                title=doc.get("title") or "Roadmap Deliverable",
                milestone=doc.get("milestone") or "Unscheduled",
                status=str(doc.get("status") or "Planned"),
                progress=float(doc.get("progress") or 0.0),
            )
            for doc in docs
        ]

    matched_features, matched_feedback, matched_prds, matched_roadmap = await asyncio.gather(
        _search_features(),
        _search_feedback(),
        _search_prds(),
        _search_roadmap(),
    )

    total = len(matched_features) + len(matched_feedback) + len(matched_prds) + len(matched_roadmap)
    return WorkspaceSearchResponse(
        query=cleaned_q,
        workspaceId=workspace_id,
        total=total,
        features=matched_features,
        feedback=matched_feedback,
        prds=matched_prds,
        roadmap=matched_roadmap,
    )
