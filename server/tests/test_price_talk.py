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


def chat_answer(proceed=False, items=True):
    i = lambda title, low, high, price: ai.AiChatItem(title=title, low=low, high=high, price=price)
    return ai.AiChat(message="Получается так:\n• Установка двери — $150–250\nВсё верно? Создать инвойс?",
                     items=[i("Установка двери", 250, 150, 200), i("Покраска стен", 300, 500, 900),
                            i("Установка вентилятора", 0, 0, 120)] if items else [], proceed=proceed)


def test_the_chat_answers_with_text_questions_and_a_yes_moves_on(monkeypatch):
    """The chat (owner, 2026-12-03): a human talk; the text shows the list with ranges and asks; "yes" = proceed.
    No ready answers to tap (owner: "they often make no sense"); the rules keep every work and read dictation by sense."""
    fake = Fake(answer=chat_answer())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    r = ai.price_talk([{"role": "user", "content": "поставил дверь"}], "Miami, FL", "", "chat", "estimate")
    sent = fake.calls[0]
    assert sent["text_format"] is ai.AiChat and "estimate" in sent["instructions"] and "{doc}" not in sent["instructions"]
    assert "every work named anywhere in the talk" in sent["instructions"] and "dictated by voice" in sent["instructions"] and "STAY ON THE GOAL" in sent["instructions"]
    assert "LINE STYLE" in sent["instructions"]   # "Установка двери", not "Установил дверь" (owner, 2026-12-03)
    assert r["message"].startswith("Получается") and r["proceed"] is False
    # the owner's 5 pricing rules (2026-12-03): identify first, labor + geometry + risk, "standard + exceptions"
    # in 1-2 rounds, nothing extra, then the final estimate with the range and a recommended price
    for rule in ("IDENTIFY FIRST", "THE GEOMETRY AND THE RISK", "STANDARD + EXCEPTIONS", "INVENT NOTHING EXTRA",
                 "FINAL ESTIMATE"):
        assert rule in sent["instructions"]
    # the recommended price stays inside the range; not priced yet = 0
    assert r["items"] == [
        {"title": "Установка двери", "low": 150, "high": 250, "question": "", "quick_answers": [], "price": 200},
        {"title": "Покраска стен", "low": 300, "high": 500, "question": "", "quick_answers": [], "price": 500},
        {"title": "Установка вентилятора", "low": 0, "high": 0, "question": "", "quick_answers": [], "price": 0}]
    assert "quick_answers" not in r
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=Fake(answer=chat_answer(proceed=True))))
    assert ai.price_talk([{"role": "user", "content": "да"}], mode="chat")["proceed"] is True
    # "yes" with no list yet does not move on; nothing from him = no AI call
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=Fake(answer=chat_answer(proceed=True, items=False))))
    assert ai.price_talk([{"role": "user", "content": "да"}], mode="chat")["proceed"] is False
    assert ai.price_talk([], mode="chat") == {"message": "", "items": [], "proceed": False}


def test_the_chat_endpoint(monkeypatch):
    from tests.test_ai import use_fake
    fake_ai = use_fake(monkeypatch, answer=chat_answer(proceed=True))
    main.app.dependency_overrides[auth.current_user] = lambda: "me"
    try:
        web = TestClient(main.app)
        r = web.post("/api/ai/price-talk", json={"talk": [{"role": "user", "content": "да"}], "mode": "chat", "doc": "task"})
        assert r.status_code == 200 and r.json()["proceed"] is True and "task" in fake_ai.calls[-1]["instructions"]
        assert web.post("/api/ai/price-talk", json={"talk": [{"role": "user", "content": "x"}], "doc": "x"}).status_code == 422
    finally:
        main.app.dependency_overrides.clear()
