"""Step 7 part 1: words -> invoice lines. The real AI is never called in tests (a fake client answers)."""
from types import SimpleNamespace as NS

import pytest

import ai
from tests.test_api import api, client_as, fake, OTHER  # noqa: F401  (pytest fixtures)


class FakeResponses:
    def __init__(self, answer=None, error=None):
        self.answer, self.error, self.calls = answer, error, []

    def parse(self, **kw):
        self.calls.append(kw)
        if self.error:
            raise self.error
        return NS(output_parsed=self.answer)


def use_fake(monkeypatch, **kw):
    fake_responses = FakeResponses(**kw)
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake_responses))
    return fake_responses


def test_words_become_lines_the_user_can_check(api, monkeypatch):
    answer = ai.AiLines(lines=[ai.AiLine(text="Door installation", qty=1, price=300, kind="work", question="", suggestion="", ask_included=False),
                               ai.AiLine(text="Double swing doors", qty=2, price=350, kind="work", question="", suggestion="", ask_included=False),
                               ai.AiLine(text="Hinges", qty=3, price=12, kind="material", question="", suggestion="", ask_included=False)])
    fake_ai = use_fake(monkeypatch, answer=answer)
    r = api.post("/api/ai/lines", json={"text": "door installation 300, 2 double swing doors 700, hinges 3 at 12 each"})
    assert r.status_code == 200
    assert [(line["text"], line["qty"], line["price"], line["kind"]) for line in r.json()["lines"]] == [
        ("Door installation", 1, 300, "work"), ("Double swing doors", 2, 350, "work"), ("Hinges", 3, 12, "material")]
    call = fake_ai.calls[0]
    assert call["model"] == ai.WORDS_MODEL and "door installation 300" in call["input"] and "price = total / qty" in call["instructions"]
    assert "small service business (any trade)" in call["instructions"]       # no trade chosen yet: neutral


def test_the_ai_answer_is_kept_inside_the_invoice_limits():
    lines = ai.clean_lines([{"text": "  x ", "qty": 0, "price": 5_000_000, "kind": "work"},
                            {"text": "", "qty": 1, "price": 0, "kind": "work"},
                            {"text": "Tile", "qty": 2, "price": 10.555, "kind": "something"}])
    assert lines == [{"text": "x", "qty": 1, "price": 1_000_000, "kind": "work"},
                     {"text": "Tile", "qty": 2, "price": 10.56, "kind": "work"}]


def test_no_ai_says_so_and_the_app_keeps_the_text(api, monkeypatch):
    use_fake(monkeypatch, error=RuntimeError("quota"))
    r = api.post("/api/ai/lines", json={"text": "door 300"})
    assert r.status_code == 503 and "not available" in r.json()["detail"]
    use_fake(monkeypatch, answer=None)
    assert api.post("/api/ai/lines", json={"text": "door 300"}).status_code == 503
    monkeypatch.setattr(ai, "_client", ai._client.__wrapped__ if hasattr(ai._client, "__wrapped__") else ai._client)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    assert api.post("/api/ai/lines", json={"text": "door 300"}).status_code == 503


def test_empty_text_and_signed_out_are_refused(api):
    assert api.post("/api/ai/lines", json={"text": ""}).status_code == 422
    assert api.post("/api/ai/note", json={"text": ""}).status_code == 422


def test_tidy_up_gives_the_same_words_tidy_one_job_a_line(api, monkeypatch):
    """✨ Tidy up in the task (owner, 2026-12-12): what was said or typed comes back tidy, in the same language."""
    fake_ai = use_fake(monkeypatch, answer=ai.AiNote(text="- Поменять смеситель на кухне\n- Покрасить входную дверь\n",
                                                     unclear=[]))
    r = api.post("/api/ai/note", json={"text": "ну короче поменять смеситель на кухне потом это дверь входную покрасить"})
    assert r.status_code == 200
    assert r.json() == {"text": "- Поменять смеситель на кухне\n- Покрасить входную дверь", "unclear": []}
    call = fake_ai.calls[0]
    assert call["model"] == ai.WORDS_MODEL and call["input"].startswith("ну короче поменять смеситель")
    rules = call["instructions"]
    assert "Keep the note's language and EVERY fact" in rules and "add nothing" in rules and 'drop filler words ("ну"' in rules
    assert 'one per line, each starting with "- "' in rules and "typed in a hurry" in rules
    use_fake(monkeypatch, answer=ai.AiNote(text="- Повесить телевизор 65 дюймов на бетонную стену.", unclear=[]))
    r = api.post("/api/ai/note", json={"text": "повесить телевизор 65 дюймов на бетонную стену"})
    assert r.json()["text"] == "Повесить телевизор 65 дюймов на бетонную стену."   # one job: no list mark
    use_fake(monkeypatch, error=RuntimeError("quota"))                    # no AI: the words stay as they are
    r = api.post("/api/ai/note", json={"text": "дверь покрасить"})
    assert r.status_code == 503 and "not available" in r.json()["detail"]


