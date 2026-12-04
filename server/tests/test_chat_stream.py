"""The chat's answer appears while it is written (owner, 2026-12-03; ai.chat_stream, /api/ai/chat).
The real AI is never called: a fake stream gives the JSON answer in small pieces."""
import json
from types import SimpleNamespace as NS

import pytest
from fastapi.testclient import TestClient

import ai
import auth
import main


def answer(proceed=False):
    return ai.AiChat(message="Установка двери — $150–250\nЧто ещё? 🙂", proceed=proceed,
                     items=[ai.AiChatItem(title="Установка двери", low=250, high=150, price=0)])


class FakeStream:
    """responses.stream(...): the answer's JSON in pieces of 7 characters, then the parsed answer."""

    def __init__(self, reply=None, error=None, fail_after=None):
        self.reply, self.error, self.fail_after, self.calls = reply, error, fail_after, []

    def stream(self, **kw):
        self.calls.append(kw)
        if self.error:
            raise self.error
        raw = self.reply.model_dump_json()
        pieces = [raw[i:i + 7] for i in range(0, len(raw), 7)]
        fake = self

        class S:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def __iter__(self):
                yield NS(type="response.created")
                for n, p in enumerate(pieces):
                    if fake.fail_after is not None and n == fake.fail_after:
                        raise RuntimeError("connection lost")
                    yield NS(type="response.output_text.delta", delta=p)

            def get_final_response(self):
                return NS(output_parsed=fake.reply)

        return S()


def test_the_text_of_message_is_read_from_unfinished_json():
    assert ai.partial_message('{"mess') == ""
    assert ai.partial_message('{"message":"Уста') == "Уста"
    assert ai.partial_message('{"message":"a\\nb\\"c') == 'a\nb"c'
    assert ai.partial_message('{"message":"a\\') == "a"                     # the escape is not finished yet
    assert ai.partial_message('{"message":"\\u041f\\u0440') == "Пр"
    assert ai.partial_message('{"message":"\\u04') == ""
    assert ai.partial_message('{"message":"\\ud83d\\ude42 ok') == "🙂 ok"     # an emoji in two parts
    assert ai.partial_message('{"message":"\\ud83d') == ""
    assert ai.partial_message('{"message":"done","items":[{"title":"x"}]') == "done"


def test_the_pieces_add_up_to_the_answer_then_the_list(monkeypatch):
    fake = FakeStream(answer())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    parts = list(ai.chat_stream([{"role": "user", "content": "дверь"}], "Miami, FL", "", "estimate"))
    deltas = [v for k, v in parts if k == "delta"]
    assert len(deltas) > 3 and "".join(deltas) == "Установка двери — $150–250\nЧто ещё? 🙂"
    kind, done = parts[-1]
    assert kind == "done" and done["items"][0]["low"] == 150 and done["proceed"] is False
    assert "estimate" in fake.calls[0]["instructions"] and fake.calls[0]["text_format"] is ai.AiChat
    assert list(ai.chat_stream([])) == [("done", {"message": "", "items": [], "proceed": False})]


def test_no_ai_is_said_before_anything_or_midway(monkeypatch):
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=FakeStream(error=RuntimeError("quota"))))
    with pytest.raises(ai.AiUnavailable):
        list(ai.chat_stream([{"role": "user", "content": "x"}]))
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=FakeStream(answer(), fail_after=4)))
    with pytest.raises(ai.AiUnavailable):
        list(ai.chat_stream([{"role": "user", "content": "x"}]))


@pytest.fixture
def web(monkeypatch):
    monkeypatch.setattr(main, "_price_area", lambda uid, address: ("Miami, FL", "handyman"))
    main.app.dependency_overrides[auth.current_user] = lambda: "me"
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def test_the_endpoint_sends_one_line_per_piece(web, monkeypatch):
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=FakeStream(answer(proceed=True))))
    r = web.post("/api/ai/chat", json={"talk": [{"role": "user", "content": "да"}], "doc": "task"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/x-ndjson")
    lines = [json.loads(x) for x in r.text.splitlines()]
    assert all(x["type"] == "delta" for x in lines[:-1]) and "".join(x["text"] for x in lines[:-1]).startswith("Установка")
    assert lines[-1]["type"] == "done" and lines[-1]["proceed"] is True and lines[-1]["area"] == "Miami, FL"


def test_the_endpoint_no_ai(web, monkeypatch):
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=FakeStream(error=RuntimeError("quota"))))
    assert web.post("/api/ai/chat", json={"talk": [{"role": "user", "content": "x"}]}).status_code == 503
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=FakeStream(answer(), fail_after=4)))
    lines = [json.loads(x) for x in web.post("/api/ai/chat", json={"talk": [{"role": "user", "content": "x"}]}).text.splitlines()]
    assert lines[-1] == {"type": "error", "message": "The AI is not available right now (RuntimeError)."}


def test_the_two_tabs_send_their_own_rules(web, monkeypatch):
    """The chat's two tabs (owner, 2026-12-03): "help with the price" = the owner's 5 rules; "just my words" = only put
    a free talk he leads (questions, his conditions), a usual middle price where he said none. Both: he can fix everything on the next step."""
    fake = FakeStream(answer())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    web.post("/api/ai/chat", json={"talk": [{"role": "user", "content": "x"}], "help": "words", "doc": "estimate"})
    web.post("/api/ai/chat", json={"talk": [{"role": "user", "content": "x"}]})
    words, price = fake.calls[0]["instructions"], fake.calls[1]["instructions"]
    # the "AI" tab: a free talk he leads (owner: "he asks, gets answers, shapes the description himself")
    assert "HE LEADS THIS TALK" in words and "IDENTIFY FIRST" not in words and "STAY ON THE GOAL" not in words
    assert "estimate" in words
    assert "IDENTIFY FIRST" in price and "STAY ON THE GOAL" in price and "HE LEADS" not in price
    for rules in (words, price):
        assert "next step" in rules and "LINE STYLE" in rules and "{doc" not in rules
    assert web.post("/api/ai/chat", json={"talk": [{"role": "user", "content": "x"}], "help": "x"}).status_code == 422


def test_the_ai_tab_keeps_the_talk_his_prices_and_the_line_style():
    """The "AI" tab (owner, 2026-12-03): the line style and a list format, but never a limit on help (prices too);
    it remembers everything agreed; his own price is never replaced by a guess."""
    rules = ai.chat_rules("invoice", "words")
    for part in ("HE MAY ASK FOR ANY HELP", "THE LIST FORMAT", "REMEMBER THE WHOLE TALK", "HIS PRICES ARE HIS",
                 "GROUP THE LIST", "LINE STYLE"):
        assert part in rules
    # a title never ends with a comma or a period ("Покраска стен в спальне," came back once)
    out = ai.clean_chat({"message": "x", "items": [{"title": "Paint walls, ", "low": 400, "high": 400, "price": 400}]})
    assert out["items"][0]["title"] == "Paint walls" and out["items"][0]["price"] == 400
