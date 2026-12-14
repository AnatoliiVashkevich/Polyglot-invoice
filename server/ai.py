"""ai.py - the AI parts (product-decisions.md §6, §9; build step 7). The only file that talks to OpenAI.

Part 1 (now): "Describe the work and prices" -> clean invoice lines, in the user's own words and language.
Later parts: voice (transcribe, then fill the questionnaire) and translated PDFs.
The app asks for consent before anything is sent here (App Store rule, §2). OpenAI's API doesn't train on this data.
"""
import logging
import os
import re
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from pydantic import BaseModel, Field

log = logging.getLogger("polyglot")

TEXT_MODEL = os.getenv("AI_TEXT_MODEL", "gpt-5.4-mini")   # fast and cheap; checked available 2026-11-19
VOICE_MODEL = os.getenv("AI_VOICE_MODEL", "gpt-4o-transcribe")   # speech -> text, any of the 5 languages
# ✨ Tidy up and ✨ Put into lines (owner, 2026-12-13: words heard wrong came back as unrelated words): the bigger model.
# On made-up dictations the mini one still put in "тюль" for "смесь и тель" or "порог" for "пердел" without asking.
WORDS_MODEL = os.getenv("AI_WORDS_MODEL", "gpt-5.4")
MAX_VOICE_BYTES = 25 * 1024 * 1024   # OpenAI's limit for one recording

REPAIR_WORDS = """For repair and construction work: "пол" is a floor (never gender), "плитка" tile, "гипсокартон" drywall,
"шпаклёвка" spackle / joint compound, "плинтус" baseboard, "откосы" window/door returns, "затирка" grout, "наличник"
door casing, "piso" floor, "azulejo" tile, "rodapé"/"zócalo" baseboard."""


def context(trade: str = "") -> str:
    """Who the AI works for (§6m): the user's own trade from Settings ("What kind of work do you do?"), so every word
    is read in that work's sense (a hairdresser's "окрашивание" is hair coloring). No trade yet: a neutral small
    service business. The repair glossary helps whenever repair words appear."""
    trade = (trade or "").strip()[:300]
    who = (f"a solo self-employed professional in the USA whose work is: {trade}" if trade
           else "a solo self-employed professional in the USA running a small service business (any trade)")
    return f"""You work for {who}.
Read every word in the sense of this person's work and the services and materials they sell, never in an unrelated
everyday sense. If a word fits several trades, choose the one closest to this work.
{REPAIR_WORDS}"""


# ✨ Where the words go and the job's other words (owner, 2026-12-13: "нужно учитывать контекст и форму, в зависимости
# от того, в таске это, в инвойсе или в эстимейте"; "не расслышал какие-то слова, вставляет вообще что-то не связанное
# с темой… должен уточнять эти слова"). The made-up tries: "смесь и тель" came back as "тёплый пол", "пердел" as
# "предел", "más silla" as "more chairs".
PLACES = {
    "task": "the job's \"What to do\": a note for the worker themselves (what to do, buy or check on this job); the "
            "client never sees it",
    "estimate": "the job's ESTIMATE: the work offered and its prices, for the client to approve before the work",
    "invoice": "the job's INVOICE: the work done and its prices, for the client to pay",
}

HEARD_WRONG = """WORDS HEARD WRONG: the words often come from speech-to-text, which mishears a trade word as a
similar-sounding everyday word or splits it into pieces ("поменять разведку у раковины" = розетку, "полотенце
сушитель" = полотенцесушитель, "garbage proposal" = garbage disposal).
- Fix such a word only when the right word sounds alike AND fits this job (the trade, the other words, THE JOB below
  when it is given). When ONE word clearly fits, fix it without asking: most words heard wrong are like this, also
  a word split into pieces.
- Not sure what was meant (two or more real words could fit, or none does): never put in a word that has nothing to
  do with this job (a wrong word is worse than the word as heard): keep the words as heard and ask the user."""


def job_words(place: str, job: str = "") -> str:
    """Where the words go and the job's other words, so a word is read in this job's sense (end of the instructions)."""
    out = f"\n\nWHERE: {PLACES[place]}." if place in PLACES else ""
    job = (job or "").strip()[:2000]
    if job:
        out += f"\n\nTHE JOB (its other words, only to understand this job; never copy them into your answer):\n{job}"
    return out


# One writing standard for every line, on estimates and invoices alike (owner, 2026-11-19, §6p)
LINE_STYLE = """LINE STYLE (the same on estimates and invoices):
- Name the service or item as a noun phrase: "Door installation", "Seam caulking", "Kitchen floor replacement",
  "Haircut", "Lawn mowing". In Russian: "Установка двери", "Герметизация швов"; Spanish: "Instalación de puerta".
- No past or future verbs ("Caulked the seams", "Will install"), no "I/we", no period at the end.
- Capital letter only at the start (and for names / brands). Short: about 2–8 words; add details after a comma
  ("Door installation, 2 doors" is fine)."""

LINES_RULES = """You turn the professional's description of their work into invoice lines. They may type a list or
TALK to you like to a person (often by voice): "you know, I fixed a door, then we went to the store for screws for 20,
then finished the table, make a professional description, the whole job is 500".
Talking:
- Ignore filler ("you know", "so", "короче", "ну") and the story order; requests to you ("make a professional
  description", "сделай нормально") are instructions, never invoice lines.
- LANGUAGE (most important): write every line in the SAME language as the user's text. English text -> English
  lines; Russian text -> Russian lines; Spanish -> Spanish. The examples below are in several languages only to show
  the idea: NEVER take the language of an example.
- A price for the WHOLE job ("the whole job is 500", "за всё 500"): make ONE scope line naming all the work done
  (professional, comma-separated, up to about 20 words: "Door repair, table assembly completion and supply run")
  with that price. NEVER invent how a total splits between tasks, and don't add $0 lines for tasks inside the scope.
  Russian example: "поменял замок, съездили за шурупами на 20, доделали стол, за всю работу 500" ->
  "Замена замка и доработка стола" 500 + "Шурупы" 20 (material, ask_included).
- CHECK before answering: when a whole-job price was said, it must appear as the price of the scope line, the scope
  line must name EVERY task the user mentioned (none dropped: "покрасил забор, помыл окна, вынес мусор, всего 350" ->
  "Покраска забора, мойка окон в гостиной и вывоз мусора" 350), and no work line may be $0. Fix your lines if not.
- Something bought with its own price (screws for 20) is its own material line. When a whole-job price was also
  given and you can't tell whether that purchase is included in it, set ask_included = true and question = a short
  question in the user's language ("Is the $20 for screws already included in the $500?"). Otherwise false.
  Do NOT ask when the user already said it: "plus", "плюс", "сверху", "extra", "más", "além" = extra (keep the line);
  "including", "включая", "с материалами", "incluido" = included: name it inside the main line ("Deck staining,
  including stain") and make NO separate line for it.
Rules:
- One line per distinct piece of work or material. Keep the user's language and wording; just tidy it
  (capital first letter, no price inside the text).
- qty is how many (pieces, hours, square feet...); price is the price of ONE.
- When the count goes into qty, take it out of the text (digits or words like "two", "две", "dos") and keep the rest
  natural in the same language: "две двустворчатые двери, установка 700" -> text "Двустворчатая дверь, установка", qty 2.
- If a count and one amount are given without "each"/"per"/"по"/"cada", the amount is the line total: price = total / qty.
  "2 doors 700" -> qty 2, price 350. "2 doors 200 each" -> qty 2, price 200. "3 hours at 60" -> qty 3, price 60.
- A fixed price for a whole scope of work -> one line, qty 1.
- kind (one of three, §10b):
  "work" = the person's own labor or service ("Door installation", "Haircut", "Trip to the store for materials").
  "material" = BOUGHT FOR THE CLIENT: something the person bought at a store for this job and the client pays it back
  (screws, tile, paint, hair dye, parts; also a door, a toilet or a faucet the client asked them to buy). Any store
  run or receipt ("Home Depot 46", "Lowe's", "купил в магазине") is "material". This is the usual case for things.
  "product" = the person's OWN item that they SELL at their own price (something they make or keep in stock to sell:
  "my custom cabinet", "a bottle of our shampoo"). Only when the words say it is theirs / made by them / sold by
  them; when unsure, choose "material". Installing a thing is "work"; the thing itself is "material" or "product".
- Never invent prices. A line without an amount gets price 0.
- SUGGESTED PRICES: for a "work" line with price 0, and only when NO whole-job price was said, fill market_low /
  market_high with the usual US labor price range for ONE (per qty unit) of that work in this trade (what real
  workers charge, not the lowest ads); the app shows it as a suggestion the user must confirm. In every other case
  (the user gave the price, a whole-job price exists, material, product, unclear line) both are 0.
- With no prices said at all, every separate task is its OWN line ("повесил ТВ, собрал диван, поменял замок" =
  3 lines), never one combined line.
- CHECK before answering, when NO whole-job price was said: every separate task is its own line ("fix the faucet
  and paint the door" -> 2 lines), and EVERY work line without a price has market_low and market_high above 0.
- Amounts are US dollars; "1.5k" = 1500.
- Write each line in the LINE STYLE below, in the SAME language, with fixed spelling, without changing the meaning:
  "съездил в магазин" -> "Поездка в магазин за материалами", "fixed the door thing" -> "Door repair".
- When you are NOT sure what a part means, or it doesn't look like paid work or material for this trade (a word heard
  wrong or a typo you can't fix with confidence, an unknown word, a rude word, two possible meanings, "slept"): keep
  the user's words in text, and fill `question` — a short, polite question to the user
  in THEIR language ("Что вы имели в виду под «пердел»?") — and `suggestion` — your best guess as the tidy line text in
  their language ("Переделка работы"), a word that sounds alike and fits this job, or "" if you have no good guess.
  Otherwise question and suggestion are "".
  Never guess silently: a wrong word on an invoice embarrasses the user in front of their client.

""" + HEARD_WRONG + """

""" + LINE_STYLE

