import asyncio
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from app.database.connection import MongoDBManager
from app.database.collections import Collections

async def main():
    db = await MongoDBManager.connect_async()
    roadmaps = await db[Collections.PRODUCT_ROADMAPS].count_documents({})
    items = await db[Collections.ROADMAP_ITEMS].count_documents({})
    null_items = await db[Collections.ROADMAP_ITEMS].count_documents({"roadmapId": None})
    prds = await db[Collections.PRDS].count_documents({})
    print(f"LIVE_ATLAS_COUNTS: roadmaps={roadmaps}, total_items={items}, null_items={null_items}, prds={prds}")
    await MongoDBManager.close_async()

if __name__ == "__main__":
    asyncio.run(main())
