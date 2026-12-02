"""
ProductMind AI — Write-Ahead Manifest Partial-Failure Rollback Script
Supports:
1. Dry-run mode (--dry-run) and Apply mode (--apply).
2. Reads from Write-Ahead Manifest and pre-migration backup file.
3. Partial-failure recovery:
   - Recovers if 1, 2, or 3 containers were inserted.
   - Recovers if 0, some, or all 9 items were updated.
4. Pre-rollback verification:
   - Validates item workspaceId and current roadmapId before restoring.
   - Validates container workspaceId and isDefault before deleting.
   - Preserves the Apex default container (6b07d1f034e17cc65749df9d) intact.
"""

import argparse
import asyncio
import glob
import json
import os
import sys
from bson import ObjectId, json_util

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database.connection import MongoDBManager
from app.database.collections import Collections

APEX_WORKSPACE_ID = ObjectId("6ae0b2f08eb7ad472c041b97")
APEX_DEFAULT_CONTAINER_ID = ObjectId("6b07d1f034e17cc65749df9d")

TARGET_SECONDARY_WORKSPACES = [
    ObjectId("6af17119c0c8972117cd9ce4"),
    ObjectId("6af49043f41a95976f1f38ea"),
    ObjectId("6b06eb38277c04a46725c3df"),
]