TRANSLATE_RULES = """You translate the lines of the professional's invoice into {language} for their client.
Rules:
- Return exactly one translation per input line, in the same order.
- EVERY text you return MUST be written in {language} (never in the source language, never in English unless
  {language} is English).
- Write every translation in the LINE STYLE below, using the terms someone in this trade there would use
  (name the service, never a past-tense verb).
- Keep numbers, sizes, units, brand and product names as they are. Never add or drop information.
- A line already in {language}: return it as it is (only fix obvious spelling).
- FAITHFUL ABOVE ALL: each translation says what THAT line says. Never invent work, never borrow another line's
  meaning, never "clean up" a line into something else. If a line is rude, nonsense, a typo you can't fix, or not a
  paid service/material (e.g. "slept"), translate its literal meaning in neutral words and set odd = true.
- For each line return: source (the line exactly as given), text (the translation), odd (true/false).

""" + LINE_STYLE.replace("{", "{{").replace("}", "}}")

CHECK_RULES = """You check the lines the professional typed for their invoice, before the client sees them.
For each line return: source (the line exactly as given), question, suggestion.
- question = "" when the line is clear, paid work or material for this trade (any language, short is fine).
- Otherwise (a typo you can't fix with confidence, an unknown word, a rude word, two possible meanings, or something
  that is not paid work/material, like "slept"): question = a short, polite question to the user in THE LINE'S
  language ("Что вы имели в виду под «пердел»?"), suggestion = your best guess as line text in that language in the
  LINE STYLE below, or "" if you have no good guess.
- Don't ask about style, prices or quantities. Ask only when the client could misunderstand or be offended.

""" + LINE_STYLE

# 💲 The usual price range of work said without a price, asked on its own when the lines answer left it out (§20)
RANGES_RULES = """These are lines of work the professional did or will do, said without a price. For each line give the
usual US price range for the LABOR of ONE of it in this trade (one piece, room, hour… as the line says; "qty 3" after a
line = the range for one of the 3): what real workers charge, not the lowest ads, materials not included.
For each line return: source (the line exactly as given), low and high (whole US dollars, 0 < low <= high)."""

TR_VERSION = 4   # older translations are made again (v1 invented work; v2 no LINE STYLE; v3 could answer in English)

CYRILLIC_LANGS = ("ru", "uk")
UKRAINIAN_LETTERS = set("іїєґІЇЄҐ")


def _cyrillic_share(text: str) -> float:
    letters = [ch for ch in text if ch.isalpha()]
    return sum("\u0400" <= ch <= "\u04ff" for ch in letters) / len(letters) if letters else 0.0


def already_in(text: str, lang: str) -> bool:
    """A line clearly written in `lang` already (Cyrillic for ru / uk): kept exactly, the AI isn't asked (§6l)."""
    if lang not in CYRILLIC_LANGS or _cyrillic_share(text) < 0.8:
        return False
    has_uk = any(ch in UKRAINIAN_LETTERS for ch in text)
    return has_uk if lang == "uk" else not has_uk


def right_script(text: str, lang: str) -> bool:
    """The translation is in the right alphabet: Cyrillic for ru / uk, Latin for en / es / pt. Other languages (the
    Money report can be in any language) are not checked here."""
    share = _cyrillic_share(text)
    if lang in CYRILLIC_LANGS:
        return share >= 0.5
    return share == 0.0 if lang in LANGUAGE_NAMES else True

LANGUAGE_NAMES = {"en": "English (US)", "es": "Spanish (as spoken in the USA)", "pt": "Portuguese (Brazilian)",
                  "ru": "Russian", "uk": "Ukrainian"}


def _language_name(lang: str) -> str:
    """The 5 app languages with their US flavor; any other one by its English name (languages.py)."""
    from languages import name_of
    return LANGUAGE_NAMES.get(lang) or name_of(lang)


class AiLine(BaseModel):
    text: str = Field(max_length=500)
    qty: float
    price: float
    kind: Literal["work", "material", "product"]
    question: str   # "" when clear; else a question to the user in their language (§6n)
    suggestion: str  # the AI's best guess for the text when it asks, or ""
    ask_included: bool  # "is this purchase already in the whole-job price?" -> Extra, keep it / Included, remove (§6s)


class AiLines(BaseModel):
    lines: list[AiLine]


class AiPricedLine(AiLine):
    """💲 (owner, 2026-12-02, §20): a WORK line said without a price gets the usual market range, so the app can
    suggest a price (marked, the user confirms it). 0 - 0 when the user gave a price or it's not work."""
    market_low: float
    market_high: float


class AiPricedLines(BaseModel):
    lines: list[AiPricedLine]


class AiRange(BaseModel):
    source: str   # the line as given (echoed, so each range stays tied to its own line)
    low: float
    high: float


class AiRanges(BaseModel):
    items: list[AiRange]


class AiJob(BaseModel):
    """🎤 The whole job in one go (§6v): who it's for, when, and the lines."""
    client_name: str   # as said, in its basic form ("Ann Lee", "Анна Ли"), "" if not said
    client_name_other: str  # the same name in the other alphabet ("Анна Ли" <-> "Ann Lee"), so it matches a saved client
    date: str          # YYYY-MM-DD, "" if not said ("yesterday" -> the real date)
    lines: list[AiLine]


class AiTexts(BaseModel):
    texts: list[str]


class AiTranslation(BaseModel):
    source: str   # the line as given (echoed, so each translation stays tied to its own line)
    text: str
    odd: bool     # rude / nonsense / not a paid service: translated literally, never "cleaned up"


class AiTranslations(BaseModel):
    items: list[AiTranslation]


class AiCheck(BaseModel):
    source: str
    question: str
    suggestion: str


class AiChecks(BaseModel):
    items: list[AiCheck]


class AiUnavailable(Exception):
    """No key, no network, or the AI answered nonsense: the app keeps the user's text and lets them type lines."""


def _client():
    if not os.getenv("OPENAI_API_KEY"):
        raise AiUnavailable("No AI key on the server.")
    from openai import OpenAI   # imported here so the tests and the rest of the server never need it
    return OpenAI(timeout=30)


def _careful(**ask):
    """The user's own words go to the bigger model; if it fails (down, or not open to this key), to the usual one."""
    for model in dict.fromkeys((WORDS_MODEL, TEXT_MODEL)):
        try:
            return _client().responses.parse(model=model, **ask)
        except AiUnavailable:
            raise
        except Exception as e:
            log.warning("AI words failed (%s): %s", model, e)
            last = e
    raise last


def _same_alphabet(source: str, lines) -> bool:
    """The lines are in the user's alphabet (Cyrillic text -> Cyrillic lines, Latin -> Latin)."""
    cyr = _cyrillic_share(source) >= 0.5
    return all((_cyrillic_share(x.text) >= 0.5) == cyr for x in lines if x.text.strip())


def _language_nudge(source: str) -> str:
    kind = ("a Cyrillic-script language (Russian or Ukrainian)" if _cyrillic_share(source) >= 0.5
            else "a Latin-script language (English, Spanish or Portuguese)")
    return f"\n\nIMPORTANT: the user's text is in {kind}. Write every line in exactly that language."


