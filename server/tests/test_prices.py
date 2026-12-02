"""💲 Fill in prices (owner, 2026-12-02, §20): a price TREE, one question at a time. The real AI is never called (a
fake client answers). The endpoints themselves are tested in test_ai.py (they need the app)."""
from types import SimpleNamespace as NS

import pytest

import ai


class Fake:
    def __init__(self, answer=None, error=None):
        self.answer, self.error, self.calls = answer, error, []

    def parse(self, **kw):
        self.calls.append(kw)
        if self.error:
            raise self.error
        return NS(output_parsed=self.answer)


def o(label, low=0, high=0, lic=False):
    return ai.AiPriceOption(label=label, low=low, high=high, license=lic)


def step(question, role, options, pick="one", last=False):
    return ai.AiPriceStep(question=question, role=role, pick=pick, options=options, last=last)


def door_jobs():
    return ai.AiPriceJobs(jobs=[ai.AiPriceJob(title="Установка двери", low=500, high=90, first=step(
        "Где дверь?", "narrow", [o("Межкомнатная", 100, 200), o("Наружная"), o("")]))])


def use(monkeypatch, answer=None, error=None):
    fake = Fake(answer, error)
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    return fake


def test_jobs_come_with_their_range_and_first_question(monkeypatch):
    fake = use(monkeypatch, door_jobs())
    jobs = ai.price_jobs(["поставить дверь", " "], "Boca Raton, FL", "handyman")
    assert "AREA OF THE JOB: Boca Raton, FL" in fake.calls[0]["input"] and "1. поставить дверь" in fake.calls[0]["input"]
    assert "STEP RULES" in fake.calls[0]["instructions"] and "LABOR" in fake.calls[0]["instructions"]
    job = jobs[0]
    assert (job["title"], job["low"], job["high"]) == ("Установка двери", 90, 500)
    assert job["first"] == {"question": "Где дверь?", "role": "narrow", "pick": "one", "last": False, "options": [
        {"label": "Межкомнатная", "low": 0, "high": 0, "license": False},   # narrow: no price yet
        {"label": "Наружная", "low": 0, "high": 0, "license": False}]}


def test_the_next_step_gets_the_answers_so_far(monkeypatch):
    fake = use(monkeypatch, ai.AiNextStep(done=False, step=step("Тип", "base", [o("Распашная", 150, 250), o("Складная", 120, 200)])))
    got = ai.price_step("Установка двери", [{"question": "Где дверь?", "role": "narrow", "answer": "Межкомнатная"}], "Miami")
    assert "- Где дверь? (narrow): Межкомнатная" in fake.calls[0]["input"] and "JOB: Установка двери" in fake.calls[0]["input"]
    assert got["role"] == "base" and got["options"][0] == {"label": "Распашная", "low": 150, "high": 250, "license": False}


def test_one_base_only_extras_are_many_and_last(monkeypatch):
    path = [{"question": "Тип", "role": "base", "answer": "Распашная"}]
    use(monkeypatch, ai.AiNextStep(done=False, step=step("Высота", "base", [o('80"'), o('96"', 50, 100)])))
    assert ai.price_step("Дверь", path)["role"] == "addon"   # a second base would count the door twice
    use(monkeypatch, ai.AiNextStep(done=False, step=step("Ещё", "extras", [o("Снять старую", 40, 80)], pick="one")))
    extra = ai.price_step("Дверь", path)
    assert extra["pick"] == "many" and extra["last"] is True


def test_done_and_limits(monkeypatch):
    fake = use(monkeypatch, ai.AiNextStep(done=True, step=step("x", "narrow", [o("a")])))
    assert ai.price_step("Дверь", []) is None
    calls = len(fake.calls)
    assert ai.price_step("Дверь", [{"question": "Ещё", "role": "extras", "answer": "a"}]) is None   # after extras: no AI
    assert ai.price_step("Дверь", [{"question": f"q{i}", "role": "narrow", "answer": "a"} for i in range(6)]) is None
    assert len(fake.calls) == calls
    use(monkeypatch, ai.AiNextStep(done=False, step=step("q6", "narrow", [o("a")])))
    assert ai.price_step("Дверь", [{"question": f"q{i}", "role": "narrow", "answer": "a"} for i in range(5)])["last"] is True


def test_cleaning_drops_empty_and_keeps_limits():
    assert ai.clean_step(None) is None
    assert ai.clean_step({"question": "", "role": "base", "options": [{"label": "a"}]}) is None
    assert ai.clean_step({"question": "Q", "role": "base", "options": [{"label": " "}]}) is None
    s = ai.clean_step({"question": "Q", "role": "weird", "pick": "many", "options": [{"label": f"o{i}", "low": 5} for i in range(12)]})
    assert s["role"] == "narrow" and s["pick"] == "one" and len(s["options"]) == 8
    s = ai.clean_step({"question": "Q", "role": "addon", "options": [{"label": "a", "low": -5, "high": 1e9}]})
    assert s["options"][0]["low"] == 0 and s["options"][0]["high"] == 100000
    jobs = ai.clean_jobs([{"title": " "}] + [{"title": f"J{i}", "low": 1, "high": 2, "first": None} for i in range(12)])
    assert len(jobs) == 10 and jobs[0] == {"title": "J0", "low": 1, "high": 2, "first": None}


def test_nothing_to_price_asks_nothing_and_no_ai_says_so(monkeypatch):
    fake = use(monkeypatch, door_jobs())
    assert ai.price_jobs(["", "  "]) == [] and fake.calls == []
    use(monkeypatch, error=RuntimeError("quota"))
    with pytest.raises(ai.AiUnavailable):
        ai.price_jobs(["door"])
    with pytest.raises(ai.AiUnavailable):
        ai.price_step("door", [])
    use(monkeypatch, answer=None)
    with pytest.raises(ai.AiUnavailable):
        ai.price_step("door", [])


# ---------- 💲 suggested prices on lines said without a price ----------
def test_work_said_without_a_price_gets_the_market_range_only_then():
    lines = ai.clean_lines([
        {"text": "Повесить телевизор", "qty": 1, "price": 0, "kind": "work", "market_low": 180, "market_high": 100},
        {"text": "Сборка дивана", "qty": 1, "price": 150, "kind": "work", "market_low": 80, "market_high": 160},
        {"text": "Шурупы", "qty": 1, "price": 0, "kind": "material", "market_low": 5, "market_high": 10},
        {"text": "Замена замка", "qty": 1, "price": 0, "kind": "work", "market_low": 0, "market_high": 0},
    ])
    assert lines[0]["market"] == {"low": 100, "high": 180}
    assert "market" not in lines[1] and "market" not in lines[2] and "market" not in lines[3]


def test_the_lines_rules_ask_for_suggestions_and_split_tasks(monkeypatch):
    fake = Fake(answer=ai.AiPricedLines(lines=[ai.AiPricedLine(text="TV mounting", qty=1, price=0, kind="work", question="",
                                                                suggestion="", ask_included=False, market_low=100, market_high=180)]))
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    lines = ai.text_to_lines("mounted a TV")
    assert fake.calls[0]["text_format"] is ai.AiPricedLines and "SUGGESTED PRICES" in fake.calls[0]["instructions"]
    assert lines[0]["market"] == {"low": 100, "high": 180}
