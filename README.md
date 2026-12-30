# Rayt FAMQ — сайт семьи на GTA5RP + общий бэкенд

Сайт уже опубликован:

| Что | Адрес / где лежит |
| --- | --- |
| Сайт | **https://nelakrev22.github.io/rayt-famq/** (GitHub Pages, репозиторий `Nelakrev22/rayt-famq`) |
| Общий бэкенд (API аккаунтов, заявок, статуса, состава, админки, Discord) | **https://rayt-famq-api.criminaliks.workers.dev** (Cloudflare Worker `rayt-famq-api` + KV `RAYT_KV`) |
| Автономный файл для локального просмотра | `../Rayt-FAMQ.html` (в нём `apiBase` пустой — локальный режим) |
| Архив для загрузки на GitHub | `../Rayt-FAMQ-github-pages.zip` |

Локальный файл `rayt-famq/config.js` содержит адрес API, чтобы можно было публиковать сайт повторно тем же способом.
В панели на сайте на вкладке «Данные»
должно быть написано: «Общий режим: сайт подключён к серверу https://rayt-famq-api.criminaliks.workers.dev».

## Как этим пользоваться

- **Наш дискорд** — кнопка в шапке, на главной и ссылка в подвале: `https://discord.gg/WucvqpRgkP`.
- **Регистрация** — кнопка «Войти» в шапке → вкладка «Регистрация». Ровно три поля: логин, игровой ник
  (формат `Имя_Фамилия`, например `Tommy_Rayt`) и пароль (от 6 до 64 символов). Почта не нужна.
- **Заявка** — только для вошедших в аккаунт: до входа в разделе «Заявка» видна кнопка «Зарегистрироваться / Войти».
  Ник в анкете берётся из аккаунта (поле только для чтения), поля анкеты — как раньше (статик, возраст, онлайн, опыт, связь, о себе).
  Один аккаунт может держать одну заявку на рассмотрении; после отказа можно подать новую.
- **Личный кабинет** — клик по нику в шапке: логин, ник, статус заявки, привязка Discord, выход.
  Рядом с игровым ником кнопка **«Изменить»** — ник меняется на сайте (в аккаунте, анкетах и составе семьи) и сразу выставляется на сервере Discord, если он привязан.
- Вход в панель: кнопка «Панель» в шапке → пароль администратора. Он задан секретом `ADMIN_PASSWORD` в Cloudflare;
  сам пароль в файлах проекта не записан — при утере сбросьте ключ `adminHash` в KV (см. ниже) и задайте новый секрет.
- Вкладка «Анкеты» — принять заявку (с выбором роли Босс / Заместитель / Main / Academy) или отклонить.
  Принятый сразу появляется в «Составе семьи» у всех посетителей. Если у игрока привязан Discord — ник на сервере обновляется сразу.
- Вкладка «Состав» — добавить, изменить, удалить участника вручную.
- Вкладка «Данные» — смена пароля, экспорт/импорт JSON, демо-данные, сброс (сброс очищает состав и заявки, аккаунты остаются).
- Стартовый состав: один Босс `Rayt` — переименуйте его в панели «Состав» на свой ник.

## Синхронизация ников в Discord

Когда зарегистрированный на сайте игрок заходит на Discord-сервер, бот меняет его ник на сервере на ник с сайта.

