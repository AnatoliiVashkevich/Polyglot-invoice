"""languages.py - every language a Money report can be made in (owner, 2026-11-21: "let's do any language").

code -> (English name, the language's own name, pdf). pdf = False when the PDF font has no letters for it yet
(Chinese, Arabic, Hindi…): Excel and CSV still work. The 5 app languages have ready word tables (report_i18n.py);
the others get their fixed words translated by the AI once, then saved.
"""

LANGUAGES: dict[str, tuple[str, str, bool]] = {
    "en": ("English", "English", True),
    "es": ("Spanish", "Español", True),
    "pt": ("Portuguese (Brazilian)", "Português", True),
    "ru": ("Russian", "Русский", True),
    "uk": ("Ukrainian", "Українська", True),
    "fr": ("French", "Français", True),
    "de": ("German", "Deutsch", True),
    "it": ("Italian", "Italiano", True),
    "pl": ("Polish", "Polski", True),
    "ro": ("Romanian", "Română", True),
    "nl": ("Dutch", "Nederlands", True),
    "cs": ("Czech", "Čeština", True),
    "sk": ("Slovak", "Slovenčina", True),
    "hu": ("Hungarian", "Magyar", True),
    "hr": ("Croatian", "Hrvatski", True),
    "sr": ("Serbian (Cyrillic)", "Српски", True),
    "bg": ("Bulgarian", "Български", True),
    "mk": ("Macedonian", "Македонски", True),
    "el": ("Greek", "Ελληνικά", True),
    "tr": ("Turkish", "Türkçe", True),
    "sv": ("Swedish", "Svenska", True),
    "no": ("Norwegian", "Norsk", True),
    "da": ("Danish", "Dansk", True),
    "fi": ("Finnish", "Suomi", True),
    "lt": ("Lithuanian", "Lietuvių", True),
    "lv": ("Latvian", "Latviešu", True),
    "et": ("Estonian", "Eesti", True),
    "sq": ("Albanian", "Shqip", True),
    "vi": ("Vietnamese", "Tiếng Việt", True),
    "tl": ("Filipino (Tagalog)", "Filipino", True),
    "ht": ("Haitian Creole", "Kreyòl ayisyen", True),
    "id": ("Indonesian", "Bahasa Indonesia", True),
    "ms": ("Malay", "Bahasa Melayu", True),
    "sw": ("Swahili", "Kiswahili", True),
    "uz": ("Uzbek (Latin)", "Oʻzbek", True),
    "kk": ("Kazakh", "Қазақ", True),
    "az": ("Azerbaijani", "Azərbaycan", True),
    "zh": ("Chinese (Simplified)", "中文", False),
    "ja": ("Japanese", "日本語", False),
    "ko": ("Korean", "한국어", False),
    "ar": ("Arabic", "العربية", False),
    "he": ("Hebrew", "עברית", False),
    "fa": ("Persian", "فارسی", False),
    "hi": ("Hindi", "हिन्दी", False),
    "bn": ("Bengali", "বাংলা", False),
    "pa": ("Punjabi", "ਪੰਜਾਬੀ", False),
    "ur": ("Urdu", "اردو", False),
    "th": ("Thai", "ไทย", False),
    "hy": ("Armenian", "Հայերեն", False),
    "ka": ("Georgian", "ქართული", False),
    "am": ("Amharic", "አማርኛ", False),
}


def name_of(code: str) -> str:
    """'fr' -> 'French' (the AI is told the language by its English name)."""
    return LANGUAGES.get(code, (code,))[0]


def listing() -> list[dict]:
    """For the app's language list: English names A-Z, each with its own name and whether the PDF can be made."""
    return sorted(({"code": c, "name": n, "native": native, "pdf": pdf} for c, (n, native, pdf) in LANGUAGES.items()),
                  key=lambda x: x["name"])
