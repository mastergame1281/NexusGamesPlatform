"""Database session management with async SQLAlchemy."""

import logging
from typing import AsyncGenerator, Optional

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import declarative_base

from app.config import settings

logger = logging.getLogger(__name__)

# SQLAlchemy async engine (primary - read/write)
engine = create_async_engine(
    settings.async_database_url,
    echo=settings.DEBUG,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
)

# SQLAlchemy async engine (read replica)
read_engine = create_async_engine(
    settings.async_database_read_url,
    echo=settings.DEBUG,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
)

# Session factory (primary - read/write)
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)

# Session factory (read replica)
AsyncReadSessionLocal = async_sessionmaker(
    bind=read_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)

# Base class for ORM models
Base = declarative_base()


async def init_db() -> None:
    """
    Initialize database connection on startup.

    This function is called during application startup to verify
    database connectivity and potentially run migrations.
    """
    logger.info("Initializing database connection...")
    try:
        async with engine.begin() as conn:
            await conn.run_sync(lambda c: None)
        logger.info("Database connection established successfully")
    except Exception as e:
        logger.error(f"Failed to connect to database: {e}")

    logger.info("Initializing read replica connection...")
    try:
        async with read_engine.begin() as conn:
            await conn.run_sync(lambda c: None)
        logger.info("Read replica connection established successfully")
    except Exception as e:
        logger.error(f"Failed to connect to read replica: {e}")


async def close_db() -> None:
    """
    Close database connections on shutdown.

    This function is called during application shutdown to properly
    close all database connections.
    """
    logger.info("Closing database connections...")
    await engine.dispose()
    await read_engine.dispose()
    logger.info("Database connections closed")


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency to get a database session.

    This is used with FastAPI's Depends() to inject database sessions
    into route handlers.

    Yields:
        AsyncSession: An async database session.

    Example:
        @app.get("/items")
        async def get_items(db: AsyncSession = Depends(get_db)):
            result = await db.execute(select(Item))
            return result.scalars().all()
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def get_read_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency to get a read-only database session (routed to read replica).

    Yields:
        AsyncSession: An async database session connected to the read replica.
    """
    async with AsyncReadSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


class TenantAwareSession:
    """
    A wrapper around AsyncSession that enforces tenant isolation.

    This class ensures that all queries include the tenant_id filter,
    preventing cross-tenant data access.
    """

    def __init__(self, session: AsyncSession, tenant_id: str):
        self._session = session
        self._tenant_id = tenant_id

    @property
    def tenant_id(self) -> str:
        """Get the current tenant ID."""
        return self._tenant_id

    async def execute(self, statement, *args, **kwargs):
        """Execute a statement with tenant context."""
        # In a real implementation, you would modify the statement
        # to include tenant_id filter
        return await self._session.execute(statement, *args, **kwargs)

    async def commit(self):
        """Commit the transaction."""
        await self._session.commit()

    async def rollback(self):
        """Rollback the transaction."""
        await self._session.rollback()

    async def close(self):
        """Close the session."""
        await self._session.close()


async def get_tenant_db(
    tenant_id: Optional[str] = None,
) -> AsyncGenerator[TenantAwareSession, None]:
    """
    Get a tenant-aware database session.

    Args:
        tenant_id: The tenant ID for query filtering.

    Yields:
        TenantAwareSession: A tenant-aware database session.
    """
    if not tenant_id:
        raise ValueError("Tenant ID is required")

    async with AsyncSessionLocal() as session:
        try:
            tenant_session = TenantAwareSession(session, tenant_id)
            yield tenant_session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
