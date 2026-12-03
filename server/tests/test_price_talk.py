"""💲 Fill in prices, version 4 (owner, 2026-12-03): a list that talks. The real AI is never called."""
from types import SimpleNamespace as NS

import pytest
from fastapi.testclient import TestClient

import ai
import auth
import main
from tests.test_prices import Fake


def answer():
    i = lambda title, low, high, q="", quick=(): ai.AiTalkItem(title=title, low=low, high=high, question=q, quick_answers=list(quick))
    return ai.AiTalk(message="Обычные цены", items=[
        i("Установка двери", 450, 150, "Какая дверь?", ["Межкомнатная", "Входная", " ", "a", "b", "c"]),
        i("Сборка кронштейна", 20, 60, "", ["лишнее"]),
        i("  ", 1, 2),
    ])


def test_the_whole_talk_reaches_the_ai_and_the_list_is_cleaned(monkeypatch):
    fake = Fake(answer=answer())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    talk = [{"role": "user", "content": "Установка двери, ТВ"}, {"role": "assistant", "content": "{...}"},
            {"role": "user", "content": "О пункте «ТВ»: 55 дюймов"}, {"role": "system", "content": "ignored"}]
    r = ai.price_talk(talk, "Boca Raton, FL", "handyman")
    sent = fake.calls[0]
    assert [m["role"] for m in sent["input"]] == ["user", "assistant", "user"]   # the whole talk, nothing else
    assert "Boca Raton" in sent["instructions"] and "ONE visit" in sent["instructions"]
    door, mount = r["items"]
    assert (door["low"], door["high"]) == (150, 450) and door["quick_answers"] == ["Межкомнатная", "Входная", "a", "b"]
    assert mount["question"] == "" and mount["quick_answers"] == []   # nothing to ask: no quick answers
    assert len(r["items"]) == 2 and r["message"] == "Обычные цены"


def test_nothing_new_from_the_worker_asks_nothing_and_no_ai_says_so(monkeypatch):
    fake = Fake(answer=answer())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    assert ai.price_talk([{"role": "assistant", "content": "x"}]) == {"message": "", "items": []} and fake.calls == []
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=Fake(error=RuntimeError("quota"))))
    with pytest.raises(ai.AiUnavailable):
        ai.price_talk([{"role": "user", "content": "TV"}])


def test_the_endpoint(monkeypatch):
    from tests.test_ai import use_fake
    fake_ai = use_fake(monkeypatch, answer=answer())
    main.app.dependency_overrides[auth.current_user] = lambda: "me"
    try:
        web = TestClient(main.app)
        r = web.post("/api/ai/price-talk", json={"talk": [{"role": "user", "content": "дверь"}], "address": "Miami, FL"})
        assert r.status_code == 200 and r.json()["items"][0]["title"] == "Установка двери" and r.json()["as_of"]
        assert "Miami" in fake_ai.calls[-1]["instructions"]
        assert web.post("/api/ai/price-talk", json={"talk": []}).status_code == 422
        use_fake(monkeypatch, error=RuntimeError("quota"))
        assert web.post("/api/ai/price-talk", json={"talk": [{"role": "user", "content": "x"}]}).status_code == 503
    finally:
        main.app.dependency_overrides.clear()
