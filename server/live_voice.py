"""live_voice.py - 🎤 the words appear WHILE he speaks (owner, 2026-12-03: "like the mic in the Claude app").

The phone streams the microphone (PCM16, 24 kHz, mono) to our server over a WebSocket; the server passes it on to
OpenAI's live transcription (model gpt-live-transcribe, Realtime API, intent=transcription) and sends back each new
piece of text at once, then the final text when he taps ■. The language is found by the model itself, also when he
mixes languages ("повесил TV на wall mount"); his languages are given as hints. Tested on the real API: words
arrive about 0.5 s after they are said, the final text 0.6 s after ■.

The phone talks to OUR server, never to OpenAI directly: the API key stays on the server, and the AI gate
(main.ai_user) is checked before anything is sent.

Messages, phone -> server: first {"type": "start", "token", "languages"}; then binary audio chunks; then
{"type": "stop"}. Server -> phone: {"type": "delta", "text"}, {"type": "done", "text"}, {"type": "error", "message"}.
"""
import asyncio
import base64
import json
import logging
import os

log = logging.getLogger("polyglot")

LIVE_URL = "wss://api.openai.com/v1/realtime?intent=transcription"
LIVE_MODEL = os.getenv("AI_LIVE_VOICE_MODEL", "gpt-live-transcribe")
RATE = 24000
MAX_SECONDS = 180   # the same 3 minutes as the recording (§6s)
MAX_BYTES = RATE * 2 * MAX_SECONDS
LANGS = {"en", "ru", "uk", "es", "pt"}


def session_update(languages: list[str]) -> dict:
    """The live session: PCM16 24 kHz in, no automatic turns (he taps ■ = the end), his languages as hints."""
    langs = [l for l in dict.fromkeys(languages) if l in LANGS][:5] or ["en"]
    if "en" not in langs:
        langs.append("en")   # English words in Russian / Spanish speech are common (drywall, trim, wall mount)
    return {"type": "session.update", "session": {"type": "transcription", "audio": {"input": {
        "format": {"type": "audio/pcm", "rate": RATE},
        "transcription": {"model": LIVE_MODEL, "languages": langs},
        "turn_detection": None}}}}


async def connect_openai():
    import websockets
    return await websockets.connect(LIVE_URL, additional_headers={"Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}"},
                                    max_size=None, open_timeout=10)


async def relay(phone, languages: list[str], connect=None) -> None:
    """Pass his audio to OpenAI and the text back, until ■ (then the final text) or a problem (then an error).
    `phone` is the FastAPI WebSocket (already accepted and signed in)."""
    try:
        up = await (connect or connect_openai)()
    except Exception as e:
        log.warning("live voice: could not reach the AI: %s", e)
        await phone.send_json({"type": "error", "message": "The AI is not available right now."})
        return
    async with up:
        await up.send(json.dumps(session_update(languages)))
        sent = 0
        stopped = asyncio.Event()

        async def from_phone() -> str:
            """-> "stop" (■ or the 3 minutes are over) or "gone" (the phone closed the connection)."""
            nonlocal sent
            while True:
                msg = await phone.receive()
                if msg.get("type") == "websocket.disconnect":
                    return "gone"
                if msg.get("bytes"):
                    chunk = msg["bytes"][: max(0, MAX_BYTES - sent)]   # past 3 minutes: what he said so far is used
                    if chunk:
                        sent += len(chunk)
                        await up.send(json.dumps({"type": "input_audio_buffer.append", "audio": base64.b64encode(chunk).decode()}))
                    if sent >= MAX_BYTES:
                        return "stop"
                elif msg.get("text") and json.loads(msg["text"]).get("type") == "stop":
                    return "stop"

        async def from_openai():
            text = ""
            async for raw in up:
                ev = json.loads(raw)
                kind = ev.get("type", "")
                if kind == "conversation.item.input_audio_transcription.delta":
                    text += ev.get("delta") or ""
                    await phone.send_json({"type": "delta", "text": ev.get("delta") or ""})
                elif kind == "conversation.item.input_audio_transcription.completed":
                    if stopped.is_set():
                        await phone.send_json({"type": "done", "text": (ev.get("transcript") or text).strip()})
                        return
                elif kind == "error" or kind.endswith(".failed"):
                    log.warning("live voice: %s", ev)
                    await phone.send_json({"type": "error", "message": "Could not hear it. Please try again."})
                    return

        listen = asyncio.create_task(from_openai())
        talk = asyncio.create_task(from_phone())
        try:
            done, _ = await asyncio.wait({listen, talk}, return_when=asyncio.FIRST_COMPLETED)
            if talk in done and not listen.done() and talk.result() == "stop":
                stopped.set()
                if not sent:   # ■ before any sound: nothing to wait for
                    await phone.send_json({"type": "done", "text": ""})
                else:
                    await up.send(json.dumps({"type": "input_audio_buffer.commit"}))
                    await asyncio.wait_for(listen, 20)   # the final text comes ~1 s after ■
        except asyncio.TimeoutError:
            await phone.send_json({"type": "error", "message": "Could not hear it. Please try again."})
        finally:
            for task in (listen, talk):
                task.cancel()
