# backend/app/schemas/brand.py
from datetime import datetime
from typing import Optional
from urllib.parse import urlparse

from pydantic import BaseModel, field_validator


def _clean_name(v: str) -> str:
    v = v.strip()
    if not 1 <= len(v) <= 100:
        raise ValueError("Name must be 1-100 characters")
    return v


def _clean_optional(v: Optional[str], max_len: int) -> Optional[str]:
    if v is None:
        return None
    v = v.strip()
    if len(v) > max_len:
        raise ValueError(f"Must be at most {max_len} characters")
    return v or None


def _clean_website(v: Optional[str]) -> Optional[str]:
    v = _clean_optional(v, 300)
    if v is None:
        return None
    if "://" not in v:
        v = "https://" + v
    parsed = urlparse(v)
    if parsed.scheme not in ("http", "https") or not parsed.netloc or "." not in parsed.netloc:
        raise ValueError("Website must be a valid http(s) address")
    return v


class BrandCreate(BaseModel):
    name: str
    industry: Optional[str] = None
    website: Optional[str] = None

    @field_validator("name")
    @classmethod
    def _v_name(cls, v: str) -> str:
        return _clean_name(v)

    @field_validator("industry")
    @classmethod
    def _v_industry(cls, v: Optional[str]) -> Optional[str]:
        return _clean_optional(v, 100)

    @field_validator("website")
    @classmethod
    def _v_website(cls, v: Optional[str]) -> Optional[str]:
        return _clean_website(v)


class BrandUpdate(BaseModel):
    name: Optional[str] = None
    industry: Optional[str] = None
    website: Optional[str] = None

    @field_validator("name")
    @classmethod
    def _v_name(cls, v: Optional[str]) -> Optional[str]:
        return None if v is None else _clean_name(v)

    @field_validator("industry")
    @classmethod
    def _v_industry(cls, v: Optional[str]) -> Optional[str]:
        return _clean_optional(v, 100)

    @field_validator("website")
    @classmethod
    def _v_website(cls, v: Optional[str]) -> Optional[str]:
        return _clean_website(v)


class Brand(BaseModel):
    id: str
    name: str
    industry: Optional[str] = None
    website: Optional[str] = None
    is_active: bool
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