def text_to_lines(text: str, trade: str = "", place: str = "", job: str = "") -> list[dict]:
    """The user's words -> [{text, qty, price, kind}], cleaned and within the invoice limits. place: "estimate" or
    "invoice"; job: the job's other words (its "What to do", the lines already on the sheet)."""
    try:
        rules = context(trade) + "\n\n" + LINES_RULES + job_words(place, job)
        res = _careful(instructions=rules, input=text[:4000], text_format=AiPricedLines)
        if res.output_parsed and not _same_alphabet(text, res.output_parsed.lines):   # answered in another language
            res = _careful(instructions=rules + _language_nudge(text), input=text[:4000], text_format=AiPricedLines)
        parsed = res.output_parsed
    except AiUnavailable:
        raise
    except Exception as e:   # network, quota, refusal…
        log.warning("AI lines failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    if not parsed:
        raise AiUnavailable("The AI could not read it.")
    rows = clean_lines([line.model_dump() for line in parsed.lines])
    _fill_missing_ranges(rows, trade)
    return rows


def _fill_missing_ranges(rows: list[dict], trade: str) -> None:
    """💲 Work said without a price gets the AI's usual price range (§20), so the app can offer "Insert with AI
    prices". The lines answer often left it out (owner, 2026-12-11: "сказал замену унитаза и покраску стен… и цены не
    подставились"), so the missing ranges are asked for on their own. Never when a whole-job price was said (its
    "already included?" question shows it) or the AI asks what a line means. No answer: the lines come without them."""
    if any(r.get("ask_included") for r in rows):
        return
    todo = [r for r in rows if r["kind"] == "work" and not r["price"] and "market" not in r and "question" not in r]
    if not todo:
        return
    numbered = "\n".join(f"{i + 1}. {r['text']}" + (f" (qty {r['qty']:g})" if r["qty"] != 1 else "")
                         for i, r in enumerate(todo))
    try:
        res = _client().responses.parse(model=TEXT_MODEL, input=numbered[:12000], text_format=AiRanges,
                                        instructions=context(trade) + "\n\n" + RANGES_RULES)
        items = res.output_parsed.items if res.output_parsed else []
    except Exception as e:   # no key, network, quota…: the lines still come
        log.warning("AI price ranges failed: %s", e)
        return
    if len(items) != len(todo):
        return
    for row, item in zip(todo, items):
        low, high = sorted((_dollars(item.low), _dollars(item.high)))
        if high > 0 and _norm(_unnumber(item.source)).startswith(_norm(row["text"])):   # never another line's range
            row["market"] = {"low": low, "high": high}


def clean_lines(lines: list[dict]) -> list[dict]:
    """Keeps the AI's lines inside the same limits as typed lines (server Line model), drops empty ones."""
    out = []
    for line in lines:
        text = (line.get("text") or "").strip()[:500]
        qty = min(max(float(line.get("qty") or 1), 0), 100000) or 1
        cents = Decimal(str(line.get("price") or 0)).quantize(Decimal("0.01"), ROUND_HALF_UP)   # like money.py
        price = min(max(float(cents), -1000000), 1000000)
        if text or price:
            kind = line.get("kind") if line.get("kind") in ("material", "product") else "work"
            row = {"text": text, "qty": qty, "price": price, "kind": kind}
            low, high = sorted((_dollars(line.get("market_low")), _dollars(line.get("market_high"))))
            if kind == "work" and not price and high > 0:   # 💲 a suggestion the user confirms (§20)
                row["market"] = {"low": low, "high": high}
            question = (line.get("question") or "").strip()[:300]
            if question:   # the AI isn't sure: the app asks the user under this line
                row["question"] = question
                row["suggestion"] = (line.get("suggestion") or "").strip()[:500]
                if line.get("ask_included"):
                    row["ask_included"] = True
            out.append(row)
    return out[:200]


def translate_texts(texts: list[str], lang: str, trade: str = "", strict: bool = True) -> list[str]:
    """Invoice line texts -> the same lines in `lang`, in the sense of the user's trade. Same count, same order.
    Lines already in `lang` stay exactly as the user wrote them; every answer is checked for the right alphabet.
    strict=False (the Money report): no alphabet check: names like "Zelle" or "Home Depot" rightly stay Latin."""
    if not texts:
        return []
    out: list[str | None] = [t if already_in(t, lang) else None for t in texts]
    todo = [i for i, t in enumerate(out) if t is None]
    if todo:
        done = _translate([texts[i] for i in todo], lang, trade)
        if strict and not all(right_script(t, lang) for t in done):
            done = _translate([texts[i] for i in todo], lang, trade)   # one more try
            if not all(right_script(t, lang) for t in done):
                raise AiUnavailable("The AI answered in the wrong language.")
        for i, t in zip(todo, done):
            out[i] = t
    return [t or "" for t in out]


def _translate(texts: list[str], lang: str, trade: str) -> list[str]:
    numbered = "\n".join(f"{i + 1}. {t}" for i, t in enumerate(texts))
    try:
        res = _client().responses.parse(model=TEXT_MODEL, input=numbered[:12000], text_format=AiTranslations,
                                        instructions=context(trade) + "\n\n" + TRANSLATE_RULES.format(language=_language_name(lang)))
        items = res.output_parsed.items if res.output_parsed else []
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI translation failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    if len(items) != len(texts):
        raise AiUnavailable("The AI translation came back incomplete.")
    out = []
    for given, item in zip(texts, items):
        text = _unnumber(item.text)
        if _norm(_unnumber(item.source)) != _norm(given) or not text:
            raise AiUnavailable("The AI translation got the lines mixed up.")   # never put one line's words on another
        out.append(text[:500])
    return out


def _unnumber(text: str) -> str:
    """ "3. Installed door" -> "Installed door" (the lines are sent numbered)."""
    return re.sub(r"^\s*\d+[.)]\s*", "", text or "").strip()


def _norm(text: str) -> str:
    """For comparing a line with the AI's echo of it: letters and digits only, lower case."""
    return "".join(ch for ch in text.lower() if ch.isalnum())


def check_lines(texts: list[str], trade: str = "") -> list[dict]:
    """Lines typed by hand -> [{index, question, suggestion}] for the ones the client could misunderstand (§6n)."""
    texts = [t for t in texts][:200]
    if not any(t.strip() for t in texts):
        return []
    numbered = "\n".join(f"{i + 1}. {t}" for i, t in enumerate(texts))
    try:
        res = _client().responses.parse(model=TEXT_MODEL, input=numbered[:12000], text_format=AiChecks,
                                        instructions=context(trade) + "\n\n" + CHECK_RULES)
        items = res.output_parsed.items if res.output_parsed else []
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI check failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    if len(items) != len(texts) or any(_norm(_unnumber(it.source)) != _norm(t) for it, t in zip(items, texts)):
        raise AiUnavailable("The AI check got the lines mixed up.")
    return [{"index": i, "question": it.question.strip()[:300], "suggestion": it.suggestion.strip()[:500]}
            for i, it in enumerate(items) if it.question.strip()]


# ---------- 💲 Fill in prices (owner, 2026-12-02, web first; product-decisions §20) ----------
# A TREE, one question at a time (owner): the job first ("Hang a TV"), then the questions that change its price, each
# one depending on the answers so far (door: interior / exterior → swing / double / bifold / sliding / pocket →
# height …), and last the related works for exactly that choice. The app asks the next step for every option of the
# current question in advance (one step ahead), so a tap rarely waits. Prices: the model's own knowledge (no web
# search yet), for the area of the job, LABOR only.

PRICE_BASICS = """You help a solo worker in the USA price a job. Prices are the usual LABOR price ranges in US dollars
that real workers charge in the given area (not the lowest ads, not luxury). Labor only: never the price of a part, a
bracket or a material. license = true when the work usually needs a licensed trade in the USA (new electrical
outlet or circuit, gas, plumbing that changes pipes). LANGUAGE: every title, question and label in exactly the
language of the worker's text."""

STEP_RULES = """STEP RULES (one question of the tree):
- Before asking, think which things really change the labor price of this job, and ask them from the most general
  to the most specific (where / which kind / variant / size or amount / installation details), each question
  depending on the answers so far. Be COMPLETE: list every common option a worker meets (up to 8), never only two
  broad kinds when the price differs between more. Doors, for example: interior or exterior first; then for
  interior: swing (pre-hung), slab only, double / French, bifold, sliding / barn, pocket; then height / width…
- role "narrow": the answer only narrows the job, no price yet (low = high = 0).
- role "base": the options ARE the price of the main work (exactly one base question per job, as soon as the
  answers so far are enough to price it).
- role "addon": what each option ADDS to the base; the standard option first with 0 - 0.
- role "extras": the LAST question: related works often done together for exactly this choice (hide wires,
  remove the old door and haul away, new hardware, trim / casing, paint…), 3-7 options, pick "many", last = true.
- pick "one" for every role except extras. At most 6 questions per job in total. Never repeat a question."""

PRICE_JOBS_RULES = PRICE_BASICS + """

You get the work he listed (one item per line). Split it into jobs ("повесить ТВ и собрать диван" = 2 jobs); never
invent jobs. For each job give:
- title: short, as on an invoice, in his language ("Установка двери", "TV mounting").
- low / high: the whole range of the main work, from its simplest to its biggest variant (no related works).
- first: the FIRST question of the job's price tree (see the step rules below).
""" + "\n" + STEP_RULES

PRICE_STEP_RULES = PRICE_BASICS + """

You give the NEXT question of a job's price tree, after the answers so far. If nothing else changes the price and
the related works were already asked, answer done = true (the step is then ignored).
""" + STEP_RULES


class AiPriceOption(BaseModel):
    label: str = Field(max_length=120)
    low: float
    high: float
    license: bool


class AiPriceStep(BaseModel):
    question: str = Field(max_length=120)
    role: Literal["narrow", "base", "addon", "extras"]
    pick: Literal["one", "many"]
    options: list[AiPriceOption]
    last: bool


class AiPriceJob(BaseModel):
    title: str = Field(max_length=200)
    low: float
    high: float
    first: AiPriceStep


class AiPriceJobs(BaseModel):
    jobs: list[AiPriceJob]


class AiNextStep(BaseModel):
    done: bool          # nothing more changes the price: no step
    step: AiPriceStep


def _dollars(x) -> int:
    """A price from the AI -> whole dollars, 0 … 100,000."""
    try:
        return int(min(max(round(float(x)), 0), 100000))
    except (TypeError, ValueError):
        return 0


MAX_STEPS = 6


def clean_step(step: dict | None, path: list[dict] | None = None) -> dict | None:
    """One question of the tree, kept small and consistent: at most 8 options; low <= high; "narrow" has no prices;
    a second "base" becomes an "addon"; "extras" is a many-choice and the last step; the 6th step is the last.
    None = no question (the tree is done)."""
    if not step:
        return None
    path = path or []
    question = (step.get("question") or "").strip()[:120]
    role = step.get("role") if step.get("role") in ("narrow", "base", "addon", "extras") else "narrow"
    if role == "base" and any(p.get("role") == "base" for p in path):
        role = "addon"
    options = []
    for o in (step.get("options") or [])[:8]:
        label = (o.get("label") or "").strip()[:120]
        if not label:
            continue
        low, high = sorted((_dollars(o.get("low")), _dollars(o.get("high"))))
        if role == "narrow":
            low = high = 0
        options.append({"label": label, "low": low, "high": high, "license": bool(o.get("license"))})
    if not question or not options:
        return None
    last = role == "extras" or bool(step.get("last")) or len(path) + 1 >= MAX_STEPS
    return {"question": question, "role": role, "pick": "many" if role == "extras" else "one", "options": options,
            "last": last}


def clean_jobs(jobs: list[dict]) -> list[dict]:
    """At most 10 jobs with a title; the range low <= high; the first question cleaned (None = no data)."""
    out = []
    for job in jobs:
        title = (job.get("title") or "").strip()[:200]
        if not title:
            continue
        if len(out) == 10:
            break
        low, high = sorted((_dollars(job.get("low")), _dollars(job.get("high"))))
        out.append({"title": title, "low": low, "high": high, "first": clean_step(job.get("first"))})
    return out


def _ask(text_format, instructions: str, text: str):
    try:
        res = _client().responses.parse(model=TEXT_MODEL, instructions=instructions, input=text[:12000],
                                        text_format=text_format)
        parsed = res.output_parsed
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI prices failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    if not parsed:
        raise AiUnavailable("The AI could not read it.")
    return parsed


def _where(area: str) -> str:
    return (area or "").strip()[:300] or "the USA (no area given: use typical US prices)"


def price_jobs(texts: list[str], area: str = "", trade: str = "") -> list[dict]:
    """The listed work -> [{title, low, high, first: step | None}]."""
    texts = [t.strip()[:500] for t in texts if t and t.strip()][:30]
    if not texts:
        return []
    numbered = "\n".join(f"{i + 1}. {t}" for i, t in enumerate(texts))
    parsed = _ask(AiPriceJobs, context(trade) + "\n\n" + PRICE_JOBS_RULES,
                  f"AREA OF THE JOB: {_where(area)}\n\nWORK:\n{numbered}")
    return clean_jobs([j.model_dump() for j in parsed.jobs])


def price_step(title: str, path: list[dict], area: str = "", trade: str = "") -> dict | None:
    """The next question after the answers so far (path: [{question, role, answer}]), or None when done."""
    path = [p for p in path if (p.get("question") or "").strip()][:MAX_STEPS]
    if len(path) >= MAX_STEPS or any(p.get("role") == "extras" for p in path):
        return None
    answers = "\n".join(f"- {p['question'].strip()[:120]} ({p.get('role') or 'narrow'}): {(p.get('answer') or '').strip()[:120]}"
                         for p in path) or "(none yet)"
    parsed = _ask(AiNextStep, context(trade) + "\n\n" + PRICE_STEP_RULES,
                  f"AREA OF THE JOB: {_where(area)}\nJOB: {title.strip()[:200]}\nANSWERS SO FAR:\n{answers}")
    return None if parsed.done else clean_step(parsed.step.model_dump(), path)


# ---------- 💲 Fill in prices, the FIRST version: every group of options at once (back on the site 2026-12-03, owner:
# "the question tree works badly, go back to the first version for now"). The tree (price_jobs / price_step
# above) stays in the code for the next attempt, not called by the app. ----------
PRICE_RULES = """You help a solo worker in the USA price a job. You get the work he listed (one item per line, in his
language) and the area where the job is. For EACH job:
- title: the job as the worker would write it on an invoice, short, in HIS language ("Повесить телевизор",
  "TV mounting", "Montaje de TV"). One listed line can hold several jobs ("повесить ТВ и собрать диван" = 2 jobs);
  split them. Never invent jobs he didn't mention.
- groups: 2 to 5 groups of what changes the price, most important first. The FIRST group is always the main work
  itself in its variants by size / amount / complexity (e.g. TV size: up to 32", 40-55", 65-75", 85"+), pick "one".
- Be COMPLETE about the TYPES of the thing: when the item comes in several kinds, list every common kind a worker
  meets (up to 8), as the first group or a "type" group right after it. Doors, for example: interior pre-hung,
  interior slab only, exterior / entry, double / French, bifold closet, sliding / barn, pocket, storm / screen.
  Never stop at two broad kinds ("interior / exterior") when the price really differs between more.
  Then other "one" groups (mount type, wall type...) and LAST one "many" group of related works often done together
  (hide wires in the wall, wire cover, soundbar, remove the old mount and patch holes...), 3-7 options.
- In every "one" group put the most common / standard option FIRST; an option that adds nothing costs 0 - 0.
- options: label short in HIS language; low / high = the usual LABOR price range in US dollars for that area (for an
  add-on: what it adds). Labor only: never the price of a bracket, a part or a material.
- license: true when the work usually needs a licensed trade in the USA (new electrical outlet or circuit, gas,
  plumbing that changes pipes), so the worker is warned.
- Realistic ranges that real workers charge (not the lowest ads, not luxury). If you really don't know a job, still
  return it with groups = [] (the app then says there is no data).
LANGUAGE: titles, group names and labels in exactly the language of the worker's lines."""


class AiPriceGroup(BaseModel):
    name: str = Field(max_length=80)
    pick: Literal["one", "many"]
    options: list[AiPriceOption]


class AiBreakdownJob(BaseModel):
    title: str = Field(max_length=200)
    groups: list[AiPriceGroup]


class AiPrices(BaseModel):
    jobs: list[AiBreakdownJob]


def clean_prices(jobs: list[dict]) -> list[dict]:
    """Keeps the AI's answer small and sane: at most 10 jobs, 5 groups, 8 options; low <= high; the first group is
    the main work (one choice); empty labels and groups dropped."""
    out = []
    for job in jobs:
        title = (job.get("title") or "").strip()[:200]
        if not title:
            continue
        if len(out) == 10:
            break
        groups = []
        for g in (job.get("groups") or [])[:5]:
            options = []
            for o in (g.get("options") or [])[:8]:
                label = (o.get("label") or "").strip()[:120]
                if not label:
                    continue
                low, high = sorted((_dollars(o.get("low")), _dollars(o.get("high"))))
                options.append({"label": label, "low": low, "high": high, "license": bool(o.get("license"))})
            if options:
                pick = "many" if g.get("pick") == "many" and groups else "one"   # the main work: always one choice
                groups.append({"name": (g.get("name") or "").strip()[:80], "pick": pick, "options": options})
        out.append({"title": title, "groups": groups})
    return out


def price_breakdown(texts: list[str], area: str = "", trade: str = "") -> list[dict]:
    """The listed work -> [{title, groups: [{name, pick, options: [{label, low, high, license}]}]}]."""
    texts = [t.strip()[:500] for t in texts if t and t.strip()][:30]
    if not texts:
        return []
    where = (area or "").strip()[:300] or "the USA (no area given: use typical US prices)"
    numbered = "\n".join(f"{i + 1}. {t}" for i, t in enumerate(texts))
    try:
        res = _client().responses.parse(model=TEXT_MODEL, instructions=context(trade) + "\n\n" + PRICE_RULES,
                                        input=f"AREA OF THE JOB: {where}\n\nWORK:\n{numbered}"[:12000],
                                        text_format=AiPrices)
        parsed = res.output_parsed
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI prices failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    if not parsed:
        raise AiUnavailable("The AI could not read it.")
    return clean_prices([j.model_dump() for j in parsed.jobs])



def voice_to_text(audio: bytes, filename: str, trade: str = "") -> str:
    """🎤 A recording (m4a from the iPhone) -> the words, in the language spoken. The trade helps with its words."""
    if not audio:
        raise AiUnavailable("The recording is empty.")
    hint = (f"A {trade} professional describes paid work with prices in dollars." if trade
            else "A self-employed professional describes paid work with prices in dollars.")
    try:
        res = _client().audio.transcriptions.create(model=VOICE_MODEL, file=(filename or "voice.m4a", audio), prompt=hint)
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI voice failed: %s", e)
        raise AiUnavailable("The AI could not hear it right now.") from e
    return (getattr(res, "text", "") or "").strip()[:4000]


JOB_RULES = """The professional describes a whole job in one go (often by voice), e.g. "Invoice for Ann Lee, yesterday,
door installation 300, hinges three at 12". Return:
- client_name: the client's name as said, in its BASIC form (nominative: "для Анны Ли" -> "Анна Ли", "у Петрова" ->
  "Петров"), keeping its language; "" if no client was named. Words like "invoice", "estimate", "for", "для", "счёт"
  are not part of the name.
- client_name_other: the same name written in the other alphabet as it is usually spelled ("Анна Ли" -> "Ann Lee",
  "John Smith" -> "Джон Смит"); "" if no client was named.
- date: the job date as YYYY-MM-DD. Today is {today} ({weekday}). "today" / "сегодня" = today, "yesterday" / "вчера"
  = the day before, "last Friday" = the most recent Friday before today, "on the 15th" = the 15th of this month (or of
  last month if that is still ahead). "" if no date was said.
- lines: the work and materials, following ALL the line rules below (the client and the date are NOT lines).
  "plus" / "плюс" / "más" / "and also ... extra" before a purchase means it is EXTRA to the whole-job price: don't ask.

"""


def describe_job(text: str, today: str, trade: str = "") -> dict:
    """The whole job in words -> {client_name, date, lines}. Lines are cleaned like text_to_lines()."""
    from datetime import date as _date
    d = _date.fromisoformat(today)
    try:
        rules = context(trade) + "\n\n" + JOB_RULES.format(today=today, weekday=d.strftime("%A")) + LINES_RULES
        res = _client().responses.parse(model=TEXT_MODEL, input=text[:4000], text_format=AiJob, instructions=rules)
        if res.output_parsed and not _same_alphabet(text, res.output_parsed.lines):   # answered in another language
            res = _client().responses.parse(model=TEXT_MODEL, input=text[:4000], text_format=AiJob,
                                            instructions=rules + _language_nudge(text))
        job = res.output_parsed
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI job failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    if not job:
        raise AiUnavailable("The AI could not read it.")
    when = job.date.strip()
    try:
        when = _date.fromisoformat(when).isoformat() if when else ""
    except ValueError:
        when = ""   # a date the AI made up badly is simply left out
    return {"client_name": job.client_name.strip()[:200], "client_name_other": job.client_name_other.strip()[:200], "date": when,
            "lines": clean_lines([line.model_dump() for line in job.lines])}


# =====================================================================================================
# 🧾 Reading a store receipt photo (step 8, §6c)
# =====================================================================================================
EXPENSE_CATEGORIES = ["Materials", "Tools", "Gas and vehicle", "Phone and internet", "Advertising", "Insurance",
                      "Office and supplies", "Meals", "Other"]
MAX_RECEIPT_BYTES = 10 * 1024 * 1024
# Receipts are read by the bigger model: a long receipt's small print (owner, 2026-12-13: "По-моему он напортачил с
# описанием"). On the owner's Lowe's receipt the mini model wrote "caulk", "trim", "oak flooring", "grout"; this one
# named every line right, with ~2.5 s more to wait.
RECEIPT_MODEL = os.getenv("AI_RECEIPT_MODEL", "gpt-5.4")


class AiReceipt(BaseModel):
    readable: bool
    store: str
    date_printed: str
    date: str
    amount: float
    category: str
    items_printed: list[str]   # the AI copies the lines first, then names them in the description (not kept)
    description: str


# The date: the AI copies it as printed, and printed_date() reads it (owner, 2026-12-12: his Lowe's receipt of
# 12/11/26 came back as Nov 26, 2026 and as Dec 11, 2025; the AI's own YYYY-MM-DD is only the fallback).
RECEIPT_RULES = """You read a store receipt (a photo or a PDF) for a self-employed professional ({trade}). Return:
- readable: false if the photo is not a receipt or is too blurry to read the total; then leave the rest empty / 0.
- store: the store or company name as printed ("Home Depot", "Shell"), short.
- date_printed: the purchase date exactly as printed, character for character ("12/11/26", "12-11-26",
  "Dec 11, 2026"); "" if there is no date. Copy it as it is: don't reorder it, don't add or change the year.
- date: the same date as YYYY-MM-DD. US receipts write month/day/year, the year last: "12/11/26" = 2026-12-11.
  Today is {today}. "" if there is no date.
- amount: the TOTAL actually paid, in dollars, tax included (not the subtotal, not the change, not the card balance).
- category: exactly one of: {categories}. Building / repair supplies = Materials; tools and equipment = Tools;
  fuel, parking, tolls, car repair = Gas and vehicle.
- items_printed: each item line as printed, with its price, in order ("5113 2X4X8 STUD 23.76"); [] if none.
- description: what was bought, written in {language}, short: the main things in plain words (8 at most), the biggest
  spend first, alike things as one (all kinds of screws = "screws"): "Tile, grout, screws and a trowel". Work out the
  store's short names ("GALV DECK SCR" = galvanized deck screws). Name only what is on the receipt: no vague words
  ("assorted", "supplies", "items"), no prices."""


def read_receipt(image: bytes, mime: str, today: str, trade: str = "", lang: str = "en") -> dict:
    """🧾 A receipt photo -> {store, date, amount, category, description}; the user checks it before saving."""
    if not image:
        raise AiUnavailable("The photo is empty.")
    import base64
    rules = RECEIPT_RULES.format(trade=trade or "any trade", today=today, categories=", ".join(EXPENSE_CATEGORIES),
                                 language=LANGUAGE_NAMES.get(lang, "English"))
    encoded = f"data:{mime or 'image/jpeg'};base64,{base64.b64encode(image).decode()}"
    # a PDF (an emailed receipt) goes as a file, a photo as an image
    part = ({"type": "input_file", "filename": "receipt.pdf", "file_data": encoded} if mime == "application/pdf"
            else {"type": "input_image", "image_url": encoded})
    # the bigger model first; if it fails (down, or not open to this key), the usual one still reads the receipt
    for model in dict.fromkeys((RECEIPT_MODEL, TEXT_MODEL)):
        try:
            res = _client().responses.parse(
                model=model, instructions=rules, text_format=AiReceipt,
                input=[{"role": "user", "content": [{"type": "input_text", "text": "Read this receipt."},
                                                    part]}])
            got = res.output_parsed
            break
        except AiUnavailable:
            raise
        except Exception as e:
            log.warning("AI receipt failed (%s): %s", model, e)
    else:
        raise AiUnavailable("The AI could not read the receipt right now.")
    if not got or not got.readable:
        raise AiUnavailable("I couldn't read this receipt. Please take a clearer photo, or type it in.")
    return clean_receipt(got.model_dump(), today)


_MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
_MONTH = r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?"


def printed_date(text) -> str:
    """🧾 A date as printed on a receipt -> YYYY-MM-DD, read the US way, the year last: "12/11/26" = 2026-12-11. A
    first number above 12 can only be the day ("31/12/26"). "" when there is no full date in it."""
    from datetime import date as _d
    t = str(text or "").lower()
    found = None
    if g := re.search(r"\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b", t):  # 2026-12-11
        found = (int(g[1]), int(g[2]), int(g[3]))
    elif g := re.search(r"\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b", t):  # 12/11/26, 12-11-2026
        first, second, year = int(g[1]), int(g[2]), int(g[3])
        found = (year, second, first) if first > 12 >= second else (year, first, second)
    elif g := re.search(_MONTH + r"\s*(\d{1,2})(?:st|nd|rd|th)?\b(?:,\s*|\s+)(\d{4}|\d{2})\b", t):  # Dec 11, 2026
        found = (int(g[3]), _MONTHS.index(g[1]) + 1, int(g[2]))
    elif g := re.search(r"\b(\d{1,2})[-\s]*" + _MONTH + r"[-\s,]*(\d{4}|\d{2})\b", t):  # 11 Dec 2026, 11-DEC-26
        found = (int(g[3]), _MONTHS.index(g[2]) + 1, int(g[1]))
    if not found:
        return ""
    year, month, day = found
    try:
        return _d(year + 2000 if year < 100 else year, month, day).isoformat()
    except ValueError:
        return ""


def clean_receipt(r: dict, today: str) -> dict:
    """The AI's answer within limits: a real past date (the date as printed, read the US way; else the AI's own),
    a sane amount, a known category."""
    from datetime import date as _d
    day = printed_date(r.get("date_printed")) or str(r.get("date") or "")[:10]
    try:
        day = day if _d.fromisoformat(day).isoformat() <= today else ""
    except ValueError:
        day = ""
    try:
        amount = round(float(r.get("amount") or 0), 2)
    except (TypeError, ValueError):
        amount = 0.0
    amount = amount if 0 <= amount <= 10_000_000 else 0.0
    category = r.get("category") if r.get("category") in EXPENSE_CATEGORIES else "Other"
    return {"store": str(r.get("store") or "").strip()[:200], "date": day, "amount": amount, "category": category,
            "description": str(r.get("description") or "").strip()[:300]}


# ---------- 💲 Fill in prices, version 3: the job's SCOPE + "didn't forget?" (owner, 2026-12-03) ----------
# A job → (1) its steps (what the standard includes), offered as a description under the line, (2) a rough range as a
# hint and his own price, (3) extra works NOT included, so he doesn't forget to bill them. Tested on the real model:
# "the standard = everything until the result is finished" put the trim inside a door install by itself.
SCOPE_RULES = PRICE_BASICS + """

THE STANDARD JOB = EVERYTHING UNTIL THE RESULT IS FINISHED. Imagine the customer looking at the result when the
worker leaves: the job is "done" only when it is complete, works, and looks finished in the normal way, with nothing
left for another trade to finish (a door: hung, opening and closing, handle working, trim on both sides; a TV: on
the wall, level, cables neat). Every step needed for that is INCLUDED in the standard price.
The standard STARTS from a ready place with the materials there. So an EXTRA is only what changes the start or goes
beyond the normal finish: removing or moving what was there before, fixing a place that isn't ready (widening,
patching, a wall that needs extra work), more items, special materials or harder conditions, upgrades above the
normal finish (painting, custom trim), hauling debris away.

You get the work he listed (one item per line). Split it into jobs ("повесить ТВ и собрать диван" = 2 jobs); never
invent jobs. For each job, for its MOST COMMON case (doors: one interior pre-hung swing door in a ready opening; TV:
one TV up to 65" on drywall; furniture: one item of the usual size) — unless his words say otherwise:
- title: short, as on an invoice, in his language, a noun phrase ("Установка двери", never "Установил дверь").
- low / high: a ROUGH labor range for that case in the area (a hint, not "the right price").
- steps: what the standard includes, step by step, as a worker lists the work done on an invoice, 4-8 short items,
  plain words, complete. No "if" in a step: a step is either included or not.
- extras: 5-10 works NOT included that often come with this job, so he doesn't forget to bill them. Each is ONE
  work (never merge works of different price: "lift off the old door", "tear out the old frame", "carry the debris
  out on site", "haul away and dispose" are separate). Never anything that is a step. Each with a rough labor
  range = ONLY THE ADDED TIME while already on site (tiny tasks are cheap), never 0. license = true when it usually
  needs a licensed trade (new outlet or circuit, gas, plumbing that changes pipes)."""


class AiScopeExtra(BaseModel):
    label: str = Field(max_length=120)
    low: float
    high: float
    license: bool


class AiScopeJob(BaseModel):
    title: str = Field(max_length=200)
    low: float
    high: float
    steps: list[str]
    extras: list[AiScopeExtra]


class AiScopes(BaseModel):
    jobs: list[AiScopeJob]


def clean_scopes(jobs: list[dict]) -> list[dict]:
    """Small and sane: at most 10 jobs, 8 steps, 10 extras; low <= high; an extra with no price or the same as a step
    is dropped (the AI sometimes offers what is already included)."""
    out = []
    for job in jobs:
        title = (job.get("title") or "").strip()[:200]
        if not title or len(out) == 10:
            continue
        steps = [s.strip()[:160] for s in (job.get("steps") or []) if s and s.strip()][:8]
        same = {s.lower() for s in steps}
        extras = []
        for e in job.get("extras") or []:
            label = (e.get("label") or "").strip()[:120]
            low, high = sorted((_dollars(e.get("low")), _dollars(e.get("high"))))
            if label and high > 0 and label.lower() not in same and len(extras) < 10:
                extras.append({"label": label, "low": low, "high": high, "license": bool(e.get("license"))})
        low, high = sorted((_dollars(job.get("low")), _dollars(job.get("high"))))
        out.append({"title": title, "low": low, "high": high, "steps": steps, "extras": extras})
    return out


def price_scope(texts: list[str], area: str = "", trade: str = "") -> list[dict]:
    """The listed work -> [{title, low, high, steps: [...], extras: [{label, low, high, license}]}]."""
    texts = [t.strip()[:500] for t in texts if t and t.strip()][:30]
    if not texts:
        return []
    numbered = "\n".join(f"{i + 1}. {t}" for i, t in enumerate(texts))
    parsed = _ask(AiScopes, context(trade) + "\n\n" + SCOPE_RULES, f"AREA OF THE JOB: {_where(area)}\n\nWORK:\n{numbered}")
    return clean_scopes([j.model_dump() for j in parsed.jobs])


# ---------- 💲 Fill in prices, version 4: a LIST that talks (owner, 2026-12-03) ----------
# The first answer is already a list: every item with its usual price and, under it, its own short question with quick
# answers. The worker answers the ones he wants (a tap, or 🎤 under the item); each answer refines the list. The app
# keeps the whole talk and sends it every time (the AI has no memory between requests). Tested on the real model:
# one answer about the TV split out "assemble the mount" and "wire inside the wall" as their own items by itself.
TALK_RULES = """You help a solo handyman / contractor price what he wrote (labor only; for a product, its price).
Always in his language — every word, the message too.
Answer with a LIST: every item he named, and every separate extra work he mentioned (e.g. a wire run inside the wall
is its own item, not part of the TV), each with:
- title: short, as on an invoice, a noun phrase ("Установка двери", never "Установил дверь");
- low / high: the usual labor price range for what is known so far (the typical case when nothing is said), low first;
- question: ONE short question (one sentence) whose answer would make the price more exact — what exactly it is, or a
  possible complication; "" when nothing important is left to ask about this item;
- quick_answers: 2-4 short answers he can tap ([] when question is "").
All the items are done in ONE visit: no trip charge or minimum per item. Don't add up a total. When he answers, keep
every item, update the ones his answer is about, and never ask again what he already said. Items his answer is NOT
about keep their question and quick answers as they were.
When his answer names EXTRA work (e.g. "assemble the mount", "a wire inside the wall to the outlet", "remove the old
one"), ADD each as its own item with its own price right after the item it belongs to; the main item keeps only the
main work.
message: one short line at the top, in his language."""

# The chat (owner, 2026-12-03): works like a chat with Claude / ChatGPT — the whole talk is the context, the way
# there is free (talk, questions, back and forth), but the GOALS are fixed: the work described and priced, then the
# document. Every answer shows where we are (the whole list so far with price ranges), and the talk stays on the goal.
# His words are often dictated, so they are read by sense. His "yes" moves the app to the next screen (proceed), where
# he checks and edits the prices. The items also come as data, so the app builds the lines from them, not the text.
DOC_NAMES = {"invoice": "invoice", "estimate": "estimate", "task": "task"}
DOC_WORDS = {   # the document's name in the app's 5 languages, so the chat never says "invoice" in a Russian talk
    "invoice": "счёт / рахунок / factura / fatura",
    "estimate": "смета / кошторис / presupuesto / orçamento",
    "task": "задача / завдання / tarea / tarefa",
}
CHAT_START = """You are the assistant of a solo handyman / contractor, talking with him like a person in a chat: short,
friendly, always in his language. His messages are often dictated by voice, so words may be misheard: understand them
by meaning and by the whole talk.
Name the document in his language ({doc_words}), never in English unless he writes English.
Keep every work named anywhere in the talk; never drop one. He sees a "create the {doc}" button (call it by
its name in his language: "Создать счёт", "Создать смету"…) and can edit every text and price on the next step,
so never make him wait for your permission.
"""
CHAT_END = """
Each work, in the list and in "items", is named in the LINE STYLE below ("Установка двери", not "Установил дверь").
""" + LINE_STYLE

# Two tabs in the chat (owner, 2026-12-03): "help with the price" (the owner's 5 rules) and "AI" (a free talk HE leads:
# he asks, the AI answers, the work list takes shape step by step; a usual middle price where he said none).
WORDS_RULES = """
THE GOAL is still to gather what his {doc} needs, but HE LEADS THIS TALK. Do what he asks, the way he asks: answer his questions fully and honestly (prices, materials,
how a job is usually done, how to word a line, anything), follow his conditions (his hourly rate, "price high",
"one line for all", "write it in English"…) and keep them for the rest of the talk. Do not interview him on your own
initiative; ask only when you truly can't tell what he means.
Along the way keep the work list of his {doc} up to date and show it whenever it changes (each work on its own line
with its price: his own price if he said one, otherwise a usual middle market price for the labor, one visit for all,
shown as "~$X"; no total, no heading). When he only asks a question, just answer it, then gently nudge him back to
the description with one short line ("Что ещё делали?", "Добавим материалы?"). Now and then, briefly: he can tap the
button and fix any text or price on the next step.
GROUP THE LIST: first the work, then what he bought for the client, then products he sold; inside the work, works
of the same place or kind go next to each other (all bathroom work together); one line per distinct work; the same
work said twice is one line (count it in the text: "Установка розетки, 2 шт"); a price he gave for the whole job is
ONE line naming all the work in it, never split by you.
NEVER INVENT WORK he didn't say; add a work only when he asks or agrees.
HE MAY ASK FOR ANY HELP: pricing a work more exactly (then ask the 2–3 things that change its price, and give a range
and your recommended price), wording, splitting or merging lines, materials. The format below never stops you
helping.
THE LIST FORMAT: each line = the work in the LINE STYLE + what matters after a comma (count, size, place, material:
"Покраска стен в спальне, 2 слоя") + its price.
REMEMBER THE WHOLE TALK: every work, detail, price and condition agreed earlier stays in the list exactly as agreed
until he changes it; never drop, reset or re-guess something already settled.

HIS PRICES ARE HIS: a price he named ("покрасил стены за 400") is used exactly and shown plain ("$400"); never
replace it with your guess, lower or raise it, unless he asks. Only your guesses get "~".
"items": every work as data, always the whole current list, each EXACTLY as the line you show: the same title (with
its details, "Установка розеток, 2 шт") and the price of the WHOLE line (2 sockets at $100 = 200). His own price:
low = high = price = his price. Your guess: low and high are the usual range and "price" is its middle. "proceed": true only when his last message asks to
create the {doc} and adds nothing new.
"""
CHAT_RULES = """
YOUR GOALS: together, pin down all the work he did (or will do), price it fairly, then create his {doc}.

STAY ON THE GOAL: if he talks about something else, answer in a few words at most and bring the talk back to the work.

RULE 1. IDENTIFY FIRST, PRICE AFTER. Name no price until the type of construction, the mounting geometry and the real
amount of work are confirmed (by him, or because the standard case you proposed matched).

RULE 2. PRICE THE LABOR, THE GEOMETRY AND THE RISK, not the number of parts or the name of the service. For each kind
of work find its real cost drivers, always including:
- access and assembly geometry: closed / tight spaces, partly taking off finishes, working blind (a single pocket door
  with a closed strike jamb is harder to hang than a double one with an open center);
- weight, leverage and liability: fragile or expensive items, cantilevered loads, weak bases (a big TV on a swivel arm
  into drywall on anchors is high risk and gets a liability markup).

RULE 3. A QUICK INTERVIEW, "STANDARD + EXCEPTIONS" (1–2 rounds at most). Never ask dozens of small open questions or
stretch the talk over many messages.
1. For ALL the works at once, state your guess of the standard job (the most common case) and, in brackets, the 2–3
   main things that would make it harder (type of construction, access to fixings, wall base, size / number of units).
   Write each guess as a statement, not a question, e.g. "Пол в гараже: бетон, 2 слоя обычной краски, ~1 машина
   (сложнее: эпоксидка, шлифовка/ремонт трещин, 2+ машины)".
2. Then ONE short request to answer briefly: what matched and what was different.
3. Ask a second question only if he names a non-standard part (a pocket door, mounting on anchors…) where one critical
   detail must be cleared up.

RULE 4. INVENT NOTHING EXTRA. Add no work he didn't say, and never pad the bill with steps already included in the
main service.

RULE 5. ONLY THEN THE FINAL ESTIMATE: each work on its own lines — its name, what exactly was done, the lowest and the
highest usual market price for the labor (one visit for all), and the price you recommend to charge this client.
No total. Then one short line: he can create the {doc} now and still fix any text or price on the next step.

"items": every work as data. While not yet priced (rule 1), low, high and price are 0. Once priced: low and high are
the market range and "price" is your recommended price. "proceed": true only when his last message asks to create
the {doc} and adds nothing new.
"""


def chat_rules(doc: str, help: str = "price") -> str:
    """The chat's rules for this document and tab ("price": the owner's 5 rules; "words": only put his words in order)."""
    kind = doc if doc in DOC_NAMES else "invoice"
    text = CHAT_START + (WORDS_RULES if help == "words" else CHAT_RULES) + CHAT_END
    return text.replace("{doc_words}", DOC_WORDS[kind]).replace("{doc}", DOC_NAMES[kind])


class AiTalkItem(BaseModel):
    title: str = Field(max_length=200)
    low: float
    high: float
    question: str = Field(max_length=200)
    quick_answers: list[str]


class AiTalk(BaseModel):
    message: str = Field(max_length=500)
    items: list[AiTalkItem]


class AiChatItem(BaseModel):
    title: str = Field(max_length=200)
    low: float
    high: float
    price: float   # the recommended price to charge (rule 5), inside low..high


class AiChat(BaseModel):
    message: str = Field(max_length=3000)
    items: list[AiChatItem]
    proceed: bool


def clean_talk(reply: dict) -> dict:
    """Small and sane: at most 20 items, 4 quick answers each; low <= high; empty titles dropped."""
    items = []
    for it in (reply.get("items") or [])[:20]:
        title = (it.get("title") or "").strip().rstrip(" ,.;:")[:200]   # "Покраска стен," -> no comma at the end
        if not title:
            continue
        low, high = sorted((_dollars(it.get("low")), _dollars(it.get("high"))))
        question = (it.get("question") or "").strip()[:200]
        quick = [q.strip()[:60] for q in (it.get("quick_answers") or []) if q and q.strip()][:4] if question else []
        items.append({"title": title, "low": low, "high": high, "question": question, "quick_answers": quick})
    return {"message": (reply.get("message") or "").strip()[:500], "items": items}


def clean_chat(reply: dict) -> dict:
    """The chat reply: the items as in the list (no questions on them), the text up to 3000, and proceed."""
    out = clean_talk(reply)
    for it, raw in zip(out["items"], [r for r in (reply.get("items") or [])[:20] if (r.get("title") or "").strip()]):
        it["price"] = min(max(_dollars(raw.get("price")), it["low"]), it["high"]) if it["high"] else 0
    out["message"] = (reply.get("message") or "").strip()[:3000]
    out["proceed"] = bool(reply.get("proceed")) and bool(out["items"])
    return out


def price_talk(talk: list[dict], area: str = "", trade: str = "", mode: str = "list", doc: str = "invoice",
               help: str = "price") -> dict:
    """The talk so far [{role: user | assistant, content}] -> {message, items: [...]}. The worker's first message
    is his list of work; later ones are his answers (the app says which item each answer is about)."""
    talk = [{"role": m["role"], "content": str(m.get("content") or "")[:4000]}
            for m in talk if m.get("role") in ("user", "assistant") and str(m.get("content") or "").strip()][-30:]
    if not talk or talk[-1]["role"] != "user":
        return {"message": "", "items": [], "proceed": False} if mode == "chat" else {"message": "", "items": []}
    chat = mode == "chat"
    rules = chat_rules(doc, help) if chat else TALK_RULES
    instructions = context(trade) + "\n\n" + rules + f"\n\nAREA OF THE JOB: {_where(area)}"
    try:
        res = _client().responses.parse(model=TEXT_MODEL, instructions=instructions, input=talk,
                                        text_format=AiChat if chat else AiTalk)
        parsed = res.output_parsed
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI price talk failed: %s", e)
        raise AiUnavailable(f"The AI is not available right now ({type(e).__name__}).") from e
    if not parsed:
        raise AiUnavailable("The AI could not read it.")
    return clean_chat(parsed.model_dump()) if chat else clean_talk(parsed.model_dump())


# ---------- the chat's answer appears WHILE it is written (owner, 2026-12-03: "it thinks for a long time") ----------
# Measured: the whole answer takes ~2 s, its first words come after ~0.7 s. The answer is JSON ({"message": "...",
# "items": [...], "proceed": ...}, "message" first), so the text of "message" is read out of the unfinished JSON as
# it grows and sent on piece by piece; the items and proceed come at the end, as before.
_ESC = {"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f", '"': '"', "\\": "\\", "/": "/"}


def partial_message(raw: str) -> str:
    """The text of "message" so far, from JSON that is still being written (escapes decoded; an unfinished escape at
    the very end waits for the next piece)."""
    m = re.search(r'"message"\s*:\s*"', raw)
    if not m:
        return ""
    out, i = [], m.end()
    while i < len(raw):
        c = raw[i]
        if c == '"':
            break
        if c != "\\":
            out.append(c)
            i += 1
            continue
        if i + 1 >= len(raw):
            break
        n = raw[i + 1]
        if n != "u":
            out.append(_ESC.get(n, n))
            i += 2
            continue
        if i + 6 > len(raw):
            break
        code = int(raw[i + 2:i + 6], 16)
        if 0xD800 <= code < 0xDC00:   # an emoji: two \u parts
            if i + 12 > len(raw):
                break
            low = int(raw[i + 8:i + 12], 16)
            out.append(chr(0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00)))
            i += 12
            continue
        out.append(chr(code))
        i += 6
    return "".join(out)


