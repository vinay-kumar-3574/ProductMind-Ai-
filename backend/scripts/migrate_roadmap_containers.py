"""
ProductMind AI — Hardened Roadmap Container & Item Association Migration
Includes:
- Write-Ahead Manifest (WAL) generated and persisted BEFORE first database write.
- Pre-allocated container ObjectIds recorded in manifest.
- Real-time step progress tracking (PREPARED -> IN_PROGRESS -> COMPLETED / FAILED).
- Granular per-entity tracking to ensure complete rollback safety on partial failure.
"""

import argparse
import asyncio
import json
import os
import sys
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List
from bson import ObjectId, json_util

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database.connection import MongoDBManager
from app.database.collections import Collections
from app.core.enums import ProductRoadmapType, RoadmapTimeHorizon, ProductRoadmapStatus

# Exact 9 roadmap item IDs in Apex workspace targeted for association
EXACT_AFFECTED_ITEM_IDS = [
    ObjectId("6ae0b2f08eb7ad472c041bc3"),
    ObjectId("6ae0b2f08eb7ad472c041bc4"),
    ObjectId("6ae0b2f08eb7ad472c041bc5"),
    ObjectId("6ae0b2f08eb7ad472c041bc6"),
    ObjectId("6ae0b2f08eb7ad472c041bc7"),
    ObjectId("6ae0b2f08eb7ad472c041bc8"),
    ObjectId("6ae0b2f08eb7ad472c041bc9"),
    ObjectId("6ae0b2f08eb7ad472c041bca"),
    ObjectId("6b07ca2bfeae36dab488cdba"),
]

APEX_WORKSPACE_ID = ObjectId("6ae0b2f08eb7ad472c041b97")
APEX_DEFAULT_CONTAINER_ID = ObjectId("6b07d1f034e17cc65749df9d")

TARGET_SECONDARY_WORKSPACES = [
    ObjectId("6af17119c0c8972117cd9ce4"),  # Enterprise Product Strategy Workspace
    ObjectId("6af49043f41a95976f1f38ea"),  # vinay
    ObjectId("6b06eb38277c04a46725c3df"),  # Testing
]

BACKUP_FILENAME = "backup_roadmap_pre_migration_20261126_064542.json"


def save_manifest(manifest_path: str, data: Dict[str, Any]):
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


