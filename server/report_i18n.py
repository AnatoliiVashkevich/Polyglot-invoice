"""report_i18n.py - the fixed words of the Money report in the 5 app languages (owner, 2026-11-21: "translate the
report into the language we choose"). The user's own words (what was bought, how they paid) are translated by the
AI in money_export.build(); store and client names stay as written. English is the key: a missing word stays English.
Any other language: the AI translates these fixed words once and they are saved in .cache/report_words/<lang>.json.
"""
import json
import logging
import re
from pathlib import Path

log = logging.getLogger("polyglot")

REPORT_I18N: dict[str, dict[str, str]] = {
    "es": {
        "Products sold": "Productos vendidos", "Products: purchase cost": "Productos: costo de compra", "Profit from products": "Ganancia de productos",
        "Money report": "Informe de dinero", "Period": "Período", "{start} to {end}": "{start} a {end}",
        "Payments and expenses": "Pagos y gastos", "Received": "Recibido", "Waiting for money": "Pendiente de cobro",
        "General expenses": "Gastos generales", "Client expenses": "Gastos de clientes", "Expenses": "Gastos",
        "Date": "Fecha", "Type": "Tipo", "Client / Store": "Cliente / Tienda", "Number": "Número",
        "Category / Method": "Categoría / Método", "What": "Qué", "Sales tax": "Impuesto", "Amount": "Importe",
        "Payment": "Pago", "Expense": "Gasto", "Waiting": "Pendiente", "for {name}": "para {name}",
        "due {date}": "vence {date}", " (late)": " (atrasado)", "Late": "Atrasado", "Not late yet": "Aún no atrasado",
        "Payment method not set": "Método de pago no indicado", "{name}: total": "{name}: total",
        "Nothing in this period.": "Nada en este período.",
        "Sales tax collected (owed to the state)": "Impuesto cobrado (se debe al estado)",
        "General business": "Negocio en general", "For clients": "Para clientes", "Profit": "Ganancia",
        "Set aside for taxes ({pct}%)": "Reservar para impuestos ({pct}%)",
        "Waiting for money (all unpaid invoices, any date)": "Pendiente de cobro (todas las facturas sin pagar)",
        "Materials": "Materiales", "Tools": "Herramientas", "Gas and vehicle": "Gasolina y vehículo",
        "Phone and internet": "Teléfono e internet", "Advertising": "Publicidad", "Insurance": "Seguro",
        "Office and supplies": "Oficina y suministros", "Meals": "Comidas", "Other": "Otros",
    },
    "pt": {
        "Products sold": "Produtos vendidos", "Products: purchase cost": "Produtos: custo de compra", "Profit from products": "Lucro com produtos",
        "Money report": "Relatório financeiro", "Period": "Período", "{start} to {end}": "{start} a {end}",
        "Payments and expenses": "Pagamentos e despesas", "Received": "Recebido", "Waiting for money": "A receber",
        "General expenses": "Despesas gerais", "Client expenses": "Despesas de clientes", "Expenses": "Despesas",
        "Date": "Data", "Type": "Tipo", "Client / Store": "Cliente / Loja", "Number": "Número",
        "Category / Method": "Categoria / Forma", "What": "O quê", "Sales tax": "Imposto", "Amount": "Valor",
        "Payment": "Pagamento", "Expense": "Despesa", "Waiting": "A receber", "for {name}": "para {name}",
        "due {date}": "vence {date}", " (late)": " (atrasado)", "Late": "Atrasado", "Not late yet": "Ainda não atrasado",
        "Payment method not set": "Forma de pagamento não informada", "{name}: total": "{name}: total",
        "Nothing in this period.": "Nada neste período.",
        "Sales tax collected (owed to the state)": "Imposto cobrado (devido ao estado)",
        "General business": "Negócio em geral", "For clients": "Para clientes", "Profit": "Lucro",
        "Set aside for taxes ({pct}%)": "Separar para impostos ({pct}%)",
        "Waiting for money (all unpaid invoices, any date)": "A receber (todas as faturas não pagas)",
        "Materials": "Materiais", "Tools": "Ferramentas", "Gas and vehicle": "Combustível e veículo",
        "Phone and internet": "Telefone e internet", "Advertising": "Publicidade", "Insurance": "Seguro",
        "Office and supplies": "Escritório e suprimentos", "Meals": "Refeições", "Other": "Outros",
    },
    "ru": {
        "Products sold": "Продано товаров", "Products: purchase cost": "Товары: закупка", "Profit from products": "Прибыль с товаров",
        "Money report": "Финансовый отчёт", "Period": "Период", "{start} to {end}": "с {start} по {end}",
        "Payments and expenses": "Оплаты и расходы", "Received": "Получено", "Waiting for money": "Ожидается оплата",
        "General expenses": "Общие расходы", "Client expenses": "Расходы по клиентам", "Expenses": "Расходы",
        "Date": "Дата", "Type": "Тип", "Client / Store": "Клиент / Магазин", "Number": "Номер",
        "Category / Method": "Категория / Способ", "What": "Что", "Sales tax": "Налог", "Amount": "Сумма",
        "Payment": "Оплата", "Expense": "Расход", "Waiting": "Ожидается", "for {name}": "для {name}",
        "due {date}": "срок {date}", " (late)": " (просрочено)", "Late": "Просрочено", "Not late yet": "Ещё не просрочено",
        "Payment method not set": "Способ оплаты не указан", "{name}: total": "{name}: итого",
        "Nothing in this period.": "За этот период ничего нет.",
        "Sales tax collected (owed to the state)": "Собранный налог с продаж (принадлежит штату)",
        "General business": "Общие для бизнеса", "For clients": "Для клиентов", "Profit": "Прибыль",
        "Set aside for taxes ({pct}%)": "Отложить на налоги ({pct}%)",
        "Waiting for money (all unpaid invoices, any date)": "Ожидается оплата (все неоплаченные счета)",
        "Materials": "Материалы", "Tools": "Инструменты", "Gas and vehicle": "Бензин и машина",
        "Phone and internet": "Телефон и интернет", "Advertising": "Реклама", "Insurance": "Страховка",
        "Office and supplies": "Офис и расходники", "Meals": "Еда", "Other": "Другое",
    },
    "uk": {
        "Products sold": "Продано товарів", "Products: purchase cost": "Товари: закупівля", "Profit from products": "Прибуток з товарів",
        "Money report": "Фінансовий звіт", "Period": "Період", "{start} to {end}": "з {start} по {end}",
        "Payments and expenses": "Оплати та витрати", "Received": "Отримано", "Waiting for money": "Очікується оплата",
        "General expenses": "Загальні витрати", "Client expenses": "Витрати по клієнтах", "Expenses": "Витрати",
        "Date": "Дата", "Type": "Тип", "Client / Store": "Клієнт / Магазин", "Number": "Номер",
        "Category / Method": "Категорія / Спосіб", "What": "Що", "Sales tax": "Податок", "Amount": "Сума",
        "Payment": "Оплата", "Expense": "Витрата", "Waiting": "Очікується", "for {name}": "для {name}",
        "due {date}": "термін {date}", " (late)": " (прострочено)", "Late": "Прострочено",
        "Not late yet": "Ще не прострочено", "Payment method not set": "Спосіб оплати не вказано",
        "{name}: total": "{name}: разом", "Nothing in this period.": "За цей період нічого немає.",
        "Sales tax collected (owed to the state)": "Зібраний податок з продажу (належить штату)",
        "General business": "Загальні для бізнесу", "For clients": "Для клієнтів", "Profit": "Прибуток",
        "Set aside for taxes ({pct}%)": "Відкласти на податки ({pct}%)",
        "Waiting for money (all unpaid invoices, any date)": "Очікується оплата (усі неоплачені рахунки)",
        "Materials": "Матеріали", "Tools": "Інструменти", "Gas and vehicle": "Пальне та авто",
        "Phone and internet": "Телефон та інтернет", "Advertising": "Реклама", "Insurance": "Страхування",
        "Office and supplies": "Офіс і витратні матеріали", "Meals": "Їжа", "Other": "Інше",
    },
}


