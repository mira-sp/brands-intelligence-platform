# backend/app/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .core.config import settings

# Import API routers
from .api import brands
from .api.auth import router as auth_router
from .api.visibility import router as visibility_router
from .core.rate_limit import RateLimitMiddleware

app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    debug=settings.debug,
    # Don't expose interactive API docs / OpenAPI schema outside debug mode
    docs_url="/docs" if settings.debug else None,
    redoc_url="/redoc" if settings.debug else None,
    openapi_url="/openapi.json" if settings.debug else None,
)

# Middleware order: the LAST one added runs FIRST (outermost).
# Request flow: CORS -> security headers -> rate limit -> routes, so 429s still get CORS + headers.

# Per-IP rate limiting (stricter for the login endpoints)
app.add_middleware(RateLimitMiddleware)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response


# CORS middleware for frontend (origins configured via CORS_ORIGINS)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-API-Key", "X-CSRF-Protection"],
)

# Public endpoints (no auth)
@app.get("/")
async def read_root():
    return {
        "message": "Brand Intelligence Platform API",
        "version": settings.version,
        "status": "healthy"
    }

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "version": settings.version,
    }

# Include API routers (after the app-level routes above)
app.include_router(auth_router)
app.include_router(brands.router, prefix="/brands", tags=["Brands"])
app.include_router(visibility_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