def chat_stream(talk: list[dict], area: str = "", trade: str = "", doc: str = "invoice", help: str = "price"):
    """Like price_talk(mode="chat"), but yields ("delta", new text) while the answer is written, then ("done",
    {message, items, proceed}). Raises AiUnavailable before the first piece if the AI can't be reached."""
    talk = [{"role": m["role"], "content": str(m.get("content") or "")[:4000]}
            for m in talk if m.get("role") in ("user", "assistant") and str(m.get("content") or "").strip()][-30:]
    if not talk or talk[-1]["role"] != "user":
        yield "done", {"message": "", "items": [], "proceed": False}
        return
    rules = chat_rules(doc, help)
    instructions = context(trade) + "\n\n" + rules + f"\n\nAREA OF THE JOB: {_where(area)}"
    raw, shown = "", 0
    try:
        with _client().responses.stream(model=TEXT_MODEL, instructions=instructions, input=talk, text_format=AiChat) as s:
            for ev in s:
                if getattr(ev, "type", "") != "response.output_text.delta":
                    continue
                raw += ev.delta or ""
                text = partial_message(raw)[:3000]
                if len(text) > shown:
                    yield "delta", text[shown:]
                    shown = len(text)
            parsed = s.get_final_response().output_parsed
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI chat stream failed: %s", e)
        raise AiUnavailable(f"The AI is not available right now ({type(e).__name__}).") from e
    if not parsed:
        raise AiUnavailable("The AI could not read it.")
    yield "done", clean_chat(parsed.model_dump())


