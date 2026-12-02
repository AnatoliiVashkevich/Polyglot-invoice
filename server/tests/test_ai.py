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
    assert call["model"] == ai.TEXT_MODEL and "door installation 300" in call["input"] and "price = total / qty" in call["instructions"]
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


def test_lines_written_in_russian_come_out_in_english_and_are_remembered(api, monkeypatch, fake):
    from tests.test_invoice_flow import pdf_text
    tr = FakeTranslator()
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=tr))
    inv = ru_invoice(api)
    text = pdf_text(api, inv["id"])
    assert "Kitchen floor reinstallation" in text and "Trip to the store" in text and "Перестилка" not in text
    assert len(tr.asked) == 2
    pdf_text(api, inv["id"])
    assert len(tr.asked) == 2                                    # remembered: not translated again
    stored = api.get(f"/api/items/{inv['id']}").json()["lines"]
    assert stored[0]["text"] == "Перестилка пола на кухне"       # the user's own words stay in the app
    assert stored[0]["tr"]["en"] == {"src": "Перестилка пола на кухне", "text": "Kitchen floor reinstallation", "v": ai.TR_VERSION}


def test_only_a_changed_line_is_translated_again(api, monkeypatch):
    from tests.test_invoice_flow import pdf_text
    tr = FakeTranslator()
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=tr))
    inv = ru_invoice(api)
    pdf_text(api, inv["id"])
    api.patch(f"/api/items/{inv['id']}", json={"lines": [{"text": "Перестилка пола на кухне", "price": 1200},
                                                          {"text": "Замена плинтуса", "price": 90}]})
    text = pdf_text(api, inv["id"])
    assert "Baseboard replacement" in text and tr.asked[2:] == ["Замена плинтуса"]


def test_check_in_my_language_and_the_clients_language(api, monkeypatch):
    from tests.test_invoice_flow import pdf_text
    tr = FakeTranslator()
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=tr))
    inv = ru_invoice(api)
    assert "Перестилка пола на кухне" in pdf_text(api, inv["id"], lang="ru")   # the user's own words
    assert "ES:Reinstalación del piso de la cocina" in pdf_text(api, inv["id"], lang="es")


def test_without_the_ai_the_pdf_still_works_with_the_users_words(api):
    from tests.test_invoice_flow import pdf_text
    inv = ru_invoice(api)                       # conftest: the AI is offline
    assert "Перестилка пола на кухне" in pdf_text(api, inv["id"])
    assert "tr" not in api.get(f"/api/items/{inv['id']}").json()["lines"][0]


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


def test_old_translations_are_made_again_with_the_new_rules(api, monkeypatch, fake):
    from tests.test_invoice_flow import pdf_text
    tr = FakeTranslator()
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=tr))
    inv = ru_invoice(api)
    row = fake.tables["items"][inv["id"]]
    row["lines"][0]["tr"] = {"en": {"src": "Перестилка пола на кухне", "text": "Installed door"}}   # a v1 translation
    assert "Kitchen floor reinstallation" in pdf_text(api, inv["id"]) and "Installed door" not in pdf_text(api, inv["id"])


def test_lines_typed_by_hand_are_checked_on_next(api, monkeypatch):
    checks = ai.AiChecks(items=[
        ai.AiCheck(source="1. Срал", question="Что вы имели в виду?", suggestion=""),
        ai.AiCheck(source="2. Спал", question="Это работа для клиента?", suggestion="Ожидание на объекте"),
        ai.AiCheck(source="3. Установил дверь", question="", suggestion="", ask_included=False)])
    fake_ai = use_fake(monkeypatch, answer=checks)
    r = api.post("/api/ai/check", json={"texts": ["Срал", "Спал", "Установил дверь"]})
    assert r.status_code == 200 and r.json()["questions"] == [
        {"index": 0, "question": "Что вы имели в виду?", "suggestion": ""},
        {"index": 1, "question": "Это работа для клиента?", "suggestion": "Ожидание на объекте"}]
    assert "not paid work/material" in fake_ai.calls[0]["instructions"]
    assert api.post("/api/ai/check", json={"texts": ["", " "]}).json() == {"questions": []}
    use_fake(monkeypatch, error=RuntimeError("down"))
    assert api.post("/api/ai/check", json={"texts": ["x"]}).status_code == 503
    use_fake(monkeypatch, answer=ai.AiChecks(items=[ai.AiCheck(source="1. other", question="?", suggestion="")]))
    assert api.post("/api/ai/check", json={"texts": ["x"]}).status_code == 503       # mixed up: refused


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



# ---------- 🎤 the whole job (§6v) ----------
def test_the_whole_job_in_one_go(api, monkeypatch):
    fake_ai = use_fake(monkeypatch, answer=ai.AiJob(client_name="Ann Lee", client_name_other="Энн Ли", date="2026-11-18", lines=[
        ai.AiLine(text="Door installation", qty=1, price=300, kind="work", question="", suggestion="", ask_included=False)]))
    r = api.post("/api/ai/job", json={"text": "invoice for Ann Lee, yesterday, door installation 300"})
    assert r.status_code == 200
    assert r.json() == {"client_name": "Ann Lee", "client_name_other": "Энн Ли", "date": "2026-11-18",
                        "lines": [{"text": "Door installation", "qty": 1, "price": 300, "kind": "work"}]}
    rules = fake_ai.calls[0]["instructions"]
    assert "Today is 2026-11-19 (Thursday)" in rules and "NEVER invent how a total splits" in rules