async def run_migration(dry_run: bool = True):
    db = await MongoDBManager.connect_async()
    print("=" * 70)
    print(f"ProductMind AI — Write-Ahead Hardened Migration [{'DRY RUN' if dry_run else 'APPLY MODE'}]")
    print("=" * 70)

    # -------------------------------------------------------------------------
    # 1. Pre-execution Validation & Safeguards
    # -------------------------------------------------------------------------
    print("1. Validating Pre-Execution Database State...")
    total_roadmaps = await db[Collections.PRODUCT_ROADMAPS].count_documents({})
    if total_roadmaps != 1:
        raise RuntimeError(f"ABORT: Expected exactly 1 existing roadmap, found {total_roadmaps}.")

    apex_existing = await db[Collections.PRODUCT_ROADMAPS].find_one({"_id": APEX_DEFAULT_CONTAINER_ID})
    if not apex_existing or apex_existing.get("workspaceId") != APEX_WORKSPACE_ID:
        raise RuntimeError(f"ABORT: Apex default container {APEX_DEFAULT_CONTAINER_ID} not found or mismatched.")

    matching_null_items = await db[Collections.ROADMAP_ITEMS].count_documents({
        "_id": {"$in": EXACT_AFFECTED_ITEM_IDS},
        "workspaceId": APEX_WORKSPACE_ID,
        "roadmapId": None,
    })
    if matching_null_items != 9:
        raise RuntimeError(f"ABORT: Expected exactly 9 unassigned target items in Apex, found {matching_null_items}.")

    total_apex_items = await db[Collections.ROADMAP_ITEMS].count_documents({"workspaceId": APEX_WORKSPACE_ID})
    if total_apex_items != 9:
        raise RuntimeError(f"ABORT: Expected total Apex items to be 9, found {total_apex_items}.")

    print("  PASS: Pre-execution state validated (1 roadmap, 9 unassigned items in Apex).")

    # -------------------------------------------------------------------------
    # 2. Generate and Persist Write-Ahead Manifest (WAL) BEFORE any DB write
    # -------------------------------------------------------------------------
    timestamp_str = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    mig_id = f"mig_{timestamp_str}_{uuid.uuid4().hex[:8]}"
    manifest_filename = f"migration_manifest_{mig_id}.json"

    # Pre-allocate exact planned container IDs
    planned_containers = []
    for ws_id in TARGET_SECONDARY_WORKSPACES:
        ws_doc = await db[Collections.WORKSPACES].find_one({"_id": ws_id})
        ws_name = ws_doc.get("name") if ws_doc else str(ws_id)
        planned_containers.append({
            "container_id": str(ObjectId()),
            "workspace_id": str(ws_id),
            "workspace_name": ws_name,
            "title": "Main Product Roadmap",
            "inserted": False,
        })

    manifest = {
        "migration_id": mig_id,
        "status": "PREPARED",
        "mode": "DRY_RUN" if dry_run else "LIVE_APPLY",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "backup_filename": BACKUP_FILENAME,
        "expected_initial_counts": {
            "product_roadmaps": 1,
            "unassigned_roadmap_items": 9,
        },
        "apex_workspace_id": str(APEX_WORKSPACE_ID),
        "apex_default_container_id": str(APEX_DEFAULT_CONTAINER_ID),
        "planned_containers": planned_containers,
        "target_item_ids": [str(it_id) for it_id in EXACT_AFFECTED_ITEM_IDS],
        "inserted_container_ids": [],
        "updated_item_ids": [],
        "error": None,
    }

    save_manifest(manifest_filename, manifest)
    print(f"\n2. Write-Ahead Manifest written to: {manifest_filename}")
    print(f"   Status: {manifest['status']}")
    print(f"   Planned Container IDs:")
    for pc in planned_containers:
        print(f"     - '{pc['workspace_name']}' ({pc['workspace_id']}) -> Pre-allocated ID: {pc['container_id']}")

    if dry_run:
        print("\n[DRY RUN] Simulating container insertion & item association without DB modification...")
        for pc in planned_containers:
            manifest["inserted_container_ids"].append(pc["container_id"])
            pc["inserted"] = True
        manifest["updated_item_ids"] = [str(i) for i in EXACT_AFFECTED_ITEM_IDS]
        manifest["status"] = "DRY_RUN_COMPLETED"
        manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
        save_manifest(manifest_filename, manifest)
        print(f"  [DRY RUN] Would insert 3 containers with pre-allocated IDs.")
        print(f"  [DRY RUN] Would update exactly 9 items in Apex to roadmapId: {APEX_DEFAULT_CONTAINER_ID}.")
        print(f"  [DRY RUN] Manifest updated to state: {manifest['status']}.")
        print("=" * 70)
        await MongoDBManager.close_async()
        return manifest

    # -------------------------------------------------------------------------
    # 3. LIVE APPLY: Step-by-Step Progress Tracking in Manifest
    # -------------------------------------------------------------------------
    manifest["status"] = "IN_PROGRESS"
    manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
    save_manifest(manifest_filename, manifest)

    try:
        # Step A: Insert Containers One by One with Pre-allocated IDs
        print("\n3. Inserting Secondary Roadmap Containers...")
        for pc in planned_containers:
            c_oid = ObjectId(pc["container_id"])
            w_oid = ObjectId(pc["workspace_id"])

            container_doc = {
                "_id": c_oid,
                "workspaceId": w_oid,
                "title": pc["title"],
                "description": "Default workspace product roadmap for committed deliverables.",
                "roadmapType": ProductRoadmapType.PRODUCT.value,
                "timeHorizon": RoadmapTimeHorizon.QUARTERLY.value,
                "status": ProductRoadmapStatus.ACTIVE.value,
                "isDefault": True,
                "createdBy": "System Admin",
                "version": "1.0.0",
                "createdAt": datetime.now(timezone.utc),
                "updatedAt": datetime.now(timezone.utc),
            }

            await db[Collections.PRODUCT_ROADMAPS].insert_one(container_doc)
            pc["inserted"] = True
            manifest["inserted_container_ids"].append(str(c_oid))
            manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
            save_manifest(manifest_filename, manifest)
            print(f"  [APPLY] Inserted container for '{pc['workspace_name']}' -> ID: {c_oid}")

        # Step B: Update the 9 Apex Items One by One by Exact ID
        print("\n4. Updating Apex Roadmap Items...")
        for it_id in EXACT_AFFECTED_ITEM_IDS:
            up_res = await db[Collections.ROADMAP_ITEMS].update_one(
                {
                    "_id": it_id,
                    "workspaceId": APEX_WORKSPACE_ID,
                    "roadmapId": None,
                },
                {
                    "$set": {
                        "roadmapId": APEX_DEFAULT_CONTAINER_ID,
                        "updatedAt": datetime.now(timezone.utc),
                    }
                },
            )
            if up_res.modified_count == 1:
                manifest["updated_item_ids"].append(str(it_id))
                manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
                save_manifest(manifest_filename, manifest)
                print(f"  [APPLY] Associated item {it_id} -> roadmapId: {APEX_DEFAULT_CONTAINER_ID}")
            else:
                raise RuntimeError(f"Failed to update expected item {it_id}!")

        # Step C: Complete Migration
        manifest["status"] = "COMPLETED"
        manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
        save_manifest(manifest_filename, manifest)
        print("\n5. Migration Completed Successfully.")
        print(f"   Final Manifest saved at: {manifest_filename}")
        print("=" * 70)

    except Exception as exc:
        manifest["status"] = "FAILED"
        manifest["error"] = str(exc)
        manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
        save_manifest(manifest_filename, manifest)
        print(f"\nCRITICAL: Migration FAILED! Manifest updated to FAILED state at: {manifest_filename}")
        print(f"Error detail: {exc}")
        raise

    finally:
        await MongoDBManager.close_async()

    return manifest


async def main():
    parser = argparse.ArgumentParser(description="Hardened migration with Write-Ahead Manifest.")
    parser.add_argument("--apply", action="store_true", help="Apply live changes to Atlas.")
    args = parser.parse_args()

    await run_migration(dry_run=not args.apply)


if __name__ == "__main__":
    asyncio.run(main())