async def run_rollback(manifest_file: str, backup_file: str, dry_run: bool = True):
    print("=" * 70)
    print(f"ProductMind AI — Partial-Failure Rollback [{'DRY RUN' if dry_run else 'APPLY MODE'}]")
    print(f"Manifest Source: {manifest_file}")
    print(f"Backup Source:   {backup_file}")
    print("=" * 70)

    if not os.path.exists(manifest_file):
        raise FileNotFoundError(f"Manifest file not found: {manifest_file}")
    if not os.path.exists(backup_file):
        raise FileNotFoundError(f"Backup file not found: {backup_file}")

    with open(manifest_file, "r", encoding="utf-8") as f:
        manifest_data = json.load(f)

    with open(backup_file, "r", encoding="utf-8") as f:
        backup_data = json_util.loads(f.read())

    backup_items = {it["_id"]: it for it in backup_data.get("affected_roadmap_items", [])}
    if len(backup_items) != 9:
        raise ValueError(f"Expected 9 backup items, found {len(backup_items)}!")

    db = await MongoDBManager.connect_async()

    # -------------------------------------------------------------------------
    # 1. Inspect & Roll Back Modified Roadmap Items
    # -------------------------------------------------------------------------
    print("\n1. Inspecting Roadmap Items for Rollback...")
    target_item_ids = [ObjectId(iid) for iid in manifest_data.get("target_item_ids", [])]
    items_to_revert = []

    for it_oid in target_item_ids:
        current = await db[Collections.ROADMAP_ITEMS].find_one({"_id": it_oid})
        if not current:
            print(f"  [Item {it_oid}] NOT FOUND in database. Skipping.")
            continue

        if it_oid not in backup_items:
            raise RuntimeError(f"ABORT: Item {it_oid} has no reference document in backup file!")
        backup_doc = backup_items[it_oid]

        curr_rm_id = current.get("roadmapId")
        curr_ws_id = current.get("workspaceId")

        # Validation 1: Workspace matching
        if curr_ws_id != APEX_WORKSPACE_ID or curr_ws_id != backup_doc.get("workspaceId"):
            raise RuntimeError(f"ABORT: Item {it_oid} belongs to unexpected workspace {curr_ws_id}!")

        # Validation 2: roadmapId must be APEX_DEFAULT_CONTAINER_ID or None
        if curr_rm_id not in (APEX_DEFAULT_CONTAINER_ID, None):
            raise RuntimeError(
                f"ABORT: Item {it_oid} has unexpected roadmapId '{curr_rm_id}' (not Apex container or null). "
                f"Refusing to overwrite possible user modification!"
            )

        # Validation 3: Subsequent User Edit Protection (Field-by-Field Diff)
        # Compare all fields between current DB document and backup.
        # Allow ONLY migration-intended differences: 'roadmapId' and 'updatedAt'.
        # If any other field (title, description, status, priority, dates, milestone, tags, etc.) was altered,
        # abort immediately to protect user data from being overwritten.
        all_keys = set(current.keys()) | set(backup_doc.keys())
        discrepancies = []
        for key in all_keys:
            if key in ("roadmapId", "updatedAt"):
                continue
            curr_val = current.get(key)
            back_val = backup_doc.get(key)
            if curr_val != back_val:
                discrepancies.append(f"Field '{key}': current={curr_val!r} vs backup={back_val!r}")

        if discrepancies:
            raise RuntimeError(
                f"CONFLICT DETECTED on item {it_oid} ('{current.get('title')}'):\n"
                f"Item has subsequent user edits outside migration scope:\n"
                + "\n".join(f"  - {d}" for d in discrepancies) + "\n"
                f"Aborting rollback to protect user edits!"
            )

        # Check roadmapId status
        if curr_rm_id == APEX_DEFAULT_CONTAINER_ID:
            print(f"  [Item {it_oid}] Linked to Apex container & clean (no edit conflicts) -> Eligible for restoration.")
            items_to_revert.append(it_oid)
        elif curr_rm_id is None:
            print(f"  [Item {it_oid}] Already unassigned (roadmapId is null) & matches backup -> No change needed.")

    print(f"  Found {len(items_to_revert)} item(s) requiring restoration.")

    if not dry_run and items_to_revert:
        for it_oid in items_to_revert:
            backup_doc = backup_items[it_oid]
            await db[Collections.ROADMAP_ITEMS].replace_one({"_id": it_oid}, backup_doc)
            print(f"  [RESTORED] Item {it_oid} restored to exact backup state (roadmapId: None).")

    # -------------------------------------------------------------------------
    # 2. Inspect & Roll Back Inserted Containers
    # -------------------------------------------------------------------------
    print("\n2. Inspecting Created Containers for Rollback...")
    # Inspect ALL IDs in either inserted_container_ids OR planned_containers.
    # This guarantees that if a crash occurred immediately after insert_one but before updating manifest,
    # the container will still be discovered and safely verified/reverted.
    candidate_c_ids = set()
    for cid in manifest_data.get("inserted_container_ids", []):
        candidate_c_ids.add(ObjectId(cid))
    for pc in manifest_data.get("planned_containers", []):
        if "container_id" in pc:
            candidate_c_ids.add(ObjectId(pc["container_id"]))

    containers_to_delete = []
    for c_oid in sorted(candidate_c_ids):
        c_doc = await db[Collections.PRODUCT_ROADMAPS].find_one({"_id": c_oid})
        if not c_doc:
            print(f"  [Container {c_oid}] Not found in database (never created or already deleted). Skipping.")
            continue

        c_ws_id = c_doc.get("workspaceId")
        c_is_default = c_doc.get("isDefault")
        c_title = c_doc.get("title")
        c_created_by = c_doc.get("createdBy")

        # Safety assertions before deletion
        if c_oid == APEX_DEFAULT_CONTAINER_ID:
            raise RuntimeError(f"CRITICAL SAFETY VIOLATION: Attempted to delete Apex default container {c_oid}!")
        if c_ws_id not in TARGET_SECONDARY_WORKSPACES:
            raise RuntimeError(f"ABORT: Container {c_oid} does not belong to secondary workspaces (ws: {c_ws_id})!")
        if not c_is_default or c_title != "Main Product Roadmap":
            raise RuntimeError(f"ABORT: Container {c_oid} metadata mismatch (isDefault: {c_is_default}, title: {c_title})!")
        if c_created_by != "System Admin":
            raise RuntimeError(f"ABORT: Container {c_oid} createdBy mismatch ({c_created_by} != System Admin)!")

        print(f"  [Container {c_oid}] Verified secondary container for ws {c_ws_id} -> Eligible for deletion.")
        containers_to_delete.append(c_oid)

    print(f"  Found {len(containers_to_delete)} container(s) eligible for deletion.")

    if not dry_run and containers_to_delete:
        del_res = await db[Collections.PRODUCT_ROADMAPS].delete_many({"_id": {"$in": containers_to_delete}})
        print(f"  [DELETED] Deleted exactly {del_res.deleted_count} container(s).")

    # -------------------------------------------------------------------------
    # 3. Verify Apex Container Preservation
    # -------------------------------------------------------------------------
    print("\n3. Verifying Apex Default Container...")
    apex_rm = await db[Collections.PRODUCT_ROADMAPS].find_one({"_id": APEX_DEFAULT_CONTAINER_ID})
    assert apex_rm is not None, "CRITICAL: Apex default container missing!"
    assert apex_rm.get("workspaceId") == APEX_WORKSPACE_ID, "Apex container workspaceId corrupted!"
    assert apex_rm.get("isDefault") is True, "Apex container isDefault corrupted!"
    print(f"  PASS: Apex container {APEX_DEFAULT_CONTAINER_ID} verified intact.")

    print("\nRollback dry-run completed successfully.")
    print("=" * 70)
    await MongoDBManager.close_async()


async def main():
    parser = argparse.ArgumentParser(description="Partial-failure rollback script.")
    parser.add_argument("--manifest", type=str, default=None, help="Path to migration manifest JSON.")
    parser.add_argument("--backup", type=str, default="backup_roadmap_pre_migration_20261126_064542.json", help="Path to backup JSON.")
    parser.add_argument("--apply", action="store_true", help="Apply rollback changes to live database.")
    args = parser.parse_args()

    manifest_path = args.manifest
    if not manifest_path:
        manifests = sorted(glob.glob("migration_manifest_*.json"), reverse=True)
        if not manifests:
            raise FileNotFoundError("No migration manifest found. Pass --manifest explicitly.")
        manifest_path = manifests[0]

    await run_rollback(manifest_file=manifest_path, backup_file=args.backup, dry_run=not args.apply)


if __name__ == "__main__":
    asyncio.run(main())