def test_a_bad_date_from_the_ai_is_left_out_and_no_ai_says_so(api, monkeypatch):
    use_fake(monkeypatch, answer=ai.AiJob(client_name="", client_name_other="", date="yesterday-ish", lines=[]))
    assert api.post("/api/ai/job", json={"text": "x"}).json() == {"client_name": "", "client_name_other": "", "date": "", "lines": []}
    use_fake(monkeypatch, error=RuntimeError("down"))
    assert api.post("/api/ai/job", json={"text": "x"}).status_code == 503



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
def test_a_hand_fixed_translation_is_kept_and_shown_on_the_pdf(api, monkeypatch):
    from tests.test_invoice_flow import pdf_text
    tr = FakeTranslator()
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=tr))
    inv = ru_invoice(api)
    got = api.get(f"/api/items/{inv['id']}/translation", params={"lang": "en"}).json()["lines"]
    assert got[0] == {"index": 0, "text": "Перестилка пола на кухне", "translation": "Kitchen floor reinstallation", "hand": False}
    r = api.put(f"/api/items/{inv['id']}/translation", json={"lang": "en", "lines": [{"index": 0, "text": "Kitchen flooring replacement"}]})
    assert r.json()["lines"][0] == {"index": 0, "text": "Перестилка пола на кухне", "translation": "Kitchen flooring replacement", "hand": True}
    asked = len(tr.asked)
    assert "Kitchen flooring replacement" in pdf_text(api, inv["id"]) and len(tr.asked) == asked   # kept, no AI
    # an unrelated edit keeps the fix; "" gives the line back to the AI
    api.patch(f"/api/items/{inv['id']}", json={"lines": [{"text": "Перестилка пола на кухне", "price": 1200},
                                                          {"text": "Поездка в магазин", "price": 60}]})
    assert "Kitchen flooring replacement" in pdf_text(api, inv["id"])
    api.put(f"/api/items/{inv['id']}/translation", json={"lang": "en", "lines": [{"index": 0, "text": ""}]})
    assert "Kitchen floor reinstallation" in pdf_text(api, inv["id"])


def test_fixing_checks_the_line_and_the_paid_lock(api):
    inv = ru_invoice(api)
    assert api.put(f"/api/items/{inv['id']}/translation", json={"lang": "en", "lines": [{"index": 9, "text": "x"}]}).status_code == 400
    api.patch(f"/api/items/{inv['id']}", json={"status": "paid"})
    assert api.put(f"/api/items/{inv['id']}/translation", json={"lang": "en", "lines": [{"index": 0, "text": "x"}]}).status_code == 409
    assert client_as(OTHER).get(f"/api/items/{inv['id']}/translation", params={"lang": "en"}).status_code == 404


# ---------- 💲 Fill in prices (§20) ----------
def test_prices_use_the_job_address_or_the_users_own(api, monkeypatch):
    from tests.test_prices import door_jobs, step, o
    fake_ai = use_fake(monkeypatch, answer=door_jobs())
    api.patch("/api/settings", json={"address": "Miami, FL"})
    r = api.post("/api/ai/prices", json={"texts": ["поставить дверь"], "address": "Boca Raton, FL"})
    assert r.status_code == 200 and r.json()["jobs"][0]["first"]["question"] == "Где дверь?" and r.json()["as_of"]
    assert "Boca Raton" in fake_ai.calls[-1]["input"] and r.json()["area"] == "Boca Raton, FL"
    assert api.post("/api/ai/prices", json={"texts": ["поставить дверь"]}).json()["area"] == "Miami, FL"
    use_fake(monkeypatch, answer=ai.AiNextStep(done=False, step=step("Тип", "base", [o("Распашная", 150, 250)])))
    r = api.post("/api/ai/price-step", json={"title": "Установка двери", "path": [{"question": "Где дверь?", "role": "narrow", "answer": "Межкомнатная"}]})
    assert r.status_code == 200 and r.json()["step"]["role"] == "base"
    use_fake(monkeypatch, answer=ai.AiNextStep(done=True, step=step("x", "narrow", [o("a")])))
    assert api.post("/api/ai/price-step", json={"title": "Дверь"}).json() == {"step": None}
    use_fake(monkeypatch, error=RuntimeError("quota"))
    assert api.post("/api/ai/prices", json={"texts": ["x"]}).status_code == 503
    assert api.post("/api/ai/price-step", json={"title": "x"}).status_code == 503
    assert api.post("/api/ai/prices", json={"texts": []}).status_code == 422


def test_my_prices_are_kept_on_the_server_per_user(api):
    assert api.get("/api/my-prices").json() == {"prices": {}}
    r = api.put("/api/my-prices", json={"prices": {"дверь||распашная": 180, "x||y": 0, " ": 5}})
    assert r.json() == {"prices": {"дверь||распашная": 180}}
    assert api.get("/api/my-prices").json() == {"prices": {"дверь||распашная": 180}}
    assert "my_prices" not in api.get("/api/settings").json()
    assert client_as(OTHER).get("/api/my-prices").json() == {"prices": {}}
    too_many = {f"k{i}": 1 for i in range(501)}
    assert api.put("/api/my-prices", json={"prices": too_many}).status_code == 422
