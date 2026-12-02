"""Snowball Telegram bot: payment reminders and expenses in one message.

Two ways to link a chat:
  * Account (preferred): the user signs in on the site with Google and taps
    "Подключить Telegram". The site opens t.me/<bot>?start=<uid>_<token>;
    the bot checks the token in the user's data in Firestore and links the
    chat. Then the bot reads installments from the account, "✅ Оплатил"
    marks the payment on the site, and a message like "1500 обед" adds an
    expense to the site. Needs bot/service-account.json (see README).
  * Code (without an account): the site generates "SB1:..." with the
    installments only, the user pastes it into the chat. Reminders only.

Run:  python bot/bot.py   (token in bot/.env: BOT_TOKEN=...)
"""
import base64
import calendar
import json
import os
import random

import string
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from expense import date_str, guess_category, parse as parse_expense

HERE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("SNOWBALL_DATA", HERE / "data.json"))
TZ = timezone(timedelta(hours=5))  # Kazakhstan, single time zone since 2024
SEND_HOUR = 9
LEADS = {0: "в день платежа", 1: "за 1 день", 3: "за 3 дня"}
MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"]
MONTHS_NOM = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"]
SITE = "https://zhumazhannz.github.io/snowball/"
CLOUD = None  # cloud.Cloud when bot/service-account.json is present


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


def uid8():
    return "".join(random.choices(string.ascii_lowercase + string.digits, k=8))


# ---------------- site data -> the shape the reminder code uses ----------------
def view_of(state):
    items = [{"id": str(it["id"]), "name": it.get("name") or "Рассрочка", "monthly": float(it.get("monthly") or 0),
              "day": max(1, min(31, int(it.get("day") or 1))), "start": int(it["startM"]), "end": int(it["endM"])}
             for it in state.get("installments", []) if "startM" in it and "endM" in it]
    lead = int(state.get("remindLead") or 1)
    return {"items": items, "paid": state.get("paid", {}), "lead": lead if lead in LEADS else 1}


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


def exp_kb(eid):
    return {"inline_keyboard": [[{"text": "🏷 Другая категория", "callback_data": f"cm:{eid}"},
                                 {"text": "↩️ Отменить", "callback_data": f"u:{eid}"}]]}


def cats_kb(eid, cats):
    rows, row = [], []
    for c in cats[:12]:
        row.append({"text": c["name"], "callback_data": f"c:{eid}:{c['id']}"})
        if len(row) == 2:
            rows.append(row)
            row = []
    if row:
        rows.append(row)
    return {"inline_keyboard": rows}


HOWTO_EXP = (
    "<b>Записать трату</b> — просто напишите сумму и что купили:\n"
    "<code>1500 обед</code> · <code>3000 такси</code> · <code>2,5к продукты</code> · <code>вчера 1200 кофе</code>\n"
    "Категорию я подберу сам, трата сразу появится на сайте."
)
HELP = (
    "Я помогаю с <b>Snowball</b>: напоминаю о платежах по рассрочкам и записываю траты.\n\n"
    "<b>Как подключить</b>\n"
    f"Откройте сайт {SITE}, войдите через Google и нажмите «Подключить Telegram» во вкладке «Рассрочки». Всё.\n\n"
    + HOWTO_EXP + "\n\n"
    "/list — платежи этого месяца\n"
    "/when — когда напоминать\n"
    "/stop — отключить бота"
)
NOT_LINKED = ("Чтобы записывать траты, подключите бота к аккаунту: откройте сайт "
              f"{SITE}, войдите через Google и нажмите «Подключить Telegram» во вкладке «Рассрочки».")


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
class Blocked(Exception):
    pass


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


def send(chat_id, text, kb=None):
    params = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    if kb:
        params["reply_markup"] = kb
    return api("sendMessage", **params)


