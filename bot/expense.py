"""Turn a short message like "1500 обед" into an expense for the Snowball site."""
import re
from datetime import timedelta

# keyword -> category name as on the site (DEFAULT_CATS in index.html)
KEYWORDS = {
    "Еда": "еда обед ужин завтрак перекус кофе чай продукт магазин магнум magnum small смолл анвар galmart столов"
           " кафе бургер burger kfc kfс пицц шаурм донер doner суши роллы glovo wolt доставк хлеб молок вода снек"
           " fix price фикс прайс лавк market маркет",
    "Транспорт": "такси taxi яндекс yandex indrive индрайв uber onay онай автобус метро проезд бензин заправк"
                 " поезд билет самокат whoosh jet",
    "Связь и интернет": "связь тариф интернет телефон баланс beeline билайн kcell кселл activ актив tele2 теле2 altel"
                        " izi изи wi-fi вайфай",
    "Учёба": "учеб учёб курс книг канцел тетрад ручк печат ксерок распечат универ колледж репетитор"
             " udemy coursera",
    "Развлечения": "кино игр steam стим playstation подписк spotify спотифай netflix нетфликс ivi кинопоиск"
                   " youtube ютуб бар клуб концерт боулинг квест кальян",
    "Одежда": "одежд кросс обув футболк джинс куртк шапк носк худи zara зара lc waikiki вайкики h&m"
              " sportmaster спортмастер",
    "Накопления": "копилк накоплен депозит отлож сбереж",
}
NUM = re.compile(r"(\d{1,3}(?:[  ]\d{3})+|\d+(?:[.,]\d+)?)\s*(тыс\.?|к|k)?(?![а-яa-z])", re.I)


def parse(text):
    """-> (amount, note, days_ago) or None if the message has no amount."""
    t = text.strip()
    days_ago = 0
    low = t.lower()
    for word, d in (("позавчера", 2), ("вчера", 1), ("сегодня", 0)):
        if re.search(rf"(^|\s){word}(\s|$)", low):
            days_ago = d
            t = re.sub(rf"(?i)(^|\s){word}(?=\s|$)", " ", t)
            break
    t = re.sub(r"(\d)(?=[^\W\d_]|₸)", r"\1 ", t)  # "1990тг" -> "1990 тг", "2,5к" -> "2,5 к"
    spans = []
    for m in NUM.finditer(t):
        v = float(m.group(1).replace(" ", "").replace(" ", "").replace(",", "."))
        if m.group(2):
            v *= 1000
        spans.append((m.start(), m.end(), v))
    if not spans:
        return None
    start, end, amount = max(spans, key=lambda s: s[2])
    if amount <= 0 or amount > 10_000_000:
        return None
    note = (t[:start] + " " + t[end:])
    note = re.sub(r"(?<![^\W\d_])(₸|тг|тенге|tg)(?![^\W\d_])", " ", note, flags=re.I)
    note = re.sub(r"\s+", " ", note).strip(" ,.-—:")
    return round(amount), note[:80], days_ago


def guess_category(note, categories):
    """Pick a category id from the user's categories by keywords; falls back to 'Другое'."""
    low = " " + note.lower().replace("ё", "е") + " "
    by_name = {c["name"].lower().replace("ё", "е"): c for c in categories}
    for name, words in KEYWORDS.items():
        if any(w and w.replace("ё", "е") in low for w in words.split()):
            c = by_name.get(name.lower().replace("ё", "е"))
            if c:
                return c["id"]
    # a category whose own name appears in the note ("спорт 3000" -> "Спорт")
    for c in categories:
        if len(c["name"]) >= 3 and c["name"].lower()[:5] in low:
            return c["id"]
    other = by_name.get("другое") or (categories[-1] if categories else None)
    return other["id"] if other else ""


def date_str(today, days_ago):
    d = today - timedelta(days=days_ago)
    return d.isoformat()
