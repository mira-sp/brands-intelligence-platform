# backend/app/api/brands.py
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.database import get_db
from ..core.security import require_role, require_user
from ..models.brand import Brand
from ..schemas.brand import Brand as BrandSchema, BrandCreate, BrandUpdate

# All endpoints in this router require a logged-in user (session, JWT) or the service API key
router = APIRouter(dependencies=[Depends(require_user)])
_editor = require_role("admin", "analyst")


async def _get_active(db: AsyncSession, brand_id: str) -> Brand:
    brand = (await db.execute(select(Brand).where(Brand.id == brand_id, Brand.is_active.is_(True)))).scalar_one_or_none()
    if not brand:
        raise HTTPException(status_code=404, detail="Brand not found")
    return brand


async def _ensure_unique_name(db: AsyncSession, name: str, exclude_id: str = None) -> None:
    q = select(Brand.id).where(func.lower(Brand.name) == name.lower(), Brand.is_active.is_(True))
    if exclude_id:
        q = q.where(Brand.id != exclude_id)
    if (await db.execute(q)).first():
        raise HTTPException(status_code=409, detail="A brand with this name already exists")


@router.get("", response_model=List[BrandSchema])
@router.get("/", response_model=List[BrandSchema], include_in_schema=False)
async def get_brands(db: AsyncSession = Depends(get_db)):
    """All active brands, oldest first."""
    return (await db.execute(select(Brand).where(Brand.is_active.is_(True)).order_by(Brand.created_at))).scalars().all()


@router.post("", response_model=BrandSchema, status_code=201, dependencies=[Depends(_editor)])
@router.post("/", response_model=BrandSchema, status_code=201, dependencies=[Depends(_editor)], include_in_schema=False)
async def create_brand(body: BrandCreate, db: AsyncSession = Depends(get_db)):
    await _ensure_unique_name(db, body.name)
    brand = Brand(name=body.name, industry=body.industry, website=body.website)
    db.add(brand)
    await db.commit()
    await db.refresh(brand)
    return brand


@router.patch("/{brand_id}", response_model=BrandSchema, dependencies=[Depends(_editor)])
async def update_brand(brand_id: str, body: BrandUpdate, db: AsyncSession = Depends(get_db)):
    brand = await _get_active(db, brand_id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("name") is None:
        changes.pop("name", None)  # name can't be cleared
    if "name" in changes:
        await _ensure_unique_name(db, changes["name"], exclude_id=brand_id)
    for key, value in changes.items():
        setattr(brand, key, value)
    await db.commit()
    await db.refresh(brand)
    return brand


@router.delete("/{brand_id}", status_code=204, dependencies=[Depends(require_role("admin"))])
async def archive_brand(brand_id: str, db: AsyncSession = Depends(get_db)):
    """Hide a brand. Its history is kept in the database."""
    brand = await _get_active(db, brand_id)
    brand.is_active = False
    await db.commit()
