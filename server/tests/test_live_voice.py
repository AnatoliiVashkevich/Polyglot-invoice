"""🎤 The words while he speaks (owner, 2026-12-03; live_voice.py). The real OpenAI is never called: a fake live
connection answers each audio chunk with a piece of text and the commit with the final text."""
import asyncio
import json

from fastapi import HTTPException
from fastapi.testclient import TestClient

import auth
import live_voice
import main


class FakeLive:
    """Stands in for OpenAI's live transcription: a word per audio chunk, the whole text after the commit."""

    def __init__(self, fail=False):
        self.sent, self.fail, self.words = [], fail, []
        self.events: asyncio.Queue = asyncio.Queue()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def send(self, raw):
        ev = json.loads(raw)
        self.sent.append(ev)
        if ev["type"] == "input_audio_buffer.append":
            word = ["Поставил", " дверь", " и", " TV"][len(self.words) % 4]
            self.words.append(word)
            kind = "error" if self.fail else "conversation.item.input_audio_transcription.delta"
            await self.events.put({"type": kind, "delta": word})
        elif ev["type"] == "input_audio_buffer.commit":
            await self.events.put({"type": "conversation.item.input_audio_transcription.completed", "transcript": " " + "".join(self.words) + ". "})

    def __aiter__(self):
        return self

    async def __anext__(self):
        return json.dumps(await self.events.get())


def use_fake(monkeypatch, fake):
    async def connect():
        return fake
    monkeypatch.setattr(live_voice, "connect_openai", connect)


def signed_in(monkeypatch, gate=lambda uid: uid):
    monkeypatch.setattr(auth, "current_user", lambda authorization=None: "me" if authorization == "Bearer good" else (_ for _ in ()).throw(HTTPException(401, "Please sign in.")))
    monkeypatch.setattr(main, "ai_user", gate)


def test_the_session_asks_for_his_languages_plus_english_and_no_automatic_turns():
    s = live_voice.session_update(["ru", "ru", "xx"])["session"]["audio"]["input"]
    assert s["transcription"]["languages"] == ["ru", "en"] and s["turn_detection"] is None
    assert s["format"] == {"type": "audio/pcm", "rate": 24000}
    assert live_voice.session_update([])["session"]["audio"]["input"]["transcription"]["languages"] == ["en"]


def test_words_come_while_he_speaks_and_the_final_text_after_stop(monkeypatch):
    fake = FakeLive()
    use_fake(monkeypatch, fake)
    signed_in(monkeypatch)
    with TestClient(main.app).websocket_connect("/api/ai/voice-live") as ws:
        ws.send_json({"type": "start", "token": "good", "languages": ["ru"]})
        got = []
        for _ in range(3):
            ws.send_bytes(b"\x00\x01" * 2400)
            got.append(ws.receive_json())
        assert [g["text"] for g in got] == ["Поставил", " дверь", " и"] and all(g["type"] == "delta" for g in got)
        ws.send_json({"type": "stop"})
        assert ws.receive_json() == {"type": "done", "text": "Поставил дверь и."}
    assert fake.sent[0]["type"] == "session.update" and fake.sent[-1] == {"type": "input_audio_buffer.commit"}


def test_stop_before_any_sound_gives_empty_text_and_asks_nothing(monkeypatch):
    fake = FakeLive()
    use_fake(monkeypatch, fake)
    signed_in(monkeypatch)
    with TestClient(main.app).websocket_connect("/api/ai/voice-live") as ws:
        ws.send_json({"type": "start", "token": "good"})
        ws.send_json({"type": "stop"})
        assert ws.receive_json() == {"type": "done", "text": ""}
    assert [e["type"] for e in fake.sent] == ["session.update"]


def test_not_signed_in_or_the_gate_says_no_nothing_reaches_the_ai(monkeypatch):
    fake = FakeLive()
    use_fake(monkeypatch, fake)
    signed_in(monkeypatch)
    web = TestClient(main.app)
    with web.websocket_connect("/api/ai/voice-live") as ws:
        ws.send_json({"type": "start", "token": "bad"})
        assert ws.receive_json()["status"] == 401
    signed_in(monkeypatch, gate=lambda uid: (_ for _ in ()).throw(HTTPException(402, "Your AI balance has run out")))
    with web.websocket_connect("/api/ai/voice-live") as ws:
        ws.send_json({"type": "start", "token": "good"})
        assert ws.receive_json() == {"type": "error", "message": "Your AI balance has run out", "status": 402}
    assert fake.sent == []


def test_an_ai_problem_is_told_to_the_phone(monkeypatch):
    use_fake(monkeypatch, FakeLive(fail=True))
    signed_in(monkeypatch)
    with TestClient(main.app).websocket_connect("/api/ai/voice-live") as ws:
        ws.send_json({"type": "start", "token": "good"})
        ws.send_bytes(b"\x00\x01" * 10)
        assert ws.receive_json()["type"] == "error"

    async def down():
        raise OSError("no network")
    monkeypatch.setattr(live_voice, "connect_openai", down)
    with TestClient(main.app).websocket_connect("/api/ai/voice-live") as ws:
        ws.send_json({"type": "start", "token": "good"})
        assert ws.receive_json() == {"type": "error", "message": "The AI is not available right now."}


def test_three_minutes_at_most(monkeypatch):
    fake = FakeLive()
    use_fake(monkeypatch, fake)
    monkeypatch.setattr(live_voice, "MAX_BYTES", 10)
    signed_in(monkeypatch)
    with TestClient(main.app).websocket_connect("/api/ai/voice-live") as ws:
        ws.send_json({"type": "start", "token": "good"})
        ws.send_bytes(b"\x00" * 8)
        ws.receive_json()
        ws.send_bytes(b"\x00" * 8)   # only 2 bytes of it fit; then it stops by itself and gives the text
        ws.receive_json()
        assert ws.receive_json()["type"] == "done"
    appended = [e for e in fake.sent if e["type"] == "input_audio_buffer.append"]
    assert len(appended) == 2