ENGLISH_WORDS = sorted(REPORT_I18N["es"])   # every fixed word of the report (the English keys)
CACHE_DIR = Path(__file__).with_name(".cache") / "report_words"


def _placeholders(s: str) -> set[str]:
    return set(re.findall(r"\{\w+\}", s))


def _ai_table(lang: str, trade: str = "") -> dict[str, str]:
    """Any other language (owner, 2026-11-21): the AI translates the fixed words ONCE; they are saved on the server,
    so every later report is instant and uses the same words. Without the AI: English (nothing saved)."""
    path = CACHE_DIR / f"{lang}.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        pass
    import ai
    try:
        done = ai.translate_texts(ENGLISH_WORDS, lang, trade, strict=False)
    except ai.AiUnavailable as e:
        log.warning("report words not translated into %s: %s", lang, e)
        return {}
    # a word that lost its {name} / {date} slot stays English
    table = {en: tr.strip() for en, tr in zip(ENGLISH_WORDS, done) if tr.strip() and _placeholders(tr) == _placeholders(en)}
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(table, ensure_ascii=False, indent=1), encoding="utf-8")
    except OSError as e:
        log.warning("report words not saved: %s", e)
    return table


def words(lang: str, trade: str = ""):
    """A lookup for one language: words("ru")("Profit") -> "Прибыль"; English (or a missing word) stays as is."""
    table = REPORT_I18N.get(lang) if lang in REPORT_I18N or lang == "en" else _ai_table(lang, trade)
    table = table or {}
    return lambda s: table.get(s, s)
