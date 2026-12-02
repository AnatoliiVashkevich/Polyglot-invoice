"""💲 Fill in prices (owner, 2026-12-02, §20): the work -> jobs with price groups and ranges. The real AI is never
called (a fake client answers). The endpoint itself is tested in test_ai.py (needs the app)."""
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


def tv_job():
    o = lambda label, low, high, lic=False: ai.AiPriceOption(label=label, low=low, high=high, license=lic)
    return ai.AiPrices(jobs=[ai.AiPriceJob(title="Повесить телевизор", groups=[
        ai.AiPriceGroup(name="Размер", pick="one", options=[o('до 32"', 80, 130), o('40–55"', 100, 180), o('85"+', 400, 250)]),
        ai.AiPriceGroup(name="Ещё", pick="many", options=[o("Провода в стену", 100, 200), o("Розетка за ТВ", 150, 300, True), o("", 1, 2)]),
    ])])


def test_the_work_and_the_area_reach_the_ai_and_the_answer_is_cleaned(monkeypatch):
    fake = Fake(answer=tv_job())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    jobs = ai.price_breakdown(["повесить телевизор", "  "], "Boca Raton, FL", "handyman")
    sent = fake.calls[0]
    assert "AREA OF THE JOB: Boca Raton, FL" in sent["input"] and "1. повесить телевизор" in sent["input"]
    assert "handyman" in sent["instructions"] and "Labor only" in sent["instructions"]
    size, extra = jobs[0]["groups"]
    assert jobs[0]["title"] == "Повесить телевизор"
    assert size["pick"] == "one" and size["options"][2] == {"label": '85"+', "low": 250, "high": 400, "license": False}
    assert extra["pick"] == "many" and len(extra["options"]) == 2 and extra["options"][1]["license"] is True


def test_no_area_means_typical_us_prices(monkeypatch):
    fake = Fake(answer=tv_job())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    ai.price_breakdown(["mount a TV"])
    assert "typical US prices" in fake.calls[0]["input"]


def test_nothing_to_price_asks_nothing(monkeypatch):
    fake = Fake(answer=tv_job())
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    assert ai.price_breakdown(["", "   "]) == [] and fake.calls == []


def test_the_main_group_is_always_one_choice_and_limits_hold():
    jobs = ai.clean_prices([
        {"title": "x" * 300, "groups": [{"name": "Size", "pick": "many", "options": [{"label": "a", "low": -5, "high": 1e9}]}] * 9},
        {"title": "  ", "groups": []},
        {"title": "Unknown job", "groups": []},
    ] + [{"title": f"Job {i}", "groups": []} for i in range(20)])
    assert len(jobs) == 10 and len(jobs[0]["title"]) == 200
    assert len(jobs[0]["groups"]) == 5 and jobs[0]["groups"][0]["pick"] == "one" and jobs[0]["groups"][1]["pick"] == "many"
    assert jobs[0]["groups"][0]["options"][0] == {"label": "a", "low": 0, "high": 100000, "license": False}
    assert jobs[1] == {"title": "Unknown job", "groups": []}   # kept: the app says "no data for this one"


def test_no_ai_says_so(monkeypatch):
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=Fake(error=RuntimeError("quota"))))
    with pytest.raises(ai.AiUnavailable):
        ai.price_breakdown(["mount a TV"])
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=Fake(answer=None)))
    with pytest.raises(ai.AiUnavailable):
        ai.price_breakdown(["mount a TV"])