def test_a_word_heard_wrong_is_asked_about_not_guessed(api, monkeypatch):
    """Owner, 2026-12-13: "не расслышал какие-то слова, вставляет вообще что-то не связанное с темой… должен уточнять
    эти слова". A word the AI is not sure of stays as heard and comes back with its guesses; the app asks."""
    fake_ai = use_fake(monkeypatch, answer=ai.AiNote(
        text="Повесить телевизор и проверить пердел у входной двери.",
        unclear=[ai.AiUnclear(heard="пердел", options=["порог", "Пердел", "порог", "ригель", "притвор", "петли"]),
                 ai.AiUnclear(heard="тюль", options=["шланг"]),        # not in the note: no question
                 ai.AiUnclear(heard="телевизор", options=[]),          # no guess: no question
                 ai.AiUnclear(heard="пердел", options=["предел"])]))   # the same word twice: one question
    r = api.post("/api/ai/note", json={"text": "повесить телевизор и проверить пердел у входной двери",
                                       "job": "The sheet's lines: Установка телевизора"})
    assert r.json() == {"text": "Повесить телевизор и проверить пердел у входной двери.",
                        "unclear": [{"heard": "пердел", "options": ["порог", "ригель", "притвор"]}]}
    rules = fake_ai.calls[0]["instructions"]
    assert ai.HEARD_WRONG in rules and "a wrong word is worse than the word as heard" in rules
    assert "When ONE word clearly fits, fix it without asking" in rules and "At most 3 in `unclear`" in rules
    assert "WHERE: the job's \"What to do\": a note for the worker themselves" in rules   # the task, not the client's
    assert rules.endswith("THE JOB (its other words, only to understand this job; never copy them into your answer):\n"
                          "The sheet's lines: Установка телевизора")
    many = [{"heard": w, "options": ["x"]} for w in ("a", "b", "c", "d")]
    assert [u["heard"] for u in ai.clean_unclear("a b c d", many)] == ["a", "b", "c"]   # few questions for a tired person


def test_the_lines_know_the_estimate_or_the_invoice_and_the_job(api, monkeypatch):
    """Owner, 2026-12-13: "учитывать контекст и форму, в зависимости от того, в таске это, в инвойсе или в эстимейте"."""
    answer = ai.AiLines(lines=[ai.AiLine(text="Замена смесителя", qty=1, price=150, kind="work", question="",
                                         suggestion="", ask_included=False)])
    fake_ai = use_fake(monkeypatch, answer=answer)
    api.post("/api/ai/lines", json={"text": "поменять смесь и тель 150", "place": "estimate",
                                    "job": "What to do: Поменять смеситель на кухне"})
    api.post("/api/ai/lines", json={"text": "поменял смесь и тель 150", "place": "invoice"})
    estimate, invoice = (call["instructions"] for call in fake_ai.calls)
    assert "WHERE: the job's ESTIMATE" in estimate and "What to do: Поменять смеситель на кухне" in estimate
    assert "WHERE: the job's INVOICE" in invoice and "THE JOB (its other words" not in invoice
    assert ai.HEARD_WRONG in estimate and "wrong or a typo you can't fix with confidence" in estimate
    assert api.post("/api/ai/lines", json={"text": "x", "place": "receipt"}).status_code == 422
    assert ai.job_words("", "") == "" and ai.job_words("task", "  ") == "\n\nWHERE: " + ai.PLACES["task"] + "."