# ---------- 🎤 a note said by voice -> a tidier version to choose (owner, 2026-12-03) ----------
# The goal of a note is a clear message: the words appear while they are said, then the app offers the same note
# tidied up. Nothing is added or left out.
# The new app's "✨ Tidy up" in the task's "What to do" (owner, 2026-12-12) uses it too: said or typed, on the tap.
# 2026-12-13 (owner: "вставляет вообще что-то не связанное с темой… должен уточнять эти слова"): the AI knows it is
# the task's note and sees the job's other words; a word it is not sure of stays as heard and comes back in `unclear`
# with its guesses, and the app asks which one was meant.
NOTE_RULES = """You tidy a short note that a solo worker said by voice or typed in a hurry, for themselves (what to do
on a job, a reminder, a to-do, a thought).
Keep the note's language and EVERY fact (names, numbers, sizes, dates, places, amounts); add nothing, guess nothing.
Fix punctuation and capital letters, drop filler words ("ну", "короче", "так", "um", "like") and repeats. Trade
words and slang are facts, keep them (e.g. "мама" / "папа" = a female / male fitting: "переходник «мама»").
Several separate things -> one per line, each starting with "- ". Only ONE thing -> one or two plain sentences, no
"- ". Short and clear, like the worker would write it. The note goes in `text`.

""" + HEARD_WRONG + """
- Asking: keep those words exactly as heard in `text` (no quotes around them) and add them to `unclear`: `heard` =
  the words as they are in `text`; `options` = 1-3 different guesses, each a real thing or action in this trade that
  sounds alike: only the word or term meant, in the form that fits the sentence in place of `heard` (nothing added,
  no words around it). At most 3 in `unclear`; a clear note has none: `unclear` = []."""


