"""
ProductMind AI — Workspace Search & Notifications API Tests
Tests workspace-scoped /api/v1/search and /api/v1/notifications endpoints.
"""

from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock
from bson import ObjectId
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.api.dependencies import (
    get_current_user,
    get_mongo_db,
    get_workspace_repository,
    get_workspace_membership_repository,
)
from app.database.collections import Collections
from app.models.auth import User, Workspace
from app.core.enums import PlatformRole


class _AsyncCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, field, direction):
        reverse = direction < 0
        self._docs.sort(key=lambda d: d.get(field) or datetime.min.replace(tzinfo=timezone.utc), reverse=reverse)
        return self

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    async def to_list(self, length=None):
        return self._docs[:length] if length is not None else self._docs


@pytest.fixture
def mock_user():
    return User(
        id=ObjectId("660011223344556677889901"),
        name="Alex Rivera",
        email="alex@productmind.ai",
        password_hash="mock_hashed_password",
        platform_role=PlatformRole.USER,
        is_active=True,
    )


@pytest.fixture
def mock_workspace(mock_user):
    return Workspace(
        id=ObjectId("660011223344556677889902"),
        name="Apex Ops",
        slug="apex-ops",
        owner_id=mock_user.id,
        is_archived=False,
    )


@pytest.fixture
def fake_db():
    ws_id = ObjectId("660011223344556677889902")
    now = datetime.now(timezone.utc)

    collections_data = {
        Collections.FEATURE_GROUPS: [
            {"_id": ObjectId(), "workspaceId": ws_id, "groupName": "Latency Telemetry", "consolidatedDescription": "Lower API latency", "category": "Performance", "groupingConfidence": 0.91}
        ],
        Collections.FEATURES: [],
        Collections.FEEDBACK_ITEMS: [
            {"_id": ObjectId(), "workspaceId": ws_id, "title": "High latency on export", "description": "CSV takes 20s", "customerName": "Sam", "companyName": "Acme", "category": "Performance", "sentiment": "Negative", "priority": "Urgent"}
        ],
        Collections.PRDS: [
            {"_id": ObjectId(), "workspaceId": ws_id, "title": "Latency Reduction PRD", "version": "1.2.0", "status": "Approved"}
        ],
        Collections.ROADMAP_ITEMS: [
            {"_id": ObjectId(), "workspaceId": ws_id, "title": "Optimize Latency Pipeline", "milestone": "Q4", "status": "In Progress", "progress": 50}
        ],
        Collections.NOTIFICATIONS: [
            {"_id": ObjectId("660011223344556677889950"), "workspaceId": ws_id, "title": "Urgent Signal", "message": "Check feedback", "type": "warning", "link": "/feedback", "read": False, "createdAt": now}
        ],
    }

    def _make_col(name):
        col = MagicMock()
        docs = collections_data.setdefault(name, [])

        col.find = MagicMock(side_effect=lambda q=None: _AsyncCursor(
            [d for d in docs if not (q and q.get("isMarker") == {"$ne": True} and d.get("isMarker"))]
        ))
        col.find_one = AsyncMock(return_value=None)
        col.count_documents = AsyncMock(side_effect=lambda q=None, **kw: sum(
            1 for d in docs
            if not (q and q.get("isMarker") == {"$ne": True} and d.get("isMarker"))
            and (q is None or "read" not in q or d.get("read") == q["read"])
        ))

        async def _insert_one(doc):
            new_doc = dict(doc)
            new_doc.setdefault("_id", ObjectId())
            docs.append(new_doc)
            res = MagicMock()
            res.inserted_id = new_doc["_id"]
            return res

        async def _find_one_and_update(filt, update, **kw):
            for d in docs:
                if d.get("_id") == filt.get("_id") and d.get("workspaceId") == filt.get("workspaceId"):
                    d.update(update.get("$set", {}))
                    return d
            return None

        async def _update_many(filt, update):
            modified = 0
            for d in docs:
                if not d.get("isMarker") and not d.get("read", False):
                    d.update(update.get("$set", {}))
                    modified += 1
            res = MagicMock()
            res.modified_count = modified
            return res

        async def _delete_many(filt):
            before = len(docs)
            docs[:] = [d for d in docs if d.get("isMarker")]
            res = MagicMock()
            res.deleted_count = before - len(docs)
            return res

        async def _update_one(filt, update, upsert=False):
            return MagicMock()

        col.insert_one = AsyncMock(side_effect=_insert_one)
        col.find_one_and_update = AsyncMock(side_effect=_find_one_and_update)
        col.update_many = AsyncMock(side_effect=_update_many)
        col.delete_many = AsyncMock(side_effect=_delete_many)
        col.update_one = AsyncMock(side_effect=_update_one)
        return col

    cols = {name: _make_col(name) for name in collections_data}
    db = MagicMock()
    db.__getitem__ = MagicMock(side_effect=lambda name: cols.setdefault(name, _make_col(name)))
    return db


@pytest.fixture
def client(mock_user, mock_workspace, fake_db):
    ws_repo = AsyncMock()
    ws_repo.find_by_id = AsyncMock(return_value=mock_workspace)
    mem_repo = AsyncMock()
    mem_repo.find_membership = AsyncMock(return_value=None)

    app.dependency_overrides[get_current_user] = lambda: mock_user
    app.dependency_overrides[get_mongo_db] = lambda: fake_db
    app.dependency_overrides[get_workspace_repository] = lambda: ws_repo
    app.dependency_overrides[get_workspace_membership_repository] = lambda: mem_repo
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_global_workspace_search_returns_all_categories(client, mock_workspace):
    resp = client.get(f"/api/v1/search?workspaceId={mock_workspace.id}&q=latency")
    assert resp.status_code == 200
    data = resp.json()
    assert data["query"] == "latency"
    assert data["total"] == 4
    assert len(data["features"]) == 1
    assert data["features"][0]["name"] == "Latency Telemetry"
    assert len(data["feedback"]) == 1
    assert len(data["prds"]) == 1
    assert len(data["roadmap"]) == 1


def test_notifications_list_create_read_and_clear_lifecycle(client, mock_workspace):
    ws_id = str(mock_workspace.id)

    # List initial notifications
    resp = client.get(f"/api/v1/notifications?workspaceId={ws_id}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    assert body["unreadCount"] == 1

    # Create notification
    create_resp = client.post(
        f"/api/v1/notifications?workspaceId={ws_id}",
        json={"title": "PRD Approved", "message": "Ready for roadmap", "type": "success", "link": "/roadmap"},
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["title"] == "PRD Approved"
    assert created["read"] is False

    # Mark single notification read
    read_resp = client.patch(f"/api/v1/notifications/{created['id']}/read?workspaceId={ws_id}")
    assert read_resp.status_code == 200
    assert read_resp.json()["read"] is True

    # Mark all read
    read_all_resp = client.post(f"/api/v1/notifications/read-all?workspaceId={ws_id}")
    assert read_all_resp.status_code == 200
    assert read_all_resp.json()["success"] is True

    # Clear all
    del_resp = client.delete(f"/api/v1/notifications?workspaceId={ws_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["success"] is True
