"""tidy.py - "the client's info could be tidier" (owner, 2026-12-03): before an invoice is made, the app suggests fixes
to the client's name, phone, email and address and shows "was -> becomes"; nothing changes without his yes.

No AI here: plain rules for the name / phone / email, and the US Census Bureau's free address checker (no key, no
cost) for the full official address with the ZIP code. An address the checker can't find is NOT guessed: the app
then says "check the address".
"""
import json
import logging
import re
import urllib.parse
import urllib.request

log = logging.getLogger("polyglot")

CENSUS_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
UPPER_WORDS = {"N", "S", "E", "W", "NE", "NW", "SE", "SW", "PO", "US", "FL", "NY", "CA", "TX", "II", "III", "IV"}


def _cap(word: str) -> str:
    if word.upper() in UPPER_WORDS:
        return word.upper()
    if re.fullmatch(r"\d+[A-Za-z]{2}", word):   # 1st, 22nd, 3rd
        return word.lower()
    return word[:1].upper() + word[1:].lower()


def tidy_name(name: str) -> str:
    """"anna smith" / "ANNA SMITH" -> "Anna Smith"; a name already in mixed case is left as typed (McDonald, DeLuca)."""
    n = " ".join((name or "").split())
    if not n or (n != n.lower() and n != n.upper()):
        return n
    return " ".join("-".join(_cap(p) for p in w.split("-")) for w in n.split(" "))


def tidy_phone(phone: str) -> str:
    """A US number -> "(561) 555-0101" (a leading 1 is dropped); anything else is left as typed."""
    p = (phone or "").strip()
    digits = re.sub(r"\D", "", p)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    if len(digits) != 10 or not re.fullmatch(r"[\d\s().+\-]+", p):
        return p
    return f"({digits[:3]}) {digits[3:6]}-{digits[6:]}"


def tidy_email(email: str) -> str:
    return (email or "").strip().lower()


def format_census(matched: str) -> str:
    """The checker's "123 MAIN ST, BOCA RATON, FL, 33431" -> "123 Main St, Boca Raton, FL 33431"."""
    parts = [p.strip() for p in (matched or "").split(",") if p.strip()]
    if len(parts) < 4:
        return " ".join(_cap(w) for w in (matched or "").split())
    *street_city, state, zip_code = parts
    city = street_city[-1]
    street = ", ".join(street_city[:-1])
    nice = lambda s: " ".join(_cap(w) for w in s.split())
    return f"{nice(street)}, {nice(city)}, {state.upper()} {zip_code}"


def census_lookup(address: str, timeout: float = 6.0) -> str | None:
    """The official full address for a typed one, or None (not found / the checker is down)."""
    if not (address or "").strip():
        return None
    q = urllib.parse.urlencode({"address": address.strip()[:300], "benchmark": "Public_AR_Current", "format": "json"})
    try:
        with urllib.request.urlopen(f"{CENSUS_URL}?{q}", timeout=timeout) as r:
            data = json.loads(r.read().decode("utf-8"))
        matches = data.get("result", {}).get("addressMatches") or []
        return format_census(matches[0]["matchedAddress"]) if matches else None
    except Exception as e:   # the checker is slow or down: no suggestion, nothing guessed
        log.warning("address check failed: %s", e)
        return None


def suggestions(client: dict, lookup=None) -> dict:
    """{fixes: [{field, before, after}], address_checked: bool} — only fields that would really change."""
    lookup = lookup or census_lookup
    fixes = []
    for field, fn in (("name", tidy_name), ("phone", tidy_phone), ("email", tidy_email)):
        before = client.get(field) or ""
        after = fn(before)
        if after and after != before:
            fixes.append({"field": field, "before": before, "after": after})
    address = (client.get("address") or "").strip()
    found = lookup(address) if address else None
    if found and found != address:   # fuller, or only nicer letters
        fixes.append({"field": "address", "before": client.get("address") or "", "after": found})
    return {"fixes": fixes, "address_checked": bool(found) or not address}
