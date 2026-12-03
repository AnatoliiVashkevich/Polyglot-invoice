"""Every AI endpoint goes through ONE gate, main.ai_user (owner, 2026-12-03): when the AI balance check is added there,
it must switch off ALL the AI at once. This test fails if a new /api/ai/* endpoint forgets the gate."""
import main


def _depends_on(dependant, fn) -> bool:
    return any(d.call is fn or _depends_on(d, fn) for d in dependant.dependencies)


def test_every_ai_endpoint_goes_through_the_one_gate():
    ai_routes = [r for r in main.app.routes if getattr(r, "path", "").startswith("/api/ai/")]
    assert len(ai_routes) >= 8   # check, voice, job, lines, prices, price-talk, scope, price-step, receipt…
    # WebSocket ones call the gate inside (no Authorization header in a browser WebSocket): each has its own test
    # that it refuses when the gate says no (test_live_voice.py)
    missing = [r.path for r in ai_routes if r.path not in main.AI_SOCKETS and not _depends_on(r.dependant, main.ai_user)]
    assert missing == [], f"AI endpoints without the gate: {missing}"
    assert main.AI_SOCKETS == {"/api/ai/voice-live"}   # a new socket: add its "gate says no" test, then add it here
