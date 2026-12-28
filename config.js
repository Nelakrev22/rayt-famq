// Адрес общего бэкенда (Cloudflare Worker, папка worker/).
// Сайт работает через общий API; данные (заявки, состав, пароль) хранит сервер.
// Чтобы отключить сервер и вернуться к локальному режиму, оставьте строку пустой: apiBase: ''
window.RAYT_CONFIG = {
  apiBase: 'https://rayt-famq-api.criminaliks.workers.dev'
};