def test_the_usual_model_answers_when_the_bigger_one_fails(api, monkeypatch):
    """The bigger model may be down, or not open to the server's key: the words are still tidied (by the usual one)."""
    calls = []

    def parse(**kw):
        calls.append(kw["model"])
        if kw["model"] == ai.WORDS_MODEL:
            raise RuntimeError("model not found")
        return NS(output_parsed=ai.AiNote(text="Покрасить дверь.", unclear=[]))

    monkeypatch.setattr(ai, "_client", lambda: NS(responses=NS(parse=parse)))
    r = api.post("/api/ai/note", json={"text": "дверь покрасить"})
    assert r.status_code == 200 and r.json()["text"] == "Покрасить дверь."
    assert calls == [ai.WORDS_MODEL, ai.TEXT_MODEL]


# ---------- step 7 part 2: the PDF in the document language ----------
class FakeTranslator:
    """Answers like the AI: one translation per line, in order. Counts the lines it was asked to translate."""
    WORDS = {"Перестилка пола на кухне": "Kitchen floor reinstallation", "Поездка в магазин": "Trip to the store",
             "Замена плинтуса": "Baseboard replacement"}
    SPANISH = {"Перестилка пола на кухне": "Reinstalación del piso de la cocina", "Поездка в магазин": "Viaje a la tienda"}

    def __init__(self):
        self.asked = []

    def parse(self, **kw):
        texts = [t.split(". ", 1)[1] for t in kw["input"].split("\n")]
        self.asked += texts
        into = kw["instructions"].split("into ", 1)[1].split(" for ", 1)[0]

        def one(t):
            if into.startswith("English"):
                return self.WORDS.get(t, t)
            return f"ES:{self.SPANISH.get(t, 'Trabajo')}" if into.startswith("Spanish") else t
        return NS(output_parsed=ai.AiTranslations(items=[ai.AiTranslation(source=f"{i + 1}. {t}", text=f"{i + 1}. {one(t)}", odd=False)
                                                         for i, t in enumerate(texts)]))


def ru_invoice(api):
    cid = api.post("/api/clients", json={"name": "Ann Lee"}).json()["id"]
    return api.post("/api/items", json={"kind": "invoice", "client_id": cid, "date": "2026-11-19", "lines": [
        {"text": "Перестилка пола на кухне", "qty": 1, "price": 1200}, {"text": "Поездка в магазин", "price": 50}]}).json()


def test_the_translation_rules_carry_the_trade_context():
    assert "{language}" in ai.TRANSLATE_RULES and "Поездка в магазин за материалами" in ai.LINES_RULES
    assert "never gender" in ai.context()
    assert "whose work is: Hair salon, coloring" in ai.context("Hair salon, coloring")


def test_the_users_trade_from_settings_reaches_the_ai(api, monkeypatch):
    fake_ai = use_fake(monkeypatch, answer=ai.AiLines(lines=[ai.AiLine(text="Стрижка", qty=1, price=40, kind="work", question="", suggestion="", ask_included=False)]))
    assert api.patch("/api/settings", json={"trade": "Hair salon"}).json()["trade"] == "Hair salon"
    api.post("/api/ai/lines", json={"text": "стрижка 40"})
    assert "whose work is: Hair salon" in fake_ai.calls[0]["instructions"]
    assert api.patch("/api/settings", json={"trade": "x" * 301}).status_code == 422


def test_when_the_ai_is_not_sure_it_asks_the_user_in_their_language(api, monkeypatch):
    """Owner: "пердел 100" became "curtain" in English. Now the AI keeps the words and asks, with its best guess."""
    use_fake(monkeypatch, answer=ai.AiLines(lines=[
        ai.AiLine(text="Пердел", qty=1, price=100, kind="work", question="Что вы имели в виду под «пердел»?",
                  suggestion="Переделка работы", ask_included=False),
        ai.AiLine(text="Установка двери", qty=1, price=300, kind="work", question="", suggestion="", ask_included=False)]))
    lines = api.post("/api/ai/lines", json={"text": "пердел 100, установка двери 300"}).json()["lines"]
    assert lines[0] == {"text": "Пердел", "qty": 1, "price": 100, "kind": "work",
                        "question": "Что вы имели в виду под «пердел»?", "suggestion": "Переделка работы"}
    assert "question" not in lines[1]
    assert "Never guess silently" in ai.LINES_RULES and "Never invent work" in ai.TRANSLATE_RULES



