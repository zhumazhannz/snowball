# Snowball — бюджет и рассрочки студента

Студенческий проект курса Design Thinking (Week 2 · Experiment Design): **The Installment Snowball**.

> How might we help students who pay off several installments at once see their total monthly load as it grows, because each installment feels manageable on its own?

Команда: Zhumazhanov Nurlybek · Bassybek Meiirzhan · Yertai Nurassyl · Zhunussov Aibek

## Что умеет сайт

Один файл `index.html`, работает без сервера. Без входа данные хранятся только в браузере; можно войти через Google — тогда данные синхронизируются между устройствами (Firebase, правила доступа — `firestore.rules`).

- **Обзор** — сколько свободно до конца месяца и сколько можно тратить в день, нагрузка рассрочек, ближайшие платежи.
- **Рассрочки** — список, график нагрузки на 12 месяцев, загрузка **выписки по кредитам Kaspi** (кредиты заполняются сами), напоминания в календарь телефона (`.ics`).
- **Расходы** и **Доходы и бюджет** — учёт трат, лимиты категорий, правило 50/30/20.
- **Проверить покупку** — реальная стоимость рассрочки и вердикт, потянете ли вы её.
- **Анализ выписки** — загрузка PDF-выписки **Kaspi Gold**: категории трат, выводы, траты по дням, перенос в бюджет. Файл читается в браузере и никуда не отправляется.
- **Уроки** — 8 уроков финансовой грамотности с тестами, в каждом — видео с озвучкой.

**Сайт онлайн: https://zhumazhannz.github.io/snowball/**

Локально: просто откройте `index.html` в браузере (для чтения PDF нужен интернет — библиотека pdf.js грузится с CDN).

## Видеоуроки (`lessons-video/`)

Анимированные уроки с озвучкой на [Remotion](https://www.remotion.dev/) в стиле Apple-презентаций.
Озвучка — [edge-tts](https://github.com/rany2/edge-tts) (голос ru-RU-SvetlanaNeural).

```bash
cd lessons-video
npm i                                         # ставит Remotion и локальный Node 22
python -X utf8 scripts/tts.py voice/lesson1.json   # озвучка урока
python -X utf8 scripts/sfx.py                 # звуковые эффекты и фоновая музыка
npm run dev                                   # Remotion Studio
npx remotion render Lesson1 ../videos/lesson1.mp4
```

Тексты озвучки — `voice/lessonN.json`, кадры — `src/lessons.ts`, движок анимации — `src/lib/apple.tsx`.
Плагин Remotion для Claude Code: https://github.com/remotion-dev/claude-code-plugin

## Журнал разработки

Все промпты, планы и решения — в [docs/PROMPTS_AND_PLANS.md](docs/PROMPTS_AND_PLANS.md).
Сценарий пилотного видео — [video-scripts/lesson-01-installment.md](video-scripts/lesson-01-installment.md).
