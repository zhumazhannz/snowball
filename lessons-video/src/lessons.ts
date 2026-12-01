import { LessonSpec } from "./lib/apple";

// Each beat appears when its cue word is spoken ("word#1" = second occurrence).
export const LESSONS: LessonSpec[] = [
  { n: 1, title: "Рассрочка, кредит и «0%»", scenes: [
    { id: "hook", beats: [
      { t: "title", text: "0-0-12", size: 260 },
      { t: "title", at: "звучит", text: "Бесплатные деньги?", grad: true },
      { t: "title", at: "но", text: "Всегда ли?", size: 170 },
    ] },
    { id: "compare", beats: [
      { t: "vs", at: "рассрочка", left: { label: "Рассрочка", value: "Цена частями", tone: "good" }, right: { label: "Кредит", value: "Деньги под %", tone: "bad", at: "кредит" } },
      { t: "title", at: "возвращаете", text: "Вернёте больше, чем взяли", grad: true, size: 112 },
    ] },
    { id: "price", beats: [
      { t: "title", at: "но", text: "Комиссия прячется в цене", size: 112 },
      { t: "icon", at: "смотрите", icon: "📱", text: "Телефон" },
      { t: "vs", at: "сто", left: { label: "Сразу", value: 180000, tone: "good" }, right: { label: "12 × 16 000 ₸", value: 192000, tone: "bad", at: "это" } },
      { t: "num", at: "двенадцать#1", prefix: "+", value: 12000, label: "≈ 7% — реальная цена рассрочки", tone: "bad" },
    ] },
    { id: "questions", beats: [
      { t: "list", title: "3 вопроса перед покупкой", items: [
        { text: "Сколько я заплачу всего?", at: "сколько" },
        { text: "Есть ли дешевле сразу?", at: "есть" },
        { text: "Потяну ли все рассрочки вместе?", at: "потяну" },
      ] },
    ] },
    { id: "outro", beats: [
      { t: "title", text: "Маленький платёж ≠ дешёвая покупка", size: 104 },
      { t: "title", at: "сравнивайте", text: "Сравнивайте итоговую сумму", grad: true },
      { t: "cta", at: "а", text: "«Проверить покупку»" },
    ] },
  ] },

  { n: 2, title: "Снежный ком", scenes: [
    { id: "pile", beats: [
      { t: "pile", items: [
        { label: "Ноутбук", amount: 5000, at: "ноутбук" },
        { label: "Телефон", amount: 4000, at: "телефон" },
        { label: "Курсы", amount: 3000, at: "курсы" },
        { label: "Кроссовки", amount: 2500, at: "кроссовки" },
        { label: "Наушники", amount: 3500, at: "наушники" },
      ], total: { at: "вместе", label: "каждый месяц" } },
    ] },
    { id: "why", beats: [
      { t: "title", text: "Оцениваем по одной", size: 140 },
      { t: "title", at: "платим", text: "Платим за все сразу", grad: true, size: 140 },
      { t: "icon", at: "приложение", icon: "📱", text: "Общую сумму не видно" },
    ] },
    { id: "rule", beats: [
      { t: "meter", title: "Платежи по долгам / доход", stops: [
        { value: 15, at: "комфортно", label: "Комфортно" },
        { value: 25, at: "осторожно", label: "Осторожно" },
        { value: 42, at: "больше", label: "Снежный ком" },
      ] },
    ] },
    { id: "how", beats: [
      { t: "list", title: "Как не скатиться", items: [
        { text: "Все рассрочки в одном списке", at: "держите" },
        { text: "Смотрите на общую сумму", at: "смотрите" },
        { text: "Одна закрылась — одна новая", at: "правило" },
      ] },
    ] },
    { id: "debts", beats: [
      { t: "title", text: "Долгов уже много?", size: 150 },
      { t: "vs", at: "снежного", left: { label: "Снежный ком", value: "Сначала маленький", tone: "good" }, right: { label: "Лавина", value: "Сначала дорогой", tone: "accent", at: "лавины" } },
    ] },
    { id: "outro", beats: [
      { t: "title", text: "Опасна не большая покупка", size: 116 },
      { t: "title", at: "много", text: "а много маленьких", grad: true, size: 150 },
      { t: "cta", at: "посчитайте", text: "«Рассрочки»", sub: "посчитайте свою нагрузку" },
    ] },
  ] },

  { n: 3, title: "Если пропустить платёж", scenes: [
    { id: "hook", beats: [
      { t: "icon", icon: "⏰", text: "Один забытый платёж" },
      { t: "title", at: "стоить", text: "Стоит дороже, чем кажется", grad: true, size: 120 },
    ] },
    { id: "what", beats: [
      { t: "title", text: "Что будет при просрочке?", size: 120 },
      { t: "list", at: "сначала", title: "Последствия", tone: "bad", items: [
        { text: "Штраф или пеня", at: "штраф" },
        { text: "Запись в кредитной истории", at: "запись" },
        { text: "Коллекторы и суд", at: "коллекторы" },
      ] },
    ] },
    { id: "history", beats: [
      { t: "title", text: "Историю видят все банки", grad: true, size: 130 },
      { t: "vs", at: "девятнадцать", left: { label: "19 лет", value: "Просрочка", tone: "bad" }, right: { label: "27 лет", value: "Нет ипотеки", tone: "bad", at: "ипотеку" } },
    ] },
    { id: "help", beats: [
      { t: "title", text: "Не успеваете заплатить?", size: 130 },
      { t: "icon", at: "напишите", icon: "✉️", text: "Напишите в банк заранее", sub: "спросите про отсрочку" },
      { t: "warn", at: "никогда", text: "Не закрывайте долг микрозаймом" },
    ] },
    { id: "outro", beats: [
      { t: "num", value: 0, count: false, label: "стоит напоминание в календаре", tone: "good" },
      { t: "cta", at: "поставьте", text: "🔔 Напоминания", sub: "вкладка «Рассрочки»" },
    ] },
  ] },

  { n: 4, title: "Бюджет за 15 минут", scenes: [
    { id: "hook", beats: [
      { t: "title", text: "Бюджет — не таблица", size: 150 },
      { t: "title", at: "сколько", text: "Сколько можно потратить сегодня?", grad: true, size: 120 },
    ] },
    { id: "steps", beats: [
      { t: "list", title: "4 шага", items: [
        { text: "Посчитайте доходы", at: "посчитайте" },
        { text: "Вычтите обязательные платежи", at: "вычтите" },
        { text: "Распределите остаток", at: "распределите" },
        { text: "Сверяйтесь раз в неделю", at: "неделю" },
      ] },
    ] },
    { id: "rule", beats: [
      { t: "title", text: "50 / 30 / 20", grad: true, size: 230 },
      { t: "bars", at: "половина", title: "Куда делить остаток", bars: [
        { label: "Нужное", value: 50, at: "половина" },
        { label: "Желания", value: 30, at: "тридцать#1" },
        { label: "Накопления", value: 20, at: "двадцать#1" },
      ] },
    ] },
    { id: "daily", beats: [
      { t: "vs", at: "осталось", left: { label: "Осталось", value: 45000 }, right: { label: "До стипендии", value: "15 дней", at: "пятнадцать" } },
      { t: "num", at: "значит", value: 3000, suffix: " ₸ / день", label: "можно тратить", tone: "good" },
    ] },
    { id: "outro", beats: [
      { t: "title", text: "Простой бюджет работает", grad: true, size: 130 },
      { t: "cta", at: "составьте", text: "«Доходы и бюджет»", sub: "составьте свой за 15 минут" },
    ] },
  ] },

  { n: 5, title: "Подушка безопасности", scenes: [
    { id: "hook", beats: [
      { t: "icon", icon: "📱", text: "Разбился телефон" },
      { t: "icon", at: "задержали", icon: "🎓", text: "Задержали стипендию" },
      { t: "icon", at: "заболели", icon: "🤒", text: "Заболели" },
      { t: "title", at: "без", text: "→ новый долг", grad: true, size: 170 },
    ] },
    { id: "goal", beats: [
      { t: "title", text: "Подушка безопасности", grad: true, size: 140 },
      { t: "vs", at: "первая", left: { label: "Цель 1", value: "1 месяц", tone: "good" }, right: { label: "Цель 2", value: "3 месяца", tone: "accent", at: "потом" } },
    ] },
    { id: "payfirst", beats: [
      { t: "title", text: "Заплатите сначала себе", grad: true, size: 140 },
      { t: "title", at: "откладывайте", text: "Откладывайте в день, когда пришли деньги", size: 104 },
      { t: "num", at: "конце#1", value: 0, count: false, label: "обычно остаётся в конце месяца", tone: "bad" },
    ] },
    { id: "deposit", beats: [
      { t: "title", text: "Депозит, а не наличные", size: 130, sub: "на деньги начисляются проценты" },
      { t: "vs", at: "например", left: { label: "Вложите за 3 года", value: 360000 }, right: { label: "Станет", value: 431000, tone: "good", at: "четыреста" } },
      { t: "num", at: "семидесяти", prefix: "+", value: 71000, label: "заработали проценты", tone: "good" },
    ] },
    { id: "outro", beats: [
      { t: "title", text: "Мало. Но регулярно.", grad: true, size: 160 },
      { t: "cta", at: "добавьте", text: "«Накопления»", sub: "добавьте в бюджет" },
    ] },
  ] },

  { n: 6, title: "Ставки и правило 72", scenes: [
    { id: "hook", beats: [
      { t: "title", text: "В рекламе — одна ставка", size: 124 },
      { t: "title", at: "платите", text: "платите — по другой", grad: true, size: 150 },
    ] },
    { id: "types", beats: [
      { t: "title", text: "Номинальная", eyebrow: "ставка из рекламы", size: 160 },
      { t: "title", at: "уже", text: "Проценты на проценты", size: 130 },
      { t: "title", at: "эффективная", text: "Эффективная = ГЭСВ", grad: true, size: 140, sub: "учитывает начисления и комиссии" },
    ] },
    { id: "example", beats: [
      { t: "formula", text: "(1 + 0,24 / 12)¹² − 1", sub: "24% годовых, начисление каждый месяц" },
      { t: "vs", at: "эффективная", left: { label: "Номинальная", value: "24%" }, right: { label: "Эффективная", value: "26,8%", tone: "bad", at: "шесть" } },
    ] },
    { id: "rule72", beats: [
      { t: "formula", text: "72 ÷ ставка", sub: "= лет, чтобы сумма удвоилась" },
      { t: "vs", at: "депозит", left: { label: "Депозит 12%", value: "×2 за 6 лет", tone: "good" }, right: { label: "Долг 36%", value: "×2 за 2 года", tone: "bad", at: "долг" } },
    ] },
    { id: "outro", beats: [
      { t: "vs", left: { label: "Накопления", value: "За вас", tone: "good" }, right: { label: "Долги", value: "Против вас", tone: "bad", at: "долгах" } },
      { t: "title", at: "сравнивая", text: "Сравнивайте ГЭСВ", grad: true, size: 160 },
    ] },
  ] },

  { n: 7, title: "Мошенники", scenes: [
    { id: "hook", beats: [
      { t: "title", text: "Студенты — цель мошенников", size: 116 },
      { t: "title", at: "три", text: "3 схемы", grad: true, size: 230 },
    ] },
    { id: "call", beats: [
      { t: "icon", icon: "📞", text: "Звонок «из банка»" },
      { t: "list", at: "служба", title: "Красные флаги", tone: "bad", items: [
        { text: "«Служба безопасности»", at: "служба" },
        { text: "«Безопасный счёт»", at: "безопасный" },
        { text: "«Продиктуйте код из SMS»", at: "продиктуйте" },
      ] },
      { t: "warn", at: "банк", text: "Банк никогда не просит коды" },
    ] },
    { id: "drop", beats: [
      { t: "icon", icon: "💳", text: "«Лёгкий заработок»" },
      { t: "title", at: "предлагают", text: "Переводы через вашу карту", size: 120 },
      { t: "warn", at: "дропперство", text: "Дропперство", sub: "отвечать будете вы" },
    ] },
    { id: "links", beats: [
      { t: "icon", icon: "🔗", text: "Фейковые ссылки" },
      { t: "title", at: "страница", text: "Похоже на банк. Адрес — другой.", grad: true, size: 116 },
    ] },
    { id: "action", beats: [
      { t: "list", title: "Если это случилось", items: [
        { text: "Заблокируйте карту", at: "заблокируйте" },
        { text: "Позвоните в банк", at: "позвоните" },
        { text: "Заявление в полицию · 102", at: "напишите" },
      ] },
    ] },
    { id: "outro", beats: [
      { t: "title", text: "Никому не говорите коды", grad: true, size: 136 },
      { t: "title", at: "ни", text: "Ни за какие деньги.", size: 150 },
    ] },
  ] },

  { n: 8, title: "Импульсивные покупки", scenes: [
    { id: "hook", beats: [
      { t: "title", text: "Купи сейчас — плати потом", size: 124 },
      { t: "title", at: "верните", text: "Верните себе паузу", grad: true, size: 150 },
    ] },
    { id: "rule24", beats: [
      { t: "num", value: 24, suffix: " часа", label: "правило паузы", tone: "accent" },
      { t: "icon", at: "захотелось", icon: "🤍", text: "В избранное — и ждите" },
      { t: "title", at: "часто", text: "Желание часто проходит само", grad: true, size: 116 },
    ] },
    { id: "hours", beats: [
      { t: "title", text: "Цена в часах работы", grad: true, size: 140 },
      { t: "vs", at: "полторы", left: { label: "Подработка", value: "1 500 ₸ / час" }, right: { label: "Кроссовки", value: 45000, tone: "bad", at: "кроссовки" } },
      { t: "num", at: "тридцать", value: 30, suffix: " часов", label: "почти неделя работы", tone: "bad" },
    ] },
    { id: "friction", beats: [
      { t: "list", title: "Уберите лёгкость", items: [
        { text: "Удалите сохранённую карту", at: "удалите" },
        { text: "Отключите уведомления о скидках", at: "отключите" },
      ] },
    ] },
    { id: "outro", beats: [
      { t: "title", text: "Купил бы я это сегодня — целиком?", size: 108 },
      { t: "title", at: "пауза", text: "Пауза — самая дешёвая экономия", grad: true, size: 116 },
    ] },
  ] },
];