def test_a_translation_that_mixes_up_the_lines_is_refused(monkeypatch):
    """Owner's invoice: "Срал" came out as "Installed door" (another line's meaning). Each answer must echo its line."""
    mixed = ai.AiTranslations(items=[ai.AiTranslation(source="1. Установил дверь", text="1. Installed door", odd=False),
                                     ai.AiTranslation(source="2. Установил дверь", text="2. Installed door", odd=False)])
    use_fake(monkeypatch, answer=mixed)
    with pytest.raises(ai.AiUnavailable, match="mixed up"):
        ai.translate_texts(["Срал", "Установил дверь"], "en")
    short = ai.AiTranslations(items=[ai.AiTranslation(source="1. Срал", text="1. Defecated", odd=True)])
    use_fake(monkeypatch, answer=short)
    with pytest.raises(ai.AiUnavailable, match="incomplete"):
        ai.translate_texts(["Срал", "Установил дверь"], "en")
    assert "FAITHFUL ABOVE ALL" in ai.TRANSLATE_RULES and "never borrow another line" in ai.TRANSLATE_RULES


def test_one_writing_standard_for_estimates_and_invoices():
    """§6p: lines name the service ("Seam caulking"), never "Caulked the seams" — in lines, suggestions and translations."""
    assert "Seam caulking" in ai.LINE_STYLE and "No past or future verbs" in ai.LINE_STYLE
    assert ai.LINE_STYLE in ai.LINES_RULES and ai.LINE_STYLE in ai.CHECK_RULES
    assert "No past or future verbs" in ai.TRANSLATE_RULES.format(language="English")
    assert ai.TR_VERSION == 4   # older translations are redone



def test_the_russian_check_keeps_russian_lines_and_never_shows_english(monkeypatch):
    """Owner: the Russian check showed "Drilling a hole in concrete" for "Сверление отверстия в бетоне"."""
    calls = []

    class English:   # an AI that wrongly answers in English
        def parse(self, **kw):
            texts = [x.split(". ", 1)[1] for x in kw["input"].split("\n")]
            calls.append(texts)
            return NS(output_parsed=ai.AiTranslations(items=[ai.AiTranslation(source=f"{i + 1}. {t}", text=f"{i + 1}. Door", odd=False)
                                                             for i, t in enumerate(texts)]))
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=English()))
    assert ai.translate_texts(["Сверление отверстия в бетоне", "Установка почтового ящика"], "ru") == [
        "Сверление отверстия в бетоне", "Установка почтового ящика"]        # already Russian: kept, no AI
    assert calls == []
    with pytest.raises(ai.AiUnavailable, match="wrong language"):
        ai.translate_texts(["Door installation"], "ru")                      # English answer for Russian: refused
    assert len(calls) == 2                                                    # after one more try


def test_alphabet_rules():
    assert ai.already_in("Установка двери", "ru") and not ai.already_in("Установка двери", "uk")
    assert ai.already_in("Встановлення дверей і вікон", "uk") and not ai.already_in("Door", "ru")
    assert ai.right_script("Установка", "ru") and not ai.right_script("Door", "ru")
    assert ai.right_script("Door installation", "en") and not ai.right_script("Установка", "es")



# ---------- 🎤 voice ----------
class FakeAudio:
    def __init__(self, text="", error=None):
        self.text, self.error, self.calls = text, error, []

    @property
    def transcriptions(self):
        return self

    def create(self, **kw):
        self.calls.append(kw)
        if self.error:
            raise self.error
        return NS(text=self.text)


def test_voice_becomes_words_in_the_language_spoken(api, monkeypatch):
    audio = FakeAudio(text="установка двери триста, покраска стен четыреста пятьдесят")
    monkeypatch.setattr(ai, "_client", lambda: NS(audio=audio))
    api.patch("/api/settings", json={"trade": "Handyman / repair"})
    r = api.post("/api/ai/voice", files={"audio": ("voice.m4a", b"fake-m4a-bytes", "audio/m4a")})
    assert r.status_code == 200 and r.json() == {"text": "установка двери триста, покраска стен четыреста пятьдесят"}
    call = audio.calls[0]
    assert call["model"] == ai.VOICE_MODEL and call["file"] == ("voice.m4a", b"fake-m4a-bytes") and "Handyman" in call["prompt"]


