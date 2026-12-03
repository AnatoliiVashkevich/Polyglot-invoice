"""💲 Fill in prices, version 3 (owner, 2026-12-03): steps + rough range + "didn't forget?" extras. The real AI is never
called (a fake client answers)."""
from types import SimpleNamespace as NS

import pytest

import ai
from tests.test_prices import Fake


def door():
    e = lambda label, low, high, lic=False: ai.AiScopeExtra(label=label, low=low, high=high, license=lic)
    return ai.AiScopes(jobs=[ai.AiScopeJob(title="Установка двери", low=450, high=250,
                                           steps=["Выставить коробку", "Навесить полотно", "Поставить наличники", " "],
                                           extras=[e("Снять старую дверь", 10, 25), e("Поставить наличники", 60, 120),
                                                   e("Вывоз мусора", 0, 0), e("Розетка рядом", 120, 250, True), e("", 5, 9)])])


def test_the_work_reaches_the_ai_and_the_answer_is_cleaned(monkeypatch):
    fake = Fake(answer=door())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    jobs = ai.price_scope(["установка двери", " "], "Boca Raton, FL", "handyman")
    sent = fake.calls[0]
    assert "AREA OF THE JOB: Boca Raton, FL" in sent["input"] and "1. установка двери" in sent["input"]
    assert "EVERYTHING UNTIL THE RESULT IS FINISHED" in sent["instructions"]
    job = jobs[0]
    assert (job["low"], job["high"]) == (250, 450)
    assert job["steps"] == ["Выставить коробку", "Навесить полотно", "Поставить наличники"]
    # an extra that is a step, with no price, or with no name is dropped; the licence warning is kept
    assert [x["label"] for x in job["extras"]] == ["Снять старую дверь", "Розетка рядом"]
    assert job["extras"][1]["license"] is True


def test_nothing_to_price_asks_nothing_and_no_ai_says_so(monkeypatch):
    fake = Fake(answer=door())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    assert ai.price_scope(["", "  "]) == [] and fake.calls == []
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=Fake(error=RuntimeError("quota"))))
    with pytest.raises(ai.AiUnavailable):
        ai.price_scope(["mount a TV"])


def test_the_scope_endpoint_uses_the_job_address(monkeypatch):
    from tests.test_ai import use_fake
    import main
    from fastapi.testclient import TestClient
    import auth
    fake_ai = use_fake(monkeypatch, answer=door())
    main.app.dependency_overrides[auth.current_user] = lambda: "me"
    try:
        web = TestClient(main.app)
        r = web.post("/api/ai/scope", json={"texts": ["установка двери"], "address": "Boca Raton, FL"})
        assert r.status_code == 200 and r.json()["jobs"][0]["title"] == "Установка двери" and r.json()["as_of"]
        assert "Boca Raton" in fake_ai.calls[-1]["input"]
        use_fake(monkeypatch, error=RuntimeError("quota"))
        assert web.post("/api/ai/scope", json={"texts": ["x"]}).status_code == 503
    finally:
        main.app.dependency_overrides.clear()
