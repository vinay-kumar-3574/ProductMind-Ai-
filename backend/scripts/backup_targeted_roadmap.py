"""
ProductMind AI — Targeted Pre-Migration Backup Script
Exports:
  1. The existing Apex default roadmap container document.
  2. The exact 9 roadmap_items in Apex workspace targeted for association.
  3. The 3 workspace documents slated to receive new default containers.

Formats as BSON-safe JSON with an ISO timestamped filename and verified counts.
READ-ONLY: Does not modify any database records.
"""

import asyncio
import os
import sys
from datetime import datetime, timezone
from bson import ObjectId, json_util

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database.connection import MongoDBManager
from app.database.collections import Collections


async def run_targeted_backup():
    db = await MongoDBManager.connect_async()
    print("=" * 70)
    print("ProductMind AI — Targeted Pre-Migration Backup")
    print("=" * 70)

    apex_ws_oid = ObjectId("6ae0b2f08eb7ad472c041b97")
    apex_roadmap_oid = ObjectId("6b07d1f034e17cc65749df9d")
    other_ws_oids = [
        ObjectId("6af17119c0c8972117cd9ce4"),
        ObjectId("6af49043f41a95976f1f38ea"),
        ObjectId("6b06eb38277c04a46725c3df"),
    ]

    # 1. Export existing Apex default roadmap container
    apex_roadmap = await db[Collections.PRODUCT_ROADMAPS].find_one({"_id": apex_roadmap_oid})

    # 2. Export 9 affected roadmap items in Apex workspace (roadmapId is null)
    items_cursor = db[Collections.ROADMAP_ITEMS].find({
        "workspaceId": apex_ws_oid,
        "$or": [{"roadmapId": None}, {"roadmapId": {"$exists": False}}],
    })
    target_items = await items_cursor.to_list(length=None)

    # 3. Export 3 target workspaces receiving new containers
    workspaces_cursor = db[Collections.WORKSPACES].find({
        "_id": {"$in": other_ws_oids}
    })
    target_workspaces = await workspaces_cursor.to_list(length=None)

    # Verification checks
    print("Targeted Document Counts Verification:")
    print(f"  [1] Apex Default Roadmap Container: {1 if apex_roadmap else 0} document (Expected: 1)")
    print(f"  [2] Affected Apex Roadmap Items:   {len(target_items)} documents (Expected: 9)")
    print(f"  [3] Workspaces Receiving Containers: {len(target_workspaces)} documents (Expected: 3)")

    if not apex_roadmap or len(target_items) != 9 or len(target_workspaces) != 3:
        print("WARNING: Document count mismatch against expected audit targets!")
    else:
        print("PASS: All document counts match audit specifications exactly (1 + 9 + 3).")

    # Generate timestamped backup file
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_filename = f"backup_roadmap_pre_migration_{timestamp}.json"
    backup_path = os.path.abspath(backup_filename)

    payload = {
        "metadata": {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "environment": "MongoDB Atlas Live Cluster",
            "target_database": db.name,
            "counts": {
                "apex_default_roadmap": 1 if apex_roadmap else 0,
                "affected_roadmap_items": len(target_items),
                "workspaces_receiving_containers": len(target_workspaces),
            },
            "apex_default_container_id": str(apex_roadmap_oid),
            "apex_workspace_id": str(apex_ws_oid),
        },
        "apex_default_roadmap": apex_roadmap,
        "affected_roadmap_items": target_items,
        "target_workspaces": target_workspaces,
    }

    with open(backup_path, "w", encoding="utf-8") as f:
        f.write(json_util.dumps(payload, indent=2))

    print(f"\nTargeted backup successfully generated:")
    print(f"  File: {backup_path}")
    print(f"  Size: {os.path.getsize(backup_path)} bytes")
    print("=" * 70)

    await MongoDBManager.close_async()
    return backup_path


if __name__ == "__main__":
    asyncio.run(run_targeted_backup())