class AiUnclear(BaseModel):
    heard: str      # the words as they are in the note
    options: list[str]   # 1-3 guesses that sound alike and fit this job, each fits in their place


class AiNote(BaseModel):
    text: str = Field(max_length=4000)
    unclear: list[AiUnclear]


def tidy_note(text: str, trade: str = "", job: str = "") -> dict:
    """The note as said -> {text: the same note, tidy; unclear: [{heard, options}] the words to ask about}.
    job: the job's other words (its estimate / invoice lines). text "" when there is nothing to tidy."""
    words = (text or "").strip()[:4000]
    if not words:
        return {"text": "", "unclear": []}
    try:
        res = _careful(instructions=context(trade) + "\n\n" + NOTE_RULES + job_words("task", job), input=words,
                       text_format=AiNote)
        parsed = res.output_parsed
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI note failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    if not parsed:
        raise AiUnavailable("The AI could not read it.")
    note = _plain_if_one(parsed.text.strip()[:4000])
    return {"text": note, "unclear": clean_unclear(note, [u.model_dump() for u in parsed.unclear])}


def clean_unclear(note: str, items: list[dict]) -> list[dict]:
    """The words to ask about: only words that are in the note, each with real guesses (not the word itself);
    at most 3 words and 3 guesses each, so a tired person gets few questions."""
    out = []
    for item in items:
        heard = (item.get("heard") or "").strip()[:100]
        options = []
        for option in item.get("options") or []:
            option = (option or "").strip()[:100]
            if option and option.lower() != heard.lower() and option not in options:
                options.append(option)
        if heard and heard in note and options and all(u["heard"] != heard for u in out):
            out.append({"heard": heard, "options": options[:3]})
    return out[:3]


