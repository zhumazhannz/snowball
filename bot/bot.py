"""Snowball Telegram bot: reminds students about installment payments.

The website has no server, so the user links the bot by pasting a code
that the site generates ("SB1:..."): it carries only the installments
(name, monthly amount, payment day, first and last month) and what is
already paid this month.

Run:  BOT_TOKEN=123:abc python bot/bot.py
Only the Python standard library is used.
"""
import base64
import calendar
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("SNOWBALL_DATA", HERE / "data.json"))
TZ = timezone(timedelta(hours=5))  # Kazakhstan, single time zone since 2024
SEND_HOUR = 9
LEADS = {0: "в день платежа", 1: "за 1 день", 3: "за 3 дня"}
MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"]
MONTHS_NOM = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"]


def load_env():
    env = HERE / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            k, _, v = line.partition("=")
            if k.strip() and v.strip() and k.strip() not in os.environ:
                os.environ[k.strip()] = v.strip()


load_env()
TOKEN = os.environ.get("BOT_TOKEN", "")
API = f"https://api.telegram.org/bot{TOKEN}/"


# ---------------- storage ----------------
def load():
    try:
        return json.loads(DATA.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {"chats": {}, "offset": 0}


def store(db):
    tmp = DATA.with_suffix(".tmp")
    tmp.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(DATA)


# ---------------- dates (month index = year*12 + month0, as on the site) ----------------
def now():
    return datetime.now(TZ)


def mi(d):
    return d.year * 12 + d.month - 1


def mkey(m):
    return f"{m // 12}-{m % 12 + 1:02d}"


def due_date(it, m):
    y, mo = m // 12, m % 12 + 1
    return datetime(y, mo, min(it["day"], calendar.monthrange(y, mo)[1]), tzinfo=TZ).date()


def money(n):
    return f"{round(n):,}".replace(",", " ") + " ₸"


def fdate(d):
    return f"{d.day} {MONTHS[d.month - 1]}"


def is_paid(chat, it, m):
    return it["id"] in chat.get("paid", {}).get(mkey(m), [])


def active(it, m):
    return it["start"] <= m <= it["end"]


# ---------------- site code ----------------
def parse_code(text):
    """'SB1:<base64url json>' -> chat data. Raises ValueError with a user-facing message."""
    text = "".join(text.split())
    start = text.find("SB1:")
    if start < 0:
        raise ValueError("no code")
    raw = text[start + 4:]
    try:
        raw += "=" * (-len(raw) % 4)
        obj = json.loads(base64.urlsafe_b64decode(raw).decode("utf-8"))
        items = []
        for row in obj["i"]:
            iid, name, monthly, day, s, e = row
            items.append({"id": str(iid)[:16], "name": str(name)[:60] or "Рассрочка", "monthly": float(monthly),
                          "day": max(1, min(31, int(day))), "start": int(s), "end": int(e)})
        lead = int(obj.get("l", 1))
        paid = {mkey(int(obj["m"])): [str(x) for x in obj.get("p", [])]} if "m" in obj else {}
    except Exception as err:  # noqa: BLE001 - any malformed code gets the same answer
        raise ValueError("bad code") from err
    return {"items": items, "lead": lead if lead in LEADS else 1, "paid": paid}


# ---------------- message texts ----------------
def month_summary(chat, m):
    rows = [it for it in chat["items"] if active(it, m)]
    if not rows:
        return f"В {MONTHS_NOM[m % 12]}е платежей по рассрочкам нет 🎉"
    rows.sort(key=lambda it: it["day"])
    lines, left_sum = [], 0
    for it in rows:
        ok = is_paid(chat, it, m)
        if not ok:
            left_sum += it["monthly"]
        rest = it["end"] - m
        tail = "последний платёж" if rest == 0 else f"потом ещё {rest} мес."
        lines.append(f"{'✅' if ok else '▫️'} {due_date(it, m).day:>2} — {it['name']}: <b>{money(it['monthly'])}</b> · {tail}")
    total = sum(it["monthly"] for it in rows)
    head = f"<b>Платежи за {MONTHS_NOM[m % 12]}</b> · всего {money(total)}"
    foot = "Всё оплачено 👏" if left_sum == 0 else f"Осталось оплатить: <b>{money(left_sum)}</b>"
    return "\n".join([head, "", *lines, "", foot])


def paid_kb(it, m):
    return {"inline_keyboard": [[{"text": "✅ Оплатил", "callback_data": f"paid:{it['id']}:{m}"}]]}


def lead_kb(cur):
    return {"inline_keyboard": [[{"text": ("• " if k == cur else "") + v, "callback_data": f"lead:{k}"} for k, v in LEADS.items()]]}


HELP = (
    "Я напоминаю о платежах по рассрочкам из <b>Snowball</b>.\n\n"
    "<b>Как подключить</b>\n"
    "1. На сайте откройте вкладку «Рассрочки» → «Подключить Telegram».\n"
    "2. Код скопируется сам — вставьте его сюда и отправьте.\n\n"
    "Когда добавите или закроете рассрочку на сайте, просто пришлите новый код.\n\n"
    "/list — платежи этого месяца\n"
    "/when — когда напоминать\n"
    "/stop — удалить мои данные"
)


# ---------------- reminders ----------------
def due_reminders(chat, today):
    """(text, item, month) for every reminder that should go out today."""
    out = []
    lead = chat.get("lead", 1)
    for it in chat["items"]:
        for m in (mi(today) - 1, mi(today), mi(today) + 1):
            if not active(it, m) or is_paid(chat, it, m):
                continue
            d = due_date(it, m)
            delta = (d - today).days
            rest = it["end"] - m
            tail = "Это последний платёж! 🎉" if rest == 0 else f"После него останется {rest} мес."
            amount = f"<b>{money(it['monthly'])}</b> — {it['name']}"
            if lead and delta == lead:
                when = "завтра" if lead == 1 else f"через {lead} дня, {fdate(d)}"
                out.append((f"🔔 Платёж {when}\n{amount}\n{tail}", it, m))
            elif delta == 0:
                out.append((f"💳 Сегодня платёж\n{amount}\n{tail}", it, m))
            elif delta == -1:
                out.append((f"⚠️ Вчера был платёж — он оплачен?\n{amount}\nЕсли нет, оплатите сегодня, чтобы не было пени.", it, m))
    return out


# ---------------- telegram api ----------------
def api(method, **params):
    data = urllib.parse.urlencode({k: json.dumps(v) if isinstance(v, (dict, list)) else v for k, v in params.items()}).encode()
    try:
        with urllib.request.urlopen(API + method, data=data, timeout=40) as r:
            return json.loads(r.read().decode()).get("result")
    except urllib.error.HTTPError as err:
        body = err.read().decode(errors="replace")
        print(f"[api] {method}: {err.code} {body[:200]}", file=sys.stderr)
        if err.code == 403 and "chat_id" in params:  # user blocked the bot
            raise Blocked(str(params["chat_id"])) from err
    except (urllib.error.URLError, TimeoutError, OSError) as err:
        print(f"[api] {method}: {err}", file=sys.stderr)
    return None


class Blocked(Exception):
    pass


def send(chat_id, text, kb=None):
    params = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    if kb:
        params["reply_markup"] = kb
    return api("sendMessage", **params)


# ---------------- handlers ----------------
def handle_message(db, msg):
    cid = str(msg["chat"]["id"])
    text = (msg.get("text") or "").strip()
    chat = db["chats"].get(cid)
    cmd = text.split()[0].split("@")[0].lower() if text.startswith("/") else ""

    if "SB1:" in text:
        try:
            new = parse_code(text)
        except ValueError:
            send(cid, "Код не читается 🤔 Скопируйте его на сайте ещё раз целиком и пришлите сюда.")
            return
        if chat:  # keep payment marks made in the bot
            for k, ids in chat.get("paid", {}).items():
                new["paid"].setdefault(k, [])
                new["paid"][k] = sorted(set(new["paid"][k]) | set(ids))
        new["sent"] = chat.get("sent", {}) if chat else {}
        db["chats"][cid] = new
        n = len([it for it in new["items"] if it["end"] >= mi(now())])
        send(cid, f"Готово ✅ Подключено рассрочек: <b>{n}</b>.\nНапоминаю {LEADS[new['lead']]} в {SEND_HOUR}:00.\n\n" + month_summary(new, mi(now())),
             lead_kb(new["lead"]))
        return
    if cmd in ("/start", "/help"):
        send(cid, ("👋 Привет! " if cmd == "/start" else "") + HELP)
    elif cmd == "/list":
        send(cid, month_summary(chat, mi(now())) if chat else "Сначала пришлите код с сайта Snowball. /help")
    elif cmd == "/when":
        if chat:
            send(cid, "Когда напоминать о платеже?", lead_kb(chat.get("lead", 1)))
        else:
            send(cid, "Сначала пришлите код с сайта Snowball. /help")
    elif cmd == "/stop":
        db["chats"].pop(cid, None)
        send(cid, "Данные удалены, напоминаний больше не будет. Чтобы вернуться — пришлите код с сайта.")
    else:
        send(cid, "Пришлите код с сайта Snowball (он начинается с SB1:) или выберите команду: /list, /when, /stop, /help")


def handle_callback(db, cb):
    cid = str(cb["message"]["chat"]["id"])
    chat = db["chats"].get(cid)
    data = cb.get("data", "")
    note = ""
    if not chat:
        note = "Данных нет — пришлите код с сайта"
    elif data.startswith("paid:"):
        _, iid, m = data.split(":")
        lst = chat.setdefault("paid", {}).setdefault(mkey(int(m)), [])
        if iid not in lst:
            lst.append(iid)
        it = next((x for x in chat["items"] if x["id"] == iid), None)
        note = "Отмечено ✅"
        if it:
            api("editMessageReplyMarkup", chat_id=cid, message_id=cb["message"]["message_id"], reply_markup={"inline_keyboard": []})
            send(cid, f"✅ {it['name']} за {MONTHS_NOM[int(m) % 12]} — оплачено.\nНе забудьте отметить это и на сайте.")
    elif data.startswith("lead:"):
        chat["lead"] = int(data[5:]) if int(data[5:]) in LEADS else 1
        note = f"Буду напоминать {LEADS[chat['lead']]}"
        api("editMessageReplyMarkup", chat_id=cid, message_id=cb["message"]["message_id"], reply_markup=lead_kb(chat["lead"]))
    api("answerCallbackQuery", callback_query_id=cb["id"], text=note)


def run_reminders(db, moment=None):
    moment = moment or now()
    if moment.hour < SEND_HOUR:
        return 0
    today = moment.date()
    sent = 0
    for cid, chat in list(db["chats"].items()):
        done = chat.setdefault("sent", {})
        for text, it, m in due_reminders(chat, today):
            key = f"{it['id']}:{m}:{today.isoformat()}"
            if key in done:
                continue
            try:
                if send(cid, text, paid_kb(it, m)) is not None:
                    done[key] = 1
                    sent += 1
            except Blocked:
                db["chats"].pop(cid, None)
                break
        # forget marks older than 40 days
        cutoff = (today - timedelta(days=40)).isoformat()
        for k in [k for k in done if k.rsplit(":", 1)[-1] < cutoff]:
            del done[k]
    return sent


def main():
    if not TOKEN:
        sys.exit("Нет BOT_TOKEN. Создайте бота у @BotFather и запустите: BOT_TOKEN=... python bot/bot.py")
    db = load()
    me = api("getMe")
    if not me:
        sys.exit("Telegram не принял токен или нет интернета.")
    api("setMyCommands", commands=[
        {"command": "list", "description": "Платежи этого месяца"},
        {"command": "when", "description": "Когда напоминать"},
        {"command": "stop", "description": "Удалить мои данные"},
        {"command": "help", "description": "Как подключить"},
    ])
    print(f"Бот @{me['username']} запущен. Ctrl+C — остановить.")
    while True:
        updates = api("getUpdates", offset=db.get("offset", 0), timeout=30, allowed_updates=["message", "callback_query"]) or []
        for u in updates:
            db["offset"] = u["update_id"] + 1
            try:
                if "message" in u:
                    handle_message(db, u["message"])
                elif "callback_query" in u:
                    handle_callback(db, u["callback_query"])
            except Blocked as b:
                db["chats"].pop(str(b), None)
            except Exception as err:  # noqa: BLE001 - one bad update must not stop the bot
                print(f"[update] {err!r}", file=sys.stderr)
        run_reminders(db)
        store(db)
        if not updates:
            time.sleep(1)


if __name__ == "__main__":
    main()