Как это включается (один раз, в Discord Developer Portal — https://discord.com/developers/applications):

1. Создайте приложение → раздел **Bot** → **Reset Token** → скопируйте токен.
   Включите **Server Members Intent** (Privileged Gateway Intents).
2. Раздел **General Information** → скопируйте **Application ID** и **Public Key**.
3. Раздел **OAuth2** → скопируйте **Client ID** и **Client Secret**.
   В **Redirects** добавьте: `https://rayt-famq-api.criminaliks.workers.dev/api/discord/callback`.
4. Раздел **General Information** → **Interactions Endpoint URL**: `https://rayt-famq-api.criminaliks.workers.dev/api/discord/interactions`.
5. Раздел **OAuth2 → URL Generator**: отметьте scopes `bot` и `applications.commands`, права бота —
   `Manage Nicknames` (и базовые View Channels), пригласите бота на свой сервер.
   Роль бота на сервере должна стоять **выше** ролей участников, которым меняется ник.
6. В папке `worker/` задайте секреты (значения не выводятся в лог):
   `npx wrangler secret put DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`,
   `DISCORD_GUILD_ID` (ID сервера: Discord → Настройки сервера → Виджет → ID сервера), при желании `SITE_URL`.
7. Создайте слэш-команду `/sync` в **Bot → Commands** (имя `sync`, описание любое) — участник может вручную обновить ник.

Как только секреты заданы, в личном кабинете на сайте появляется кнопка «Привязать Discord» (вход через Discord, scope `identify`).
После привязки:

- при возврате с Discord воркер сразу пытается выставить ник в гильдии;
- каждые 5 минут (cron) воркер сверяет участников сервера с сайтом: если Discord уже привязан — ставит ник с сайта;
  если не привязан, но username/отображаемое имя/ник на сервере совпадает с ником или логином аккаунта — привязывает автоматически и меняет ник;
- команда `/sync` в Discord меняет ник по запросу;
- при принятии заявки в панели ник тоже обновляется.

Ограничения Discord: нельзя сменить ник владельцу сервера и участникам с ролью выше роли бота; ник на сервере — до 32 символов.

## Как устроено

- `index.html`, `styles.css`, `app.js`, `config.js`, `assets/hero.jpg` — статика GitHub Pages.
- `worker/worker.js` — API для Cloudflare Workers (ES-модуль, без зависимостей), `worker/wrangler.toml` — конфигурация
  (привязка `RAYT_KV` к namespace `47122e8ccb014ef1bd2899c8150c2af6` и cron `*/5 * * * *`).
- Публичные методы: `GET /api/roster`, `POST /api/status`.
- Аккаунты (`Authorization: Bearer <токен сессии s_…>`): `POST /api/auth/register` (login, nick, password),
  `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/nick` (смена игрового ника + синхронизация с Discord),
  `POST /api/applications` (только с токеном; ник берётся из аккаунта).
- Админ-сервис: `POST /api/admin/discord/setup` — проверяет бота и создаёт команду `/sync` на сервере.
- Discord: `GET /api/discord/authorize?token=<сессия>`, `GET /api/discord/callback`, `POST /api/discord/interactions` (Ed25519-подпись), cron-синхронизация.
- Админка (заголовок `Authorization: Bearer <пароль>`): `/api/admin/login`, `/api/admin/data`, `/api/admin/applications/accept|reject`,
  `/api/admin/members` (POST/PUT/DELETE), `/api/admin/password`, `/api/admin/demo`, `/api/admin/reset`, `/api/admin/import`.
- Данные в KV: `members`, `applications` (поля `accountId`, `login`), `counter`, `adminHash`, `accounts` (логин, ник, соль и PBKDF2-хэш пароля, `discordId`),
  `sess:<токен>` (сессия на 30 дней), `oauth:<state>` (одноразовый state для привязки Discord, 10 минут), лимиты `rl:…`.
- Ограничения: проверка полей на сервере, уникальность логина и ника, запрет дублей ника (в составе или на рассмотрении),
  до 8 заявок с одного IP в час, до 10 регистраций и 30 попыток входа с одного IP в час.
- Забыли пароль админки: в Cloudflare → KV `rayt-famq` (id `47122e8c…`) → удалить ключ `adminHash` → пароль вернётся к значению
  секрета `ADMIN_PASSWORD` (или `rayt2026`, если секрет не задан). Если после смены секрета старый пароль продолжает
  подходить — удалите ключ `adminHash` ещё раз: воркер кэширует хэш пароля в KV.

## Обновление сайта

Измените файлы в `rayt-famq/` и загрузите их в репозиторий `Nelakrev22/rayt-famq` (веб-интерфейс GitHub → Add file / Edit,
или через GitHub API). GitHub Pages пересоберётся за минуту-две. Для локального автономного файла:

```powershell
multitool-node --skill websites site.cjs bundle rayt-famq/index.html Rayt-FAMQ.html
multitool-node --skill websites site.cjs check Rayt-FAMQ.html
```

Передеплой бэкенда (если правился `worker/worker.js`): `npx wrangler deploy` в папке `worker/` (нужен вход `wrangler login`).

### Особенности, проверенные на практике

- Секрет `ADMIN_PASSWORD` и переменные из `wrangler.toml` при деплое не затираются (bindings сохраняются).
- При смене секрета старый хэш пароля остаётся в KV (`adminHash`) и имеет приоритет — после смены секрета удалите ключ `adminHash`.
- GitHub Contents API: файлы загружайте текстовыми объектами (PUT contents), а не как git blob через base64 — иначе
  GitHub Pages отдаёт файл как base64-текст. При повторной загрузке через Contents API передавайте `sha` существующего файла.
- GitHub Pages собирается около минуты после коммита; `config.js` кэшируется на 10 минут (`Cache-Control: max-age=600`).
- HTTPS-маршрут нового аккаунта `*.workers.dev` начинает отвечать не сразу (у этого аккаунта — около часа после регистрации поддомена).
- В локальном режиме (пустой `apiBase`) регистрация не работает — форма заявки, как раньше, без входа.