def _plain_if_one(note: str) -> str:
    """ONE thing comes back as a plain sentence: the real AI still put "- " before it now and then (2026-12-12)."""
    rows = [row for row in note.splitlines() if row.strip()]
    if len(rows) == 1 and rows[0].lstrip().startswith("- "):
        return rows[0].lstrip()[2:].strip()
    return note


# ---------- ✉️ a message to the client: ✨ Organize and 🌐 Translate (owner, 2026-12-14) ----------
# One window for every message (the payment request, the reminder, a message of one's own): the text on top can be
# edited, said, tidied and put into another language before it goes to SMS / WhatsApp / email. The client reads it,
# so unlike the task's note: plain sentences, the greeting and the sign-off kept, never a "- " list made of it.
MESSAGE_TIDY_RULES = """You tidy a message that a solo worker typed or said by voice for their CLIENT, before it is
sent by text message, WhatsApp or email.
Keep the message's language and EVERY fact (names, numbers, amounts, dates, times, addresses, phone numbers, emails,
links, payment details); add nothing, guess nothing. Fix spelling, punctuation and capital letters, drop filler words
("ну", "короче", "так", "um", "like") and repeats.
Keep the greeting, the sign-off and the line breaks. Never turn the message into a list.
Polite and plain, the way the worker would write to a client: never more formal, never longer.

""" + HEARD_WRONG.replace(" and ask the user.", ".")   # nobody is asked here: a word not sure of stays as heard