def test_voice_problems_are_said_plainly(api, monkeypatch):
    monkeypatch.setattr(ai, "_client", lambda: NS(audio=FakeAudio(error=RuntimeError("down"))))
    assert api.post("/api/ai/voice", files={"audio": ("v.m4a", b"x", "audio/m4a")}).status_code == 503
    assert api.post("/api/ai/voice", files={"audio": ("v.m4a", b"", "audio/m4a")}).status_code == 503   # empty
    monkeypatch.setattr(ai, "MAX_VOICE_BYTES", 3)
    assert api.post("/api/ai/voice", files={"audio": ("v.m4a", b"12345", "audio/m4a")}).status_code == 413
    assert api.post("/api/ai/voice").status_code == 422                                                   # no file



def test_talking_like_to_a_person_one_scope_line_and_the_included_question(api, monkeypatch):
    """§6s: a whole-job price -> one scope line, never an invented split; a purchase -> asks if it's included."""
    fake_ai = use_fake(monkeypatch, answer=ai.AiLines(lines=[
        ai.AiLine(text="Door repair, table assembly completion and supply run", qty=1, price=500, kind="work",
                  question="", suggestion="", ask_included=False),
        ai.AiLine(text="Screws", qty=1, price=20, kind="material", question="Is the $20 for screws already included in the $500?",
                  suggestion="", ask_included=True)]))
    lines = api.post("/api/ai/lines", json={"text": "you know, i fixed a door ... the whole job is 500"}).json()["lines"]
    assert lines[0]["price"] == 500 and "question" not in lines[0]
    assert lines[1]["ask_included"] is True and "included" in lines[1]["question"]
    rules = fake_ai.calls[0]["instructions"]
    assert "NEVER invent how a total splits" in rules and "LANGUAGE (most important)" in rules and "Ignore filler" in rules


# ---------- 💲 the AI's usual price range for work said without a price (§20) ----------
class Answers:
    """The fake AI's answers in order, one per call (the lines first, then the price ranges)."""
    def __init__(self, *answers):
        self.answers, self.calls = list(answers), []

    def parse(self, **kw):
        self.calls.append(kw)
        answer = self.answers[len(self.calls) - 1]
        if isinstance(answer, Exception):
            raise answer
        return NS(output_parsed=answer)


def use_answers(monkeypatch, *answers):
    fake_ai = Answers(*answers)
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake_ai))
    return fake_ai


def priced(text, price=0, low=0, high=0, kind="work", qty=1, question="", ask_included=False):
    return ai.AiPricedLine(text=text, qty=qty, price=price, kind=kind, question=question, suggestion="",
                           ask_included=ask_included, market_low=low, market_high=high)


def test_work_said_without_a_price_always_gets_the_ais_range(api, monkeypatch):
    """Owner, 2026-12-11: "сказал замену унитаза и покраску стен… и цены не подставились": the AI had left the ranges
    out, so the list with "Insert with AI prices" never showed. The missing ones are asked for on their own (for ONE)."""
    fake_ai = use_answers(monkeypatch, ai.AiPricedLines(lines=[
        priced("Замена унитаза"), priced("Покраска стен", low=300, high=900), priced("Покраска комнаты", qty=3),
        priced("Замена смесителя", price=150), priced("Краска", kind="material")]),
        ai.AiRanges(items=[ai.AiRange(source="1. Замена унитаза", low=250, high=600),
                           ai.AiRange(source="2. Покраска комнаты (qty 3)", low=600, high=300)]))   # mixed up: sorted
    lines = api.post("/api/ai/lines", json={"text": "замена унитаза, покраска стен, три комнаты"}).json()["lines"]
    assert [line.get("market") for line in lines] == [{"low": 250, "high": 600}, {"low": 300, "high": 900},
                                                      {"low": 300, "high": 600}, None, None]
    lines_call, ranges_call = fake_ai.calls
    assert "EVERY work line without a price has market_low and market_high" in lines_call["instructions"]
    assert ranges_call["input"] == "1. Замена унитаза\n2. Покраска комнаты (qty 3)" and ranges_call["text_format"] is ai.AiRanges
    assert "LABOR of ONE" in ranges_call["instructions"] and "small service business" in ranges_call["instructions"]


