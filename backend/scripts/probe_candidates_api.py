import asyncio
import sys
import os
import traceback

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from app.database.connection import MongoDBManager
from app.repositories.roadmap_repository import RoadmapRepository, ProductRoadmapRepository
from app.repositories.workspace_repository import WorkspaceRepository
from app.repositories.user_repository import WorkspaceMembershipRepository
from app.repositories.prd_repository import PRDRepository
from app.repositories.intelligence_repository import FeatureGroupRepository, PrioritizationScenarioRepository
from app.services.roadmap_service import RoadmapService
from app.models.auth import User
from bson import ObjectId

async def main():
    db = await MongoDBManager.connect_async()
    user = User(_id=ObjectId("6ae0b2f08eb7ad472c041b96"), email="alex.rivera@productmind.ai", name="Alex Rivera", role="admin", passwordHash="hash123456")
    ws_id = "6ae0b2f08eb7ad472c041b97"
    service = RoadmapService(
        roadmap_repo=RoadmapRepository(db),
        product_roadmap_repo=ProductRoadmapRepository(db),
        workspace_repo=WorkspaceRepository(db),
        membership_repo=WorkspaceMembershipRepository(db),
        prd_repo=PRDRepository(db),
        feature_group_repo=FeatureGroupRepository(db),
        prioritization_repo=PrioritizationScenarioRepository(db),
    )
    try:
        res = await service.get_candidates(workspace_id=ws_id, user=user)
        print(f"SUCCESS: total={res.total}, items_count={len(res.items)}")
        for it in res.items:
            print(f"  Candidate: '{it.title}' | prd_id={it.prd_id} | is_approved={it.is_approved_for_roadmap} | status={it.prd_status}")
    except Exception as e:
        print(f"EXCEPTION: {type(e)}: {e}")
        traceback.print_exc()
    await MongoDBManager.close_async()

if __name__ == "__main__":
    asyncio.run(main())