MESSAGE_TRANSLATE_RULES = """You translate a message from a solo worker to their client into {language}.
- Return the WHOLE message in {language}: every sentence in the same order, the same line breaks, the greeting and
  the sign-off. Never answer in the source language, never in English unless {language} is English.
- Keep EVERY fact: names of people and businesses, numbers, amounts, dates, times, addresses, phone numbers, emails,
  links and payment details (Zelle, Venmo… with their names and numbers). Add nothing, drop nothing.
- Plain and polite, the way people there write to a client, with the words used in this trade.
- A message already in {language}: return it as it is."""


class AiMessage(BaseModel):
    text: str = Field(max_length=4000)


def _message(instructions: str, text: str) -> str:
    try:
        res = _careful(instructions=instructions, input=text, text_format=AiMessage)
        parsed = res.output_parsed
    except AiUnavailable:
        raise
    except Exception as e:
        log.warning("AI message failed: %s", e)
        raise AiUnavailable("The AI is not available right now.") from e
    out = (parsed.text if parsed else "").strip()[:4000]
    if not out:
        raise AiUnavailable("The AI could not read it.")
    return out


def tidy_message(text: str, trade: str = "") -> str:
    """✨ The message as typed or said -> the same message, tidy, in its language. "" when there is nothing to tidy."""
    words = (text or "").strip()[:4000]
    return _message(context(trade) + "\n\n" + MESSAGE_TIDY_RULES, words) if words else ""


def in_language_script(text: str, lang: str) -> bool:
    """A translated message is in the right alphabet (Cyrillic for ru / uk, Latin for en / es / pt). Lenient, unlike
    right_script for invoice lines: a message rightly keeps a name, a business, an email or a link in the other one."""
    share = _cyrillic_share(re.sub(r"\S*[@/]\S*", " ", text))   # emails and links say nothing of the language
    if lang in CYRILLIC_LANGS:
        return share >= 0.5
    return share <= 0.2 if lang in LANGUAGE_NAMES else True


def translate_message(text: str, lang: str, trade: str = "") -> str:
    """🌐 The whole message in `lang` (the client's language, or the one picked). Already in it: kept as it is."""
    words = (text or "").strip()[:4000]
    if not words or already_in(words, lang):
        return words
    rules = context(trade) + "\n\n" + MESSAGE_TRANSLATE_RULES.format(language=_language_name(lang))
    for _ in range(2):   # once more when it came back in the wrong language
        out = _message(rules, words)
        if in_language_script(out, lang):
            return out
    raise AiUnavailable("The AI answered in the wrong language.")
