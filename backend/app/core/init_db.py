# backend/app/core/init_db.py
import logging
import asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from .database import engine, Base, AsyncSessionLocal
from ..models.brand import Brand  # noqa: F401 - registers the brands table
from ..models.user import User
from ..models import visibility as _visibility_models  # noqa: F401 - registers the visibility tables
from .config import settings

logger = logging.getLogger(__name__)

async def create_tables():
    """Create all database tables"""
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        logger.info("Database tables created successfully")
    except Exception as e:
        logger.error(f"Failed to create tables: {e}")
        raise

async def create_admin_user():
    """Create the first admin from ADMIN_EMAIL / ADMIN_PASSWORD if no users exist yet."""
    from .security import hash_password

    async with AsyncSessionLocal() as session:
        if (await session.execute(select(User).limit(1))).scalar_one_or_none():
            return
        if not settings.admin_email or not settings.admin_password:
            logger.warning("No users exist. Set ADMIN_EMAIL and ADMIN_PASSWORD and re-run init_db to create an admin.")
            return
        if len(settings.admin_password) < 12:
            raise ValueError("ADMIN_PASSWORD must be at least 12 characters")
        session.add(User(
            email=settings.admin_email.strip().lower(),
            hashed_password=hash_password(settings.admin_password),
            role="admin",
        ))
        await session.commit()
        logger.info("Initial admin user created")


async def init_database():
    """Create the tables and the first admin user. Safe to run again."""
    try:
        logger.info("Starting database initialization...")
        await create_tables()
        await create_admin_user()
        logger.info("Database initialization completed successfully")
    except Exception as e:
        logger.error(f"Database initialization failed: {e}")
        raise

if __name__ == "__main__":
    asyncio.run(init_database())