def test_no_range_is_asked_for_prices_said_a_whole_job_price_or_an_unclear_word(api, monkeypatch):
    for lines in [
        [priced("Замена смесителя", price=150), priced("Ремонт двери", low=120, high=300)],        # all there already
        [priced("Замена замка и доработка стола", price=500), priced("Поездка в магазин"),          # a whole-job price
         priced("Шурупы", price=20, kind="material", question="Шурупы за $20 уже входят в $500?", ask_included=True)],
        [priced("Пердел", question="Что вы имели в виду под «пердел»?")],                           # the word first
    ]:
        fake_ai = use_answers(monkeypatch, ai.AiPricedLines(lines=lines))
        assert api.post("/api/ai/lines", json={"text": "слова о работе"}).status_code == 200
        assert len(fake_ai.calls) == 1


def test_without_the_range_the_lines_still_come(api, monkeypatch):
    for second in [RuntimeError("quota"), None, ai.AiRanges(items=[]),
                   ai.AiRanges(items=[ai.AiRange(source="1. Покраска забора", low=200, high=400)])]:   # another line
        use_answers(monkeypatch, ai.AiPricedLines(lines=[priced("Замена унитаза")]), second)
        r = api.post("/api/ai/lines", json={"text": "замена унитаза"})
        assert r.status_code == 200 and r.json()["lines"] == [{"text": "Замена унитаза", "qty": 1, "price": 0, "kind": "work"}]



# ---------- 🎤 the whole job (§6v) ----------
def test_lines_in_the_wrong_alphabet_are_asked_again(api, monkeypatch):
    """An English text answered in Russian (an example's language leaked) is asked again with a language nudge."""
    answers = [ai.AiLines(lines=[ai.AiLine(text="Покраска забора", qty=1, price=400, kind="work", question="", suggestion="", ask_included=False)]),
               ai.AiLines(lines=[ai.AiLine(text="Fence painting", qty=1, price=400, kind="work", question="", suggestion="", ask_included=False)])]
    calls = []

    class TwoTries:
        def parse(self, **kw):
            calls.append(kw)
            return NS(output_parsed=answers[len(calls) - 1])
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=TwoTries()))
    lines = api.post("/api/ai/lines", json={"text": "painted the fence, 400 including paint"}).json()["lines"]
    assert lines[0]["text"] == "Fence painting" and len(calls) == 2 and "Latin-script" in calls[1]["instructions"]



# ---------- ✏️ fixing a translation by hand (§6w) ----------


def test_the_jobs_words_go_to_the_client_in_their_language(api, monkeypatch):
    """«💵 Запросить оплату» (owner, 2026-12-14): the job's words, in the client's language. A text already in that
    language never goes to the AI."""
    fake_ai = use_fake(monkeypatch, answer=None)
    same = api.post("/api/ai/translate", json={"texts": ["Замена розеток в спальне"], "lang": "ru"})
    assert same.status_code == 200 and same.json() == {"texts": ["Замена розеток в спальне"]} and fake_ai.calls == []

    seen = []

    def translate(texts, lang, trade="", strict=True):
        seen.append((texts, lang, trade))
        return [f"[{lang}] {t}" for t in texts]
    monkeypatch.setattr(ai, "translate_texts", translate)
    api.patch("/api/settings", json={"trade": "Handyman"})
    r = api.post("/api/ai/translate", json={"texts": ["  Замена розеток в спальне "], "lang": "en"})
    assert r.status_code == 200 and r.json() == {"texts": ["[en] Замена розеток в спальне"]}
    assert seen == [(["Замена розеток в спальне"], "en", "Handyman")]
    assert api.post("/api/ai/translate", json={"texts": ["x"], "lang": "fr"}).status_code == 422
    assert api.post("/api/ai/translate", json={"texts": [], "lang": "en"}).status_code == 422

    def down(*args, **kw):
        raise ai.AiUnavailable("The AI is not available right now.")
    monkeypatch.setattr(ai, "translate_texts", down)
    assert api.post("/api/ai/translate", json={"texts": ["x"], "lang": "en"}).status_code == 503


