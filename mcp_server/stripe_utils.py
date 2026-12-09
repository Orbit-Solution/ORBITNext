# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import hashlib
import hmac
import time


def verify_stripe_webhook_signature(
    payload: bytes | str,
    sig_header: str,
    webhook_secret: str,
    tolerance_seconds: int = 300,
    now_ts: int | None = None,
) -> bool:
    """Verify a Stripe-Signature HMAC-SHA256 header with replay protection."""
    if not sig_header or not webhook_secret:
        return False

    parts: dict[str, str] = {}
    for item in sig_header.split(","):
        if "=" in item:
            k, v = item.split("=", 1)
            parts[k.strip()] = v.strip()

    ts_raw = parts.get("t")
    v1_sig = parts.get("v1")
    if not ts_raw or not v1_sig or not ts_raw.isdigit():
        return False

    timestamp = int(ts_raw)
    current = int(time.time()) if now_ts is None else now_ts
    if abs(current - timestamp) > tolerance_seconds:
        return False

    payload_str = payload.decode("utf-8") if isinstance(payload, bytes) else payload
    signed = f"{timestamp}.{payload_str}".encode("utf-8")
    expected = hmac.new(webhook_secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, v1_sig)