def edit(chat_id, message_id, text, kb=None):
    params = {"chat_id": chat_id, "message_id": message_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    params["reply_markup"] = kb or {"inline_keyboard": []}
    return api("editMessageText", **params)


# ---------------- account (cloud) helpers ----------------
def cloud_fail(cid, err):
    print(f"[cloud] {err!r}", file=sys.stderr)
    send(cid, "Не получилось связаться с сайтом 😕 Попробуйте ещё раз через минуту.")


def link_chat(db, cid, payload, who):
    if not CLOUD:
        send(cid, "Подключение через аккаунт пока не настроено. " + HELP)
        return
    uid, _, token = payload.rpartition("_")
    if not uid or not token:
        send(cid, "👋 Привет! " + HELP)
        return

    def apply(state):
        tg = state.get("tg") or {}
        if tg.get("token") != token or tg.get("exp", 0) < time.time() * 1000:
            return False
        state["tg"] = {"linked": True, "name": who, "at": int(time.time() * 1000)}
        return True

    try:
        ok, state = CLOUD.change(uid, apply)
    except Exception as err:  # noqa: BLE001
        print(f"[link] {err!r}", file=sys.stderr)
        ok, state = False, None
    if not ok:
        send(cid, "Ссылка устарела или уже использована. Нажмите «Подключить Telegram» на сайте ещё раз.")
        return
    for other, ch in list(db["chats"].items()):  # one chat per account
        if ch.get("uid") == uid and other != cid:
            db["chats"].pop(other)
    db["chats"][cid] = {"uid": uid, "sent": db["chats"].get(cid, {}).get("sent", {})}
    v = view_of(state)
    send(cid, "Готово ✅ Telegram подключён к вашему аккаунту Snowball.\n\n" + HOWTO_EXP + "\n\n"
         f"О платежах напомню {LEADS[v['lead']]} в {SEND_HOUR}:00.\n\n" + month_summary(v, mi(now())))


def add_expense(cid, chat, text):
    p = parse_expense(text)
    if not p:
        return False
    amount, note, days_ago = p
    today = now().date()

    def apply(state):
        cats = state.get("categories", [])
        cat = guess_category(note, cats)
        e = {"id": uid8(), "amount": amount, "cat": cat, "date": date_str(today, days_ago), "note": note}
        state.setdefault("expenses", []).append(e)
        name = next((c["name"] for c in cats if c["id"] == cat), "Другое")
        return e, name

    try:
        (e, cname), _ = CLOUD.change(chat["uid"], apply)
    except Exception as err:  # noqa: BLE001
        cloud_fail(cid, err)
        return True
    when = {0: "сегодня", 1: "вчера", 2: "позавчера"}[days_ago]
    send(cid, f"✅ <b>{money(amount)}</b> · {cname}" + (f" · {note}" if note else "") + f" · {when}", exp_kb(e["id"]))
    return True


# ---------------- handlers ----------------
def handle_message(db, msg):
    cid = str(msg["chat"]["id"])
    text = (msg.get("text") or "").strip()
    chat = db["chats"].get(cid)
    cmd = text.split()[0].split("@")[0].lower() if text.startswith("/") else ""
    linked = bool(chat and chat.get("uid") and CLOUD)

    if cmd == "/start" and len(text.split()) > 1:
        frm = msg.get("from", {})
        link_chat(db, cid, text.split()[1], frm.get("first_name") or frm.get("username") or "Telegram")
        return
    if "SB1:" in text:
        try:
            new = parse_code(text)
        except ValueError:
            send(cid, "Код не читается 🤔 Скопируйте его на сайте ещё раз целиком и пришлите сюда.")
            return
        if chat and not chat.get("uid"):  # keep payment marks made in the bot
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
    elif cmd in ("/list", "/when"):
        if linked:
            try:
                state, _ = CLOUD.load(chat["uid"])
            except Exception as err:  # noqa: BLE001
                cloud_fail(cid, err)
                return
            v = view_of(state or {})
        elif chat:
            v = chat
        else:
            send(cid, NOT_LINKED)
            return
        if cmd == "/list":
            send(cid, month_summary(v, mi(now())))
        else:
            send(cid, "Когда напоминать о платеже?", lead_kb(v.get("lead", 1)))
    elif cmd == "/stop":
        if linked:
            try:
                CLOUD.change(chat["uid"], lambda st: st.pop("tg", None))
            except Exception as err:  # noqa: BLE001
                print(f"[stop] {err!r}", file=sys.stderr)
        db["chats"].pop(cid, None)
        send(cid, "Бот отключён, напоминаний больше не будет. Подключить снова — кнопкой на сайте.")
    elif linked and add_expense(cid, chat, text):
        pass
    elif parse_expense(text):
        send(cid, NOT_LINKED)
    else:
        send(cid, (HOWTO_EXP if linked else NOT_LINKED) + "\n\nКоманды: /list, /when, /stop, /help")


def handle_callback(db, cb):
    cid = str(cb["message"]["chat"]["id"])
    mid = cb["message"]["message_id"]
    chat = db["chats"].get(cid)
    data = cb.get("data", "")
    note = ""
    linked = bool(chat and chat.get("uid") and CLOUD)
    try:
        if not chat:
            note = "Бот не подключён — нажмите «Подключить Telegram» на сайте"
        elif data.startswith("paid:"):
            _, iid, m = data.split(":")
            m = int(m)
            if linked:
                def mark(state):
                    lst = state.setdefault("paid", {}).setdefault(mkey(m), [])
                    if iid not in lst:
                        lst.append(iid)
                    return next((x.get("name") for x in state.get("installments", []) if str(x["id"]) == iid), None)
                name, _ = CLOUD.change(chat["uid"], mark)
            else:
                lst = chat.setdefault("paid", {}).setdefault(mkey(m), [])
                if iid not in lst:
                    lst.append(iid)
                name = next((x["name"] for x in chat["items"] if x["id"] == iid), None)
            note = "Отмечено ✅"
            api("editMessageReplyMarkup", chat_id=cid, message_id=mid, reply_markup={"inline_keyboard": []})
            if name:
                send(cid, f"✅ {name} за {MONTHS_NOM[m % 12]} — оплачено." + ("\nНа сайте тоже отмечено." if linked else "\nНе забудьте отметить это и на сайте."))
        elif data.startswith("lead:"):
            k = int(data[5:]) if int(data[5:]) in LEADS else 1
            if linked:
                CLOUD.change(chat["uid"], lambda st: st.__setitem__("remindLead", str(k)))
            else:
                chat["lead"] = k
            note = f"Буду напоминать {LEADS[k]}"
            api("editMessageReplyMarkup", chat_id=cid, message_id=mid, reply_markup=lead_kb(k))
        elif linked and data.startswith("cm:"):
            state, _ = CLOUD.load(chat["uid"])
            api("editMessageReplyMarkup", chat_id=cid, message_id=mid, reply_markup=cats_kb(data[3:], (state or {}).get("categories", [])))
        elif linked and data.startswith("c:"):
            _, eid, cat = data.split(":")

            def set_cat(state):
                e = next((x for x in state.get("expenses", []) if x["id"] == eid), None)
                if not e:
                    return None
                e["cat"] = cat
                c = next((c["name"] for c in state.get("categories", []) if c["id"] == cat), "Другое")
                return e, c
            res, _ = CLOUD.change(chat["uid"], set_cat)
            if res:
                e, cname = res
                edit(cid, mid, f"✅ <b>{money(e['amount'])}</b> · {cname}" + (f" · {e['note']}" if e.get("note") else ""), exp_kb(eid))
                note = f"Категория: {cname}"
            else:
                note = "Эту трату уже удалили"
        elif linked and data.startswith("u:"):
            eid = data[2:]

            def undo(state):
                before = len(state.get("expenses", []))
                state["expenses"] = [x for x in state.get("expenses", []) if x["id"] != eid]
                return before != len(state["expenses"])
            removed, _ = CLOUD.change(chat["uid"], undo)
            edit(cid, mid, "↩️ Трата отменена" if removed else "Эту трату уже удалили")
            note = "Отменено" if removed else ""
    except Blocked:
        raise
    except Exception as err:  # noqa: BLE001
        print(f"[callback] {err!r}", file=sys.stderr)
        note = "Не получилось — попробуйте ещё раз"
    api("answerCallbackQuery", callback_query_id=cb["id"], text=note)


def run_reminders(db, moment=None):
    moment = moment or now()
    if moment.hour < SEND_HOUR:
        return 0
    today = moment.date()
    sent = 0
    for cid, chat in list(db["chats"].items()):
        if chat.get("uid"):
            if not CLOUD or chat.get("checked") == today.isoformat():
                continue
            try:
                state, _ = CLOUD.load(chat["uid"])
            except Exception as err:  # noqa: BLE001 - try again on the next loop
                print(f"[reminders] {err!r}", file=sys.stderr)
                continue
            view = view_of(state or {})
        else:
            view = chat
        done = chat.setdefault("sent", {})
        try:
            for text, it, m in due_reminders(view, today):
                key = f"{it['id']}:{m}:{today.isoformat()}"
                if key in done:
                    continue
                if send(cid, text, paid_kb(it, m)) is not None:
                    done[key] = 1
                    sent += 1
        except Blocked:
            db["chats"].pop(cid, None)
            continue
        if chat.get("uid"):
            chat["checked"] = today.isoformat()
        cutoff = (today - timedelta(days=40)).isoformat()
        for k in [k for k in done if k.rsplit(":", 1)[-1] < cutoff]:
            del done[k]
    return sent


def main():
    global CLOUD
    if not TOKEN:
        sys.exit("Нет BOT_TOKEN. Создайте бота у @BotFather и впишите токен в bot/.env")
    from cloud import try_cloud
    CLOUD = try_cloud()
    db = load()
    me = api("getMe")
    if not me:
        sys.exit("Telegram не принял токен или нет интернета.")
    api("setMyCommands", commands=[
        {"command": "list", "description": "Платежи этого месяца"},
        {"command": "when", "description": "Когда напоминать"},
        {"command": "stop", "description": "Отключить бота"},
        {"command": "help", "description": "Как пользоваться"},
    ])
    print(f"Бот @{me['username']} запущен. Аккаунты Snowball: {'подключены' if CLOUD else 'нет service-account.json — только коды'}. Ctrl+C — остановить.")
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
