# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import hashlib
import hmac
import sys
from pathlib import Path

MCP_DIR = str(Path(__file__).resolve().parent.parent / "mcp_server")
if MCP_DIR not in sys.path:
    sys.path.insert(0, MCP_DIR)

from stripe_utils import verify_stripe_webhook_signature  # noqa: E402


def _make_sig(payload: str, secret: str, ts: int) -> str:
    mac = hmac.new(secret.encode(), f"{ts}.{payload}".encode(), hashlib.sha256).hexdigest()
    return f"t={ts},v1={mac}"


def test_valid_stripe_signature_accepted():
    payload = '{"type":"checkout.session.completed"}'
    secret = "whsec_test_12345"
    ts = 1765000000
    sig = _make_sig(payload, secret, ts)
    assert verify_stripe_webhook_signature(payload, sig, secret, now_ts=ts + 10) is True


def test_tampered_payload_rejected():
    secret = "whsec_test_12345"
    ts = 1765000000
    sig = _make_sig('{"plan":"starter"}', secret, ts)
    assert verify_stripe_webhook_signature('{"plan":"enterprise"}', sig, secret, now_ts=ts) is False


def test_wrong_webhook_secret_rejected():
    payload = '{"type":"invoice.paid"}'
    ts = 1765000000
    sig = _make_sig(payload, "whsec_real", ts)
    assert verify_stripe_webhook_signature(payload, sig, "whsec_wrong", now_ts=ts) is False


def test_expired_replay_timestamp_rejected():
    payload = '{"type":"invoice.paid"}'
    secret = "whsec_test_12345"
    ts = 1765000000
    sig = _make_sig(payload, secret, ts)
    assert (
        verify_stripe_webhook_signature(
            payload, sig, secret, tolerance_seconds=300, now_ts=ts + 999
        )
        is False
    )
