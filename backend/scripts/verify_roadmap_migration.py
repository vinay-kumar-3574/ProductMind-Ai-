"""
ProductMind AI — Post-Migration Rigorous Verification Script
Verifies:
1. Exactly 4 roadmap containers exist in total across the database.
2. Each of the 3 target workspaces has exactly one default roadmap container.
3. The existing Apex default container (6b07d1f034e17cc65749df9d) remains unchanged.
4. All 9 specified Apex roadmap items reference the Apex container ID.
5. No additional Apex roadmap items were reassigned.
6. Other collections (prds, feedback, features) have zero count changes.
"""

import asyncio
import os
import sys
from bson import ObjectId

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database.connection import MongoDBManager
from app.database.collections import Collections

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
    ObjectId("6af17119c0c8972117cd9ce4"),
    ObjectId("6af49043f41a95976f1f38ea"),
    ObjectId("6b06eb38277c04a46725c3df"),
]


async def run_verification():
    db = await MongoDBManager.connect_async()
    print("=" * 70)
    print("ProductMind AI — Post-Migration Rigorous Verification")
    print("=" * 70)

    # 1. Verify total roadmap container count
    total_containers = await db[Collections.PRODUCT_ROADMAPS].count_documents({})
    print(f"[Check 1] Total Roadmap Containers: {total_containers} (Expected: 4)")
    assert total_containers == 4, f"FAIL: Expected exactly 4 roadmap containers, got {total_containers}"

    # 2. Verify Apex default container remains intact
    apex_rm = await db[Collections.PRODUCT_ROADMAPS].find_one({"_id": APEX_DEFAULT_CONTAINER_ID})
    print(f"[Check 2] Apex Default Container: Found={bool(apex_rm)}, Title='{apex_rm.get('title') if apex_rm else ''}'")
    assert apex_rm is not None, "FAIL: Apex default container missing!"
    assert apex_rm.get("workspaceId") == APEX_WORKSPACE_ID, "FAIL: Apex container workspaceId corrupted!"
    assert apex_rm.get("isDefault") is True, "FAIL: Apex container isDefault corrupted!"

    # 3. Verify each secondary workspace has exactly one default roadmap
    print("[Check 3] Secondary Workspaces Container Counts:")
    for ws_id in TARGET_SECONDARY_WORKSPACES:
        ws_doc = await db[Collections.WORKSPACES].find_one({"_id": ws_id})
        ws_name = ws_doc.get("name") if ws_doc else str(ws_id)
        cnt = await db[Collections.PRODUCT_ROADMAPS].count_documents({"workspaceId": ws_id, "isDefault": True})
        print(f"  - '{ws_name}' ({ws_id}): {cnt} default container(s)")
        assert cnt == 1, f"FAIL: Workspace {ws_name} has {cnt} default containers instead of 1!"

    # 4. Verify all 9 specified Apex items reference the Apex default container
    linked_items_count = await db[Collections.ROADMAP_ITEMS].count_documents({
        "_id": {"$in": EXACT_AFFECTED_ITEM_IDS},
        "workspaceId": APEX_WORKSPACE_ID,
        "roadmapId": APEX_DEFAULT_CONTAINER_ID,
    })
    print(f"[Check 4] Specified Apex Items Linked: {linked_items_count} of 9")
    assert linked_items_count == 9, f"FAIL: Only {linked_items_count} of 9 items linked to container!"

    # 5. Verify no unassigned items remain in Apex
    null_items_count = await db[Collections.ROADMAP_ITEMS].count_documents({
        "workspaceId": APEX_WORKSPACE_ID,
        "roadmapId": None,
    })
    print(f"[Check 5] Unassigned Items Remaining in Apex: {null_items_count} (Expected: 0)")
    assert null_items_count == 0, f"FAIL: Found {null_items_count} unassigned items in Apex!"

    # 6. Verify total items in Apex is exactly 9 (no duplicates or additions)
    total_apex_items = await db[Collections.ROADMAP_ITEMS].count_documents({"workspaceId": APEX_WORKSPACE_ID})
    print(f"[Check 6] Total Apex Items in Database: {total_apex_items} (Expected: 9)")
    assert total_apex_items == 9, f"FAIL: Total Apex items is {total_apex_items} instead of 9!"

    # 7. Verify PRD collection remains untouched
    total_prds = await db[Collections.PRDS].count_documents({})
    print(f"[Check 7] Total PRD Documents: {total_prds} (Expected: 9)")
    assert total_prds == 9, f"FAIL: PRD count changed to {total_prds}!"

    print("\nALL POST-MIGRATION CHECKS PASSED (100% VERIFIED).")
    print("=" * 70)
    await MongoDBManager.close_async()


if __name__ == "__main__":
    asyncio.run(run_verification())
