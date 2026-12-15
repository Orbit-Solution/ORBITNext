# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import os


class MCPConfig:
    BACKEND_URL: str = os.getenv("ORBITNEXT_BACKEND_URL", "http://backend:8000").rstrip("/")
    SITE_NAME: str = os.getenv("SITE_NAME", "frontend")
    PUBLIC_URL: str = os.getenv("ORBITNEXT_PUBLIC_URL", "http://localhost:8080").rstrip("/")
    REDIS_CACHE_URL: str = os.getenv("REDIS_CACHE_URL", "redis://redis-cache:6379")
    MCP_HOST: str = os.getenv("MCP_HOST", "0.0.0.0")
    MCP_PORT: int = int(os.getenv("MCP_PORT", "8001"))
    RATE_LIMIT_PER_MIN: int = int(os.getenv("MCP_RATE_LIMIT_PER_MIN", "60"))
    ENTITLEMENT_CACHE_TTL: int = int(os.getenv("MCP_ENTITLEMENT_CACHE_TTL", "60"))
    REQUEST_TIMEOUT_SEC: float = float(os.getenv("MCP_REQUEST_TIMEOUT_SEC", "25"))
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").rstrip("/")
    SUPABASE_SECRET_KEY: str = os.getenv("SUPABASE_SECRET_KEY", "")
    FRAPPE_SERVICE_AUTH: str = os.getenv("FRAPPE_SERVICE_AUTH", "").strip()
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "").strip()
    OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "").strip()