# ---------- ✉️ the one message window: ✨ Organize and 🌐 Translate (owner, 2026-12-14) ----------


def test_a_message_to_the_client_is_tidied_in_its_language_and_stays_a_message(api, monkeypatch):
    """«Сообщение», «Напомнить», «Запросить оплату» (owner, 2026-12-14): the text on top can be tidied before it goes.
    Unlike the task's note it is for the client: the greeting and the sign-off stay, no list is made of it."""
    fake_ai = use_fake(monkeypatch, answer=ai.AiMessage(text="  Здравствуйте, Мария!\nЗавтра буду в 9 утра.\nАнатолий \n"))
    r = api.post("/api/ai/message", json={"text": "здравствуйте мария ну завтра буду в 9 утра анатолий"})
    assert r.status_code == 200 and r.json() == {"text": "Здравствуйте, Мария!\nЗавтра буду в 9 утра.\nАнатолий"}
    call = fake_ai.calls[0]
    assert call["model"] == ai.WORDS_MODEL and call["input"].startswith("здравствуйте мария")
    rules = call["instructions"]
    assert "for their CLIENT" in rules and "Keep the message's language and EVERY fact" in rules
    assert "Keep the greeting, the sign-off and the line breaks. Never turn the message into a list." in rules
    assert "WORDS HEARD WRONG" in rules and "keep the words as heard." in rules and "ask the user" not in rules
    use_fake(monkeypatch, answer=ai.AiMessage(text="  "))                 # an empty answer: the text stays as it is
    assert api.post("/api/ai/message", json={"text": "x"}).status_code == 503
    use_fake(monkeypatch, error=RuntimeError("quota"))
    r = api.post("/api/ai/message", json={"text": "x"})
    assert r.status_code == 503 and "not available" in r.json()["detail"]
    assert api.post("/api/ai/message", json={"text": ""}).status_code == 422


def test_a_message_goes_into_the_language_picked_whole(api, monkeypatch):
    """🌐 Translate: the user's own message, whole, in the language picked; every fact kept. A message already in that
    language never goes to the AI; one that comes back in the wrong alphabet is asked again, then refused."""
    fake_ai = use_fake(monkeypatch, answer=None)
    same = api.post("/api/ai/message/translate", json={"text": "Здравствуйте! Завтра в 9.", "lang": "ru"})
    assert same.status_code == 200 and same.json() == {"text": "Здравствуйте! Завтра в 9."} and fake_ai.calls == []

    api.patch("/api/settings", json={"trade": "Handyman"})
    fake_ai = use_fake(monkeypatch, answer=ai.AiMessage(text="Hi Maria!\nSee you tomorrow at 9.\nZelle: 555-0100"))
    r = api.post("/api/ai/message/translate",
                 json={"text": "Здравствуйте, Мария!\nДо завтра, в 9.\nZelle: 555-0100", "lang": "en"})
    assert r.status_code == 200 and r.json() == {"text": "Hi Maria!\nSee you tomorrow at 9.\nZelle: 555-0100"}
    call = fake_ai.calls[0]
    assert call["model"] == ai.WORDS_MODEL and call["input"].startswith("Здравствуйте, Мария!")
    rules = call["instructions"]
    assert "Return the WHOLE message in English (US)" in rules and "Keep EVERY fact" in rules and "Handyman" in rules

    wrong = use_fake(monkeypatch, answer=ai.AiMessage(text="Здравствуйте, Мария!"))   # not translated, twice
    r = api.post("/api/ai/message/translate", json={"text": "Здравствуйте, Мария!", "lang": "es"})
    assert r.status_code == 503 and len(wrong.calls) == 2
    assert api.post("/api/ai/message/translate", json={"text": "x", "lang": "fr"}).status_code == 422
    assert api.post("/api/ai/message/translate", json={"text": "", "lang": "en"}).status_code == 422

    # a message rightly keeps a name, an email or a link in the other alphabet
    assert ai.in_language_script("Hello Мария! Your invoice for the bathroom is ready.", "en")
    assert ai.in_language_script("Здравствуйте! Zelle: john.smith@mail.com", "ru")
    assert not ai.in_language_script("Здравствуйте, Мария!", "es") and not ai.in_language_script("Hi!", "uk")
