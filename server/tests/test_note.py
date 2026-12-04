"""🎤 A note said by voice -> a tidier version to choose (owner, 2026-12-03). The real AI is never called."""
from types import SimpleNamespace as NS

import pytest
from fastapi.testclient import TestClient

import ai
import auth
import main
from tests.test_prices import Fake


def test_the_note_is_tidied_and_nothing_said_asks_nothing(monkeypatch):
    fake = Fake(answer=ai.AiNote(text="  - Купить клей для ПВХ\n- Купить бруски 2x4  "))
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    assert ai.tidy_note("ну короче купить клей для пвх и эти бруски два на четыре", "handyman") == "- Купить клей для ПВХ\n- Купить бруски 2x4"
    sent = fake.calls[0]
    assert sent["text_format"] is ai.AiNote and "EVERY fact" in sent["instructions"] and sent["input"].startswith("ну короче")
    assert ai.tidy_note("   ") == "" and len(fake.calls) == 1
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=Fake(error=RuntimeError("quota"))))
    with pytest.raises(ai.AiUnavailable):
        ai.tidy_note("x")


def test_the_endpoint(monkeypatch):
    from tests.test_ai import use_fake
    use_fake(monkeypatch, answer=ai.AiNote(text="Позвонить Анне в 5"))
    main.app.dependency_overrides[auth.current_user] = lambda: "me"
    try:
        web = TestClient(main.app)
        r = web.post("/api/ai/note", json={"text": "позвонить анне в пять"})
        assert r.status_code == 200 and r.json() == {"text": "Позвонить Анне в 5"}
        assert web.post("/api/ai/note", json={"text": ""}).status_code == 422
        use_fake(monkeypatch, error=RuntimeError("quota"))
        assert web.post("/api/ai/note", json={"text": "x"}).status_code == 503
    finally:
        main.app.dependency_overrides.clear()
