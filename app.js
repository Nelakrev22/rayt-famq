(function () {
  'use strict';

  var CONFIG = window.RAYT_CONFIG || {};
  var API_BASE = String(CONFIG.apiBase || '').trim().replace(/\/+$/, '');
  var REMOTE = API_BASE.length > 0;
  var STORAGE_KEY = 'rayt_famq_v1';

  var ROLES = [
    { id: 'boss', name: 'Босс', accent: '#ff3d6e', tag: 'Лидер', desc: 'Глава семьи: держит стратегию, ведёт переговоры и говорит финальное слово в любом споре.' },
    { id: 'deputy', name: 'Заместитель', accent: '#b072ff', tag: 'Штаб', desc: 'Правая рука босса: ведёт набор, разбирает конфликты и замещает лидера, когда его нет в сети.' },
    { id: 'main', name: 'Main', accent: '#9dff3c', tag: 'Костяк', desc: 'Основной состав семьи: капты, войны, фарм. На Main держится всё, что происходит в городе.' },
    { id: 'academy', name: 'Academy', accent: '#32e3ff', tag: 'Старт', desc: 'Академия: новички на испытательном сроке. Учатся у Main, вникают в правила и растут до основы.' }
  ];

  var STATUS_LABEL = {
    pending: 'На рассмотрении',
    accepted: 'Принята',
    rejected: 'Отклонена'
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function nl2br(value) {
    return esc(value).replace(/\r?\n/g, '<br>');
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function formatDate(iso) {
    if (!iso) return '';
    var parts = String(iso).slice(0, 10).split('-');
    if (parts.length !== 3) return String(iso);
    return parts[2] + '.' + parts[1] + '.' + parts[0];
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return formatDate(iso);
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function roleById(id) {
    for (var i = 0; i < ROLES.length; i++) if (ROLES[i].id === id) return ROLES[i];
    return ROLES[ROLES.length - 1];
  }

  function initials(nick) {
    var parts = String(nick || '?').split(/[\s_\-]+/).filter(Boolean);
    var text = parts.length > 1 ? parts[0].charAt(0) + parts[1].charAt(0) : parts[0].slice(0, 2);
    return text.toUpperCase();
  }

  function normalizeCode(raw) {
    var c = String(raw == null ? '' : raw).trim().toUpperCase().replace(/\s+/g, '');
    if (/^\d+$/.test(c)) c = 'RF-' + c.padStart(4, '0');
    var m = /^RF-?(\d+)$/.exec(c);
    if (m) c = 'RF-' + m[1].padStart(4, '0');
    return /^RF-\d{4,}$/.test(c) ? c : '';
  }

  /* ── Локальное хранилище (режим без сервера) ─────────── */

  var storageAvailable = true;

  function defaultState() {
    return {
      password: 'rayt2026',
      counter: 0,
      members: [
        { id: uid(), nick: 'Rayt', role: 'boss', statik: '', since: '2026-12-28' }
      ],
      applications: []
    };
  }

  function normalizeState(raw) {
    var base = defaultState();
    var data = raw && typeof raw === 'object' ? raw : {};
    var out = {
      password: typeof data.password === 'string' && data.password.length >= 4 ? data.password : base.password,
      counter: typeof data.counter === 'number' && data.counter >= 0 ? Math.floor(data.counter) : 0,
      members: [],
      applications: []
    };
    (Array.isArray(data.members) ? data.members : []).forEach(function (m) {
      if (!m || typeof m !== 'object' || !m.nick) return;
      out.members.push({
        id: typeof m.id === 'string' && m.id ? m.id : uid(),
        nick: String(m.nick).slice(0, 40),
        role: ROLES.some(function (r) { return r.id === m.role; }) ? m.role : 'academy',
        statik: m.statik ? String(m.statik).slice(0, 12) : '',
        since: typeof m.since === 'string' ? m.since.slice(0, 10) : todayISO()
      });
    });
    (Array.isArray(data.applications) ? data.applications : []).forEach(function (a) {
      if (!a || typeof a !== 'object' || !a.code) return;
      out.applications.push({
        id: typeof a.id === 'string' && a.id ? a.id : uid(),
        code: String(a.code).slice(0, 12),
        nick: String(a.nick || '').slice(0, 40),
        statik: String(a.statik || '').slice(0, 12),
        age: String(a.age || '').slice(0, 4),
        hours: String(a.hours || '').slice(0, 4),
        experience: String(a.experience || '').slice(0, 60),
        families: String(a.families || '').slice(0, 140),
        contact: String(a.contact || '').slice(0, 80),
        about: String(a.about || '').slice(0, 800),
        createdAt: a.createdAt || new Date().toISOString(),
        status: STATUS_LABEL[a.status] ? a.status : 'pending',
        role: a.role && ROLES.some(function (r) { return r.id === a.role; }) ? a.role : null,
        decidedAt: a.decidedAt || null
      });
    });
    out.counter = Math.max(out.counter, out.applications.length);
    return out;
  }

  function readStore() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return normalizeState(parsed);
    } catch (e) {
      storageAvailable = false;
    }
    return null;
  }

  function saveLocal() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageAvailable = true;
    } catch (e) {
      storageAvailable = false;
    }
  }

  /* ── Состояние ───────────────────────────────────────── */

  var state = REMOTE
    ? { password: '', counter: 0, members: [], applications: [], pending: 0 }
    : (readStore() || defaultState());

  function pendingFromApps() {
    return state.applications.filter(function (a) { return a.status === 'pending'; }).length;
  }

  function pendingCount() {
    return REMOTE ? (state.pending || 0) : pendingFromApps();
  }

  /* ── Сетевой слой (общий бэкенд) ─────────────────────── */

  function apiRequest(method, path, body, password) {
    var headers = { 'Accept': 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (password) headers['Authorization'] = 'Bearer ' + password;
    return fetch(API_BASE + path, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data && data.error ? data.error : 'Ошибка сервера (' + res.status + ')');
          err.status = res.status;
          err.data = data || {};
          throw err;
        }
        return data;
      });
    }, function () {
      var err = new Error('Сервер недоступен. Проверь подключение к интернету и попробуй ещё раз.');
      err.status = 0;
      err.data = {};
      throw err;
    });
  }

  function applyRemoteData(data) {
    if (Array.isArray(data.members)) state.members = data.members;
    if (Array.isArray(data.applications)) state.applications = data.applications;
    if (typeof data.counter === 'number') state.counter = data.counter;
    state.pending = pendingFromApps();
    renderAll();
  }

  function refreshPublic() {
    return apiRequest('GET', '/api/roster').then(function (data) {
      state.members = Array.isArray(data.members) ? data.members : [];
      state.pending = typeof data.pending === 'number' ? data.pending : pendingFromApps();
      renderAll();
    }, function () {
      renderAll();
      toast('Не удалось загрузить состав с сервера. Проверь подключение и обнови страницу.');
    });
  }

  /* ── Тосты ───────────────────────────────────────────── */

  function toast(message) {
    var host = $('#toasts');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    host.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3400);
  }

  /* ── Публичные блоки страницы ────────────────────────── */

  function renderTicker() {
    var track = $('#ticker-track');
    if (!track) return;
    var items = ['Rayt FAMQ', 'Набор открыт', 'Подай заявку', 'Свой район — свои правила', 'GTA5RP'];
    var html = '';
    for (var i = 0; i < 2; i++) {
      items.forEach(function (item, idx) {
        html += '<span>' + (idx % 2 ? '<em>' + esc(item) + '</em>' : esc(item)) + ' ★</span>';
      });
    }
    track.innerHTML = html;
  }

  function renderStats() {
    $('#stat-members').textContent = String(state.members.length);
    $('#stat-pending').textContent = String(pendingCount());
  }

  function renderRoles() {
    var host = $('#roles-grid');
    if (!host) return;
    host.innerHTML = ROLES.map(function (role) {
      var count = state.members.filter(function (m) { return m.role === role.id; }).length;
      return '' +
        '<article class="role-card" style="--accent:' + role.accent + '">' +
          '<div class="role-card__top">' +
            '<h3 class="role-card__name">' + esc(role.name) + '</h3>' +
            '<span class="role-card__count">' + count + ' в составе</span>' +
          '</div>' +
          '<span class="role-card__tag">' + esc(role.tag) + '</span>' +
          '<p class="role-card__desc">' + esc(role.desc) + '</p>' +
        '</article>';
    }).join('');
  }

  var rosterFilter = 'all';
  var rosterQuery = '';

  function memberCard(member) {
    var role = roleById(member.role);
    var meta = [];
    if (member.statik) meta.push('<span>статик <b>' + esc(member.statik) + '</b></span>');
    if (member.since) meta.push('<span>в семье с ' + esc(formatDate(member.since)) + '</span>');
    var avatar = String(member.avatar || '');
    var avatarHtml = avatar
      ? '<img class="member__avatar-img" src="' + esc(avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">'
      : '';
    return '' +
      '<article class="member' + (avatar ? ' member--photo' : '') + '" style="--accent:' + role.accent + '">' +
        '<div class="member__avatar" aria-hidden="true"><span>' + esc(initials(member.nick)) + '</span>' + avatarHtml + '</div>' +
        '<div class="member__info">' +
          '<h4 class="member__nick">' + esc(member.nick) + '</h4>' +
          '<p class="member__meta"><b>' + esc(role.name) + '</b>' + meta.join('') + '</p>' +
        '</div>' +
      '</article>';
  }

  function renderRoster() {
    var host = $('#roster-groups');
    if (!host) return;
    var q = String(rosterQuery || '').trim().toLowerCase();
    var filtering = rosterFilter !== 'all' || q.length > 0;
    var html = ROLES.map(function (role) {
      if (rosterFilter !== 'all' && rosterFilter !== role.id) return '';
      var list = state.members.filter(function (m) {
        if (m.role !== role.id) return false;
        if (!q) return true;
        return String(m.nick || '').toLowerCase().indexOf(q) >= 0 || String(m.statik || '').toLowerCase().indexOf(q) >= 0;
      });
      if (filtering && !list.length) return '';
      var body = list.length
        ? '<div class="roster-grid">' + list.map(memberCard).join('') + '</div>'
        : '<p class="roster-empty">Пока никого. <a href="#apply">Подай заявку</a> — и это место может занять твой ник.</p>';
      return '' +
        '<section class="roster-group" style="--accent:' + role.accent + '" aria-label="Роль: ' + esc(role.name) + '">' +
          '<div class="roster-group__head">' +
            '<span class="roster-group__bar" aria-hidden="true"></span>' +
            '<h3 class="roster-group__name">' + esc(role.name) + '</h3>' +
            '<span class="roster-group__meta">' + list.length + ' чел.</span>' +
          '</div>' +
          body +
        '</section>';
    }).join('');
    if (!html && filtering) html = '<p class="roster-empty">Никого не нашли — попробуй другой запрос или сбрось фильтр.</p>';
    host.innerHTML = html;
  }

  (function bindRosterTools() {
    var filterHost = $('#roster-filter');
    if (filterHost) {
      filterHost.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-roster-filter]');
        if (!chip) return;
        rosterFilter = chip.getAttribute('data-roster-filter') || 'all';
        $$('[data-roster-filter]', filterHost).forEach(function (c) {
          var active = c === chip;
          c.classList.toggle('is-active', active);
          c.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderRoster();
      });
    }
    var search = $('#roster-search');
    if (search) {
      search.addEventListener('input', function () {
        rosterQuery = search.value || '';
        renderRoster();
      });
    }
  })();

  /* ── Новости и события (публичные блоки) ─────────────── */

  var newsList = [];
  var eventsList = [];
  var eventsBusy = {};
  var discordChannels = [];

  function renderNews() {
    var host = $('#news-list');
    if (!host) return;
    if (!newsList.length) {
      host.innerHTML = '<p class="news-empty">Новостей пока нет. Как только босс или заместитель опубликует объявление — оно появится здесь.</p>';
      return;
    }
    host.innerHTML = newsList.slice(0, 8).map(function (n) {
      return '<article class="news-card">' +
        '<div class="news-card__head"><h3>' + esc(n.title) + '</h3><time>' + esc(formatDateTime(n.createdAt)) + '</time></div>' +
        '<p>' + nl2br(n.text) + '</p>' +
        (n.author ? '<p class="news-card__author">— ' + esc(n.author) + '</p>' : '') +
      '</article>';
    }).join('');
  }

  function refreshNews() {
    if (!REMOTE) { renderNews(); return; }
    apiRequest('GET', '/api/news').then(function (data) {
      newsList = Array.isArray(data.news) ? data.news : [];
      renderNews();
    }, function () {
      renderNews();
    });
  }

  function renderEvents() {
    var host = $('#events-list');
    if (!host) return;
    if (!eventsList.length) {
      host.innerHTML = '<p class="events-empty">Ближайших событий пока нет. Как только появится запись — она сразу появится здесь.</p>';
      return;
    }
    var isAdmin = REMOTE && typeof canOpenAdminMenu === 'function' && canOpenAdminMenu();
    host.innerHTML = eventsList.map(function (ev) {
      var cap = Number(ev.capacity) || 0;
      var count = Number(ev.count) || 0;
      var pct = cap ? Math.min(100, Math.round(count / cap * 100)) : 0;
      var names = (ev.participants || []).map(function (p) {
        return '<span class="event__tag">' + esc(p.name) + '</span>';
      }).join('');
      var canJoin = !ev.closed && (!cap || count < cap);
      var foot = '';
      if (REMOTE) {
        if (ev.joined) {
          foot = '<button class="btn btn--danger btn--sm" type="button" data-event-leave="' + esc(ev.id) + '"' + (eventsBusy[ev.id] ? ' disabled' : '') + '>Покинуть</button>';
        } else if (ev.closed) {
          foot = '<span class="event__closed">Запись закрыта</span>';
        } else {
          foot = '<button class="btn btn--primary btn--sm" type="button" data-event-join="' + esc(ev.id) + '"' + (canJoin && !eventsBusy[ev.id] ? '' : ' disabled') + '>' + (cap && count >= cap ? 'Мест нет' : 'Присоединиться') + '</button>';
        }
      }
      var adminFoot = isAdmin
        ? '<button class="btn btn--danger btn--sm event__admin-del" type="button" data-event-delete="' + esc(ev.id) + '"' + (eventsBusy[ev.id] ? ' disabled' : '') + ' title="Удалить событие с сайта и из Discord">Удалить событие</button>'
        : '';
      var footHtml = (foot || adminFoot) ? '<div class="event-card__foot">' + foot + adminFoot + '</div>' : '';
      return '<article class="event-card' + (ev.closed ? ' event-card--closed' : '') + '">' +
        '<div class="event-card__head"><h3>' + (ev.closed ? '🔒 ' : '📋 ') + esc(ev.title) + '</h3><time>' + esc(formatDateTime(ev.createdAt)) + '</time></div>' +
        (ev.description ? '<p class="event-card__desc">' + nl2br(ev.description) + '</p>' : '') +
        '<p class="event-card__count">Участники: <b>' + count + (cap ? ' / ' + cap : '') + '</b>' + (ev.closed ? ' · запись закрыта' : '') + '</p>' +
        (cap ? '<div class="event-card__bar"><span style="width:' + pct + '%"></span></div>' : '') +
        (names ? '<div class="event__tags">' + names + '</div>' : '<p class="event-card__none">Пока никто не записался — будь первым.</p>') +
        footHtml +
      '</article>';
    }).join('');
  }

  function refreshEvents() {
    if (!REMOTE) { renderEvents(); return; }
    var headers = { 'Accept': 'application/json' };
    if (auth.token) headers['Authorization'] = 'Bearer ' + auth.token;
    fetch(API_BASE + '/api/events', { headers: headers }).then(function (res) {
      return res.json().catch(function () { return {}; });
    }).then(function (data) {
      eventsList = Array.isArray(data.events) ? data.events : [];
      renderEvents();
    }, function () {
      renderEvents();
    });
  }

  (function bindEventsUi() {
    var host = $('#events-list');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var delBtn = e.target.closest('[data-event-delete]');
      if (delBtn) {
        var did = delBtn.getAttribute('data-event-delete');
        if (!REMOTE) { toast('Удаление событий работает на сайте с сервером'); return; }
        if (!auth.user) { openAuth('login'); return; }
        if (!canOpenAdminMenu()) { toast('Удалять события могут только босс и заместитель'); return; }
        var evToDel = eventsList.filter(function (x) { return x.id === did; })[0];
        if (!window.confirm('Удалить событие' + (evToDel ? ' «' + evToDel.title + '»' : '') + '?\nОно исчезнет с сайта и из Discord (если было опубликовано там).')) return;
        if (eventsBusy[did]) return;
        eventsBusy[did] = true;
        renderEvents();
        apiRequest('POST', '/api/admin/events/delete', { id: did }, auth.token).then(function (res) {
          eventsBusy[did] = false;
          eventsList = eventsList.filter(function (x) { return x.id !== did; });
          renderEvents();
          toast('Событие удалено' + (res && res.discordDeleted ? ' (и из Discord)' : ''));
        }, function (err) {
          eventsBusy[did] = false;
          renderEvents();
          var msg = (err && err.message) || 'Не удалось удалить событие';
          if (err && err.status === 401) { saveAuthToken(''); applyUser(null); openAuth('login'); msg = 'Сессия закончилась — войди в аккаунт заново'; }
          toast(msg);
        });
        return;
      }
      var joinBtn = e.target.closest('[data-event-join]');
      var leaveBtn = e.target.closest('[data-event-leave]');
      var btn = joinBtn || leaveBtn;
      if (!btn) return;
      var action = joinBtn ? 'join' : 'leave';
      var id = btn.getAttribute(joinBtn ? 'data-event-join' : 'data-event-leave');
      if (!REMOTE) { toast('Запись на события работает на сайте с сервером'); return; }
      if (!auth.user) { openAuth('login'); toast('Войди в аккаунт, чтобы записаться на событие'); return; }
      if (!discordLinked(auth.user)) {
        openAuth('account');
        toast('Чтобы записаться на событие, привяжи Discord в личном кабинете');
        return;
      }
      if (eventsBusy[id]) return;
      eventsBusy[id] = true;
      renderEvents();
      apiRequest('POST', '/api/events/' + action, { id: id }, auth.token).then(function (res) {
        eventsBusy[id] = false;
        if (res && res.event) {
          eventsList = eventsList.map(function (ev) { return ev.id === res.event.id ? res.event : ev; });
        }
        renderEvents();
        if (action === 'join') toast('Ты записан(а) на событие' + (res && res.event ? ' «' + res.event.title + '»' : ''));
        else toast('Ты покинул(а) запись');
      }, function (err) {
        eventsBusy[id] = false;
        if (err && err.status === 401) { saveAuthToken(''); applyUser(null); openAuth('login'); }
        toast((err && err.message) || 'Не удалось обновить запись');
        refreshEvents();
      });
    });
  })();

  /* ── Вкладки в шапке: «Регистрация на ВС» и «Состав семьи» ── */

  var eventsView = false;
  var rosterView = false;

  function syncViewTabs() {
    document.body.classList.toggle('events-view', eventsView);
    document.body.classList.toggle('roster-view', rosterView);
    $$('[data-events-tab]').forEach(function (t) {
      t.classList.toggle('is-active', eventsView);
      t.setAttribute('aria-selected', eventsView ? 'true' : 'false');
    });
    $$('[data-roster-tab]').forEach(function (t) {
      t.classList.toggle('is-active', rosterView);
      t.setAttribute('aria-selected', rosterView ? 'true' : 'false');
    });
  }

  function updateViewHash(hash) {
    try { window.history.replaceState(null, '', hash || (window.location.pathname + window.location.search)); } catch (e) {}
  }

  function setEventsView(open, opts) {
    open = !!open;
    opts = opts || {};
    if (eventsView === open) {
      syncViewTabs();
      if (open && window.scrollTo) window.scrollTo(0, 0);
      return;
    }
    eventsView = open;
    if (open) rosterView = false;
    syncViewTabs();
    if (window.scrollTo) window.scrollTo(0, 0);
    if (open) {
      refreshEvents();
      updateViewHash('#events');
    } else {
      updateViewHash(opts.hash);
    }
  }

  function setRosterView(open, opts) {
    open = !!open;
    opts = opts || {};
    if (rosterView === open) {
      syncViewTabs();
      if (open && window.scrollTo) window.scrollTo(0, 0);
      return;
    }
    rosterView = open;
    if (open) eventsView = false;
    syncViewTabs();
    if (window.scrollTo) window.scrollTo(0, 0);
    if (open) {
      renderRoster();
      updateViewHash('#roster');
    } else {
      updateViewHash(opts.hash);
    }
  }

  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    var tab = e.target.closest('[data-events-tab]');
    if (tab) {
      e.preventDefault();
      setEventsView(!eventsView);
      return;
    }
    var rosterTab = e.target.closest('[data-roster-tab]');
    if (rosterTab) {
      e.preventDefault();
      setRosterView(!rosterView);
      return;
    }
    var back = e.target.closest('[data-events-back]');
    if (back) {
      e.preventDefault();
      setEventsView(false);
      return;
    }
    var rosterBack = e.target.closest('[data-roster-back]');
    if (rosterBack) {
      e.preventDefault();
      setRosterView(false);
      return;
    }
    if (eventsView || rosterView) {
      var homeLink = e.target.closest('a.brand, a[href="#home"]');
      if (homeLink) {
        e.preventDefault();
        if (eventsView) setEventsView(false, { hash: '#home' });
        else setRosterView(false, { hash: '#home' });
        return;
      }
      var jump = e.target.closest('a[href^="#"]');
      if (jump) {
        var target = jump.getAttribute('href');
        if (target && target.length > 1) {
          e.preventDefault();
          if (eventsView) setEventsView(false, { hash: target });
          else setRosterView(false, { hash: target });
          var el = null;
          try { el = document.querySelector(target); } catch (err) { el = null; }
          if (el && el.scrollIntoView) window.setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
        }
      }
      return;
    }
    var rosterLink = e.target.closest('a[href="#roster"]');
    if (rosterLink) {
      e.preventDefault();
      setRosterView(true);
    }
  });

  function renderAll() {
    renderStats();
    renderRoles();
    renderRoster();
    if (typeof renderAdmin === 'function') renderAdmin();
    if (typeof updateAdminMenuAccess === 'function') updateAdminMenuAccess();
  }

  /* ── Форма заявки ────────────────────────────────────── */

  var form = $('#apply-form');

  /* ── Аккаунт: регистрация, вход, личный кабинет ──────── */

  var AUTH_KEY = 'rayt_famq_auth';
  var auth = { token: '', user: null };
  var applyView = 'auto';
  var authModal = $('#auth-modal');
  var DISCORD_INVITE = 'https://discord.gg/WucvqpRgkP';
  var pendingDiscord = false;

  function discordLinked(user) {
    return !!(user && user.discord && user.discord.linked);
  }

  function updateDiscordLinks() {
    $$('[data-discord-link]').forEach(function (a) {
      if (!REMOTE) {
        a.setAttribute('href', DISCORD_INVITE);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        a.removeAttribute('aria-disabled');
        a.classList.remove('is-locked');
        return;
      }
      if (discordLinked(auth.user)) {
        a.setAttribute('href', DISCORD_INVITE);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        a.removeAttribute('aria-disabled');
        a.classList.remove('is-locked');
        a.setAttribute('title', 'Открыть наш Discord-сервер');
      } else {
        a.setAttribute('href', '#');
        a.removeAttribute('target');
        a.removeAttribute('rel');
        a.setAttribute('aria-disabled', 'true');
        a.classList.add('is-locked');
        a.setAttribute('title', auth.user ? 'Сначала привяжи Discord в личном кабинете' : 'Войди в аккаунт и привяжи Discord, чтобы открыть сервер');
      }
    });
  }

  function openDiscordInvite() {
    if (!REMOTE) {
      window.open(DISCORD_INVITE, '_blank', 'noopener');
      return;
    }
    if (!auth.user) {
      pendingDiscord = true;
      openAuth('login');
      return;
    }
    if (!discordLinked(auth.user)) {
      openAuth('account');
      toast('Чтобы открыть наш Discord, сначала привяжи его в личном кабинете');
      return;
    }
    window.location.href = DISCORD_INVITE;
  }

  function readAuthToken() {
    try {
      var raw = window.localStorage.getItem(AUTH_KEY);
      if (!raw) return '';
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed.token === 'string' ? parsed.token : '';
    } catch (e) { return ''; }
  }

  function saveAuthToken(token) {
    auth.token = token || '';
    try {
      if (auth.token) window.localStorage.setItem(AUTH_KEY, JSON.stringify({ token: auth.token }));
      else window.localStorage.removeItem(AUTH_KEY);
    } catch (e) { /* localStorage недоступен — сессия живёт до перезагрузки */ }
  }

  function authRequest(method, path, body) {
    return apiRequest(method, path, body, auth.token);
  }

  function renderUserBox() {
    var box = $('#user-box');
    if (!box) return;
    if (!REMOTE) { box.innerHTML = ''; return; }
    if (auth.user) {
      box.innerHTML = '<button class="user-chip" type="button" data-open-account title="Личный кабинет: ' + esc(auth.user.login) + '">' +
        '<span class="user-chip__avatar" aria-hidden="true">' + esc(initials(auth.user.nick)) + '</span>' +
        '<span class="user-chip__nick">' + esc(auth.user.nick) + '</span>' +
      '</button>';
    } else {
      box.innerHTML = '<button class="btn btn--ghost" type="button" data-open-auth="login">Войти</button>';
    }
  }

  function renderApplyState() {
    var locked = $('#apply-locked');
    var stateBox = $('#apply-state');
    var success = $('#apply-success');
    if (!form || !locked || !stateBox || !success) return;

    if (applyView === 'success') {
      form.hidden = true; locked.hidden = true; stateBox.hidden = true; success.hidden = false;
      return;
    }
    success.hidden = true;

    if (!REMOTE) {
      locked.hidden = true; stateBox.hidden = true; form.hidden = false;
      var localNick = $('#f-nick');
      if (localNick) localNick.readOnly = false;
      return;
    }

    if (!auth.user) {
      locked.hidden = false; stateBox.hidden = true; form.hidden = true;
      return;
    }
    locked.hidden = true;

    if (auth.user.member) {
      stateBox.hidden = false; form.hidden = true;
      stateBox.innerHTML = '<div class="apply-state__icon" aria-hidden="true">★</div>' +
        '<h3>Ты уже в составе семьи</h3>' +
        '<p>Игровой ник <b>' + esc(auth.user.nick) + '</b> есть в составе Rayt FAMQ — заявка не нужна.</p>' +
        '<p class="apply-state__hint">Роль и данные в составе меняет босс или заместитель.</p>';
      return;
    }

    var app = auth.user.application;
    if (app && app.status === 'pending') {
      stateBox.hidden = false; form.hidden = true;
      stateBox.innerHTML = '<div class="apply-state__icon" aria-hidden="true">⏳</div>' +
        '<h3>Заявка на рассмотрении</h3>' +
        '<p>Твоя заявка <b>' + esc(app.code) + '</b> (' + esc(auth.user.nick) + ') уже у босса и заместителя. Решение появится здесь, как только её рассмотрят.</p>' +
        '<div class="apply-state__actions"><button class="btn btn--outline btn--sm" type="button" data-refresh-me>Обновить статус</button></div>';
      return;
    }

    stateBox.hidden = true; form.hidden = false;
    var nickInput = $('#f-nick');
    if (nickInput) {
      nickInput.value = auth.user.nick;
      nickInput.readOnly = true;
    }
    var note = $('#apply-form-note');
    if (note) {
      if (app && app.status === 'rejected') {
        note.textContent = 'Прошлая заявка ' + app.code + ' отклонена — можно подать новую.';
        note.hidden = false;
      } else {
        note.textContent = '';
        note.hidden = true;
      }
    }
  }

  function applyUser(user) {
    auth.user = user || null;
    renderUserBox();
    renderApplyState();
    renderAccount();
    updateDiscordLinks();
    if (typeof updateAdminMenuAccess === 'function') updateAdminMenuAccess();
    if (typeof refreshEvents === 'function') refreshEvents();
  }

  // Админ-меню видят только аккаунты, чей игровой ник стоит в составе с ролью «Босс» или «Заместитель».
  function canOpenAdminMenu() {
    if (!REMOTE) return true;
    if (!auth.user) return false;
    var nick = String(auth.user.nick || '').toLowerCase();
    if (!nick) return false;
    return state.members.some(function (m) {
      return String(m.nick || '').toLowerCase() === nick && (m.role === 'boss' || m.role === 'deputy');
    });
  }

  function updateAdminMenuAccess() {
    var allowed = canOpenAdminMenu();
    $$('[data-open-admin]').forEach(function (el) { el.hidden = !allowed; });
    if (!allowed && typeof resetAdminMenuState === 'function') resetAdminMenuState();
  }

  function renderAccount() {
    var host = $('#auth-account');
    if (!host || !auth.user) return;
    var u = auth.user;
    $('#acc-login').textContent = u.login;
    $('#acc-nick').innerHTML = esc(u.nick) + ' <button type="button" class="link-btn nick-edit-btn" data-edit-nick>Изменить</button>';
    var nickFormEl = $('#acc-nick-form');
    if (nickFormEl) nickFormEl.hidden = true;
    var nickErrEl = $('#acc-nick-err');
    if (nickErrEl) nickErrEl.textContent = '';
    var passFormEl = $('#acc-password-form');
    if (passFormEl) { passFormEl.hidden = true; passFormEl.reset(); }
    var passErrEl = $('#acc-pass-err');
    if (passErrEl) passErrEl.textContent = '';

    var appEl = $('#acc-app');
    var app = u.application;
    if (u.member) {
      appEl.textContent = 'В составе семьи';
    } else if (app) {
      if (app.status === 'accepted') appEl.textContent = app.code + ' — принята' + (app.role ? ' (' + roleById(app.role).name + ')' : '');
      else if (app.status === 'rejected') appEl.textContent = app.code + ' — отклонена';
      else appEl.textContent = app.code + ' — на рассмотрении';
    } else {
      appEl.textContent = 'Заявки пока нет';
    }

    var disc = $('#acc-discord');
    var d = u.discord || {};
    if (!d.enabled) {
      disc.innerHTML = '<p class="auth-account__hint">Синхронизация с Discord пока не настроена администратором.</p>';
    } else if (d.linked) {
      disc.innerHTML = '<p class="auth-account__ok">Discord привязан — ник на сервере будет как на сайте: <b>' + esc(u.nick) + '</b></p>' +
        '<button class="btn btn--outline btn--sm" type="button" data-unlink-discord>Отвязать Discord</button>';
    } else if (d.linkUrl) {
      disc.innerHTML = '<p class="auth-account__hint">Привяжи Discord — и ник на нашем сервере автоматически станет как на сайте.</p>' +
        '<a class="btn btn--discord btn--sm" href="' + esc(API_BASE + d.linkUrl) + '" target="_blank" rel="noopener noreferrer">Привязать Discord</a>';
    } else {
      disc.innerHTML = '';
    }
  }

  function clearAuthErrors(scope) {
    $$('[data-auth-err]', scope).forEach(function (el) { el.textContent = ''; });
    $$('[aria-invalid]', scope).forEach(function (el) { el.removeAttribute('aria-invalid'); });
  }

  function showAuthErrors(scope, errors) {
    var first = null;
    Object.keys(errors).forEach(function (key) {
      if (!errors[key]) return;
      var msg = $('[data-auth-err="' + key + '"]', scope);
      if (msg) msg.textContent = errors[key];
      var input = scope.elements ? scope.elements[key] : null;
      if (input && input.setAttribute) input.setAttribute('aria-invalid', 'true');
      if (!first) first = input;
    });
    if (first && first.focus) first.focus();
  }

  function setBtnBusy(btn, busy, label) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.textContent = label;
  }

  function showAuthView(view) {
    if (!authModal) return;
    var loginForm = $('#auth-login-form');
    var regForm = $('#auth-register-form');
    var account = $('#auth-account');
    var tabs = $('#auth-tabs');
    if (!loginForm || !regForm || !account || !tabs) return;

    if (view === 'account' && auth.user) {
      tabs.hidden = true;
      loginForm.hidden = true; regForm.hidden = true; account.hidden = false;
      renderAccount();
      return;
    }
    tabs.hidden = false;
    account.hidden = true;
    var isReg = view === 'register';
    loginForm.hidden = isReg;
    regForm.hidden = !isReg;
    $$('#auth-tabs [data-auth-tab]').forEach(function (b) {
      b.setAttribute('aria-selected', (b.getAttribute('data-auth-tab') === (isReg ? 'register' : 'login')) ? 'true' : 'false');
    });
    var focusEl = isReg ? $('#auth-reg-login') : $('#auth-login-login');
    if (focusEl) setTimeout(function () { focusEl.focus(); }, 30);
  }

  function openAuth(tab) {
    if (!REMOTE) {
      toast('Вход и регистрация работают на сайте с сервером');
      return;
    }
    if (!authModal) return;
    authModal.hidden = false;
    document.body.classList.add('is-locked');
    updateAdminMenuAccess();
    if (auth.user) {
      showAuthView('account');
      refreshMe(true);
      return;
    }
    $('#auth-login-err').textContent = '';
    $('#auth-reg-err').textContent = '';
    showAuthView(tab === 'register' ? 'register' : 'login');
  }

  function closeAuth() {
    if (!authModal) return;
    authModal.hidden = true;
    document.body.classList.remove('is-locked');
  }

  function afterAuth(res) {
    saveAuthToken(res && res.token ? res.token : '');
    adminAuthed = false;
    applyView = 'auto';
    applyUser(res && res.user ? res.user : null);
    if (pendingDiscord) {
      pendingDiscord = false;
      setTimeout(openDiscordInvite, 60);
    }
  }

  function logout() {
    var token = auth.token;
    if (token) {
      apiRequest('POST', '/api/auth/logout', {}, token).then(function () {}, function () {});
    }
    saveAuthToken('');
    applyView = 'auto';
    applyUser(null);
    closeAuth();
    toast('Ты вышел из аккаунта');
  }

  function refreshMe(silent) {
    if (!auth.token) return Promise.resolve();
    return authRequest('GET', '/api/auth/me').then(function (res) {
      applyUser(res.user || null);
      if (!silent) toast('Данные обновлены');
    }, function (err) {
      if (err && err.status === 401) {
        saveAuthToken('');
        applyUser(null);
      } else if (!silent) {
        toast((err && err.message) || 'Не удалось обновить данные');
      }
    });
  }

  function unlinkDiscord(btn) {
    if (!auth.user || !auth.token) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Отвязываем…'; }
    authRequest('POST', '/api/auth/discord/unlink', {}).then(function (res) {
      applyUser(res.user || null);
      toast(res.unlinked ? 'Discord отвязан от аккаунта' : 'Discord и так не был привязан');
    }, function (err) {
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = 'Отвязать Discord'; }
      if (err && err.status === 401) {
        saveAuthToken('');
        applyUser(null);
        toast('Сессия устарела — войди заново');
      } else {
        toast((err && err.message) || 'Не удалось отвязать Discord');
      }
    });
  }

  function handleDiscordReturn() {
    var params;
    try { params = new URLSearchParams(window.location.search); } catch (e) { return; }
    var res = params.get('discord');
    if (!res) return;
    if (res === 'ok') {
      toast(params.get('synced') === '1' ? 'Discord привязан — ник на сервере обновлён' : 'Discord привязан к аккаунту');
    } else {
      var reasons = {
        disabled: 'Синхронизация с Discord не настроена',
        auth: 'Войди в аккаунт и попробуй привязать Discord ещё раз',
        state: 'Ссылка устарела — попробуй привязать Discord ещё раз',
        token: 'Discord не подтвердил вход — попробуй ещё раз',
        user: 'Не удалось получить данные Discord',
        network: 'Нет связи с Discord — попробуй позже',
        account: 'Аккаунт не найден',
        busy: 'Этот Discord уже привязан к другому аккаунту'
      };
      toast(reasons[params.get('reason')] || 'Не удалось привязать Discord');
    }
    try {
      params.delete('discord'); params.delete('synced'); params.delete('reason');
      var qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash);
    } catch (e) {}
  }

  function initAuth() {
    if (!REMOTE) {
      renderUserBox();
      renderApplyState();
      updateDiscordLinks();
      return;
    }
    handleDiscordReturn();
    var saved = readAuthToken();
    if (!saved) {
      renderUserBox();
      renderApplyState();
      updateDiscordLinks();
      return;
    }
    auth.token = saved;
    authRequest('GET', '/api/auth/me').then(function (res) {
      applyUser(res.user || null);
    }, function (err) {
      if (err && err.status === 401) saveAuthToken('');
      renderUserBox();
      renderApplyState();
      updateDiscordLinks();
    });
  }

  (function bindAuthUi() {
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-open-auth], [data-open-account], [data-logout], [data-auth-tab], [data-refresh-me], [data-edit-nick], [data-cancel-nick], [data-discord-link], [data-unlink-discord], [data-toggle-password-form], [data-cancel-password-form]') : null;
      if (!t) return;
      if (t.hasAttribute('data-toggle-password-form')) {
        e.preventDefault();
        var pf = $('#acc-password-form');
        if (!pf) return;
        pf.hidden = !pf.hidden;
        if (!pf.hidden) {
          var nf = $('#acc-nick-form');
          if (nf) nf.hidden = true;
          var perr = $('#acc-pass-err');
          if (perr) perr.textContent = '';
          var first = $('#acc-pass-current');
          if (first) setTimeout(function () { first.focus(); }, 30);
        }
        return;
      }
      if (t.hasAttribute('data-cancel-password-form')) {
        e.preventDefault();
        var pf2 = $('#acc-password-form');
        if (pf2) { pf2.hidden = true; pf2.reset(); }
        var perr2 = $('#acc-pass-err');
        if (perr2) perr2.textContent = '';
        return;
      }
      if (t.hasAttribute('data-unlink-discord')) { e.preventDefault(); unlinkDiscord(t); return; }
      if (t.hasAttribute('data-discord-link')) {
        if (!REMOTE) return;
        if (!auth.user) {
          e.preventDefault();
          pendingDiscord = true;
          openAuth('login');
          return;
        }
        if (!discordLinked(auth.user)) {
          e.preventDefault();
          openAuth('account');
          toast('Чтобы открыть наш Discord, сначала привяжи его в личном кабинете');
          return;
        }
        return;
      }
      if (t.hasAttribute('data-open-auth')) { e.preventDefault(); openAuth(t.getAttribute('data-open-auth') || 'login'); return; }
      if (t.hasAttribute('data-open-account')) { e.preventDefault(); openAuth('account'); return; }
      if (t.hasAttribute('data-logout')) { e.preventDefault(); logout(); return; }
      if (t.hasAttribute('data-auth-tab')) {
        e.preventDefault();
        if (auth.user) { openAuth('account'); return; }
        showAuthView(t.getAttribute('data-auth-tab'));
        return;
      }
      if (t.hasAttribute('data-refresh-me')) { e.preventDefault(); refreshMe(false); return; }
      if (t.hasAttribute('data-edit-nick')) {
        e.preventDefault();
        var nf = $('#acc-nick-form');
        if (nf) {
          nf.hidden = false;
          var inp = $('#acc-nick-input');
          var errEl = $('#acc-nick-err');
          if (errEl) errEl.textContent = '';
          if (inp) { inp.value = auth.user ? auth.user.nick : ''; inp.focus(); inp.select(); }
        }
        return;
      }
      if (t.hasAttribute('data-cancel-nick')) {
        e.preventDefault();
        var nf2 = $('#acc-nick-form');
        if (nf2) nf2.hidden = true;
        return;
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && authModal && !authModal.hidden) closeAuth();
    });

    if (!authModal) return;

    $$('[data-close-auth]', authModal).forEach(function (el) {
      el.addEventListener('click', closeAuth);
    });

    var loginForm = $('#auth-login-form');
    if (loginForm) {
      loginForm.addEventListener('input', function (e) {
        var name = e.target && e.target.name;
        if (name) {
          var msg = $('[data-auth-err="' + name + '"]', loginForm);
          if (msg) msg.textContent = '';
          if (e.target.removeAttribute) e.target.removeAttribute('aria-invalid');
        }
        $('#auth-login-err').textContent = '';
      });
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearAuthErrors(loginForm);
        $('#auth-login-err').textContent = '';
        var login = String(loginForm.elements.login.value || '').trim();
        var password = String(loginForm.elements.password.value || '');
        var errors = {};
        if (!login) errors.login = 'Введи логин';
        if (!password) errors.password = 'Введи пароль';
        if (Object.keys(errors).length) { showAuthErrors(loginForm, errors); return; }

        var btn = loginForm.querySelector('button[type=submit]');
        setBtnBusy(btn, true, 'Входим…');
        apiRequest('POST', '/api/auth/login', { login: login, password: password }).then(function (res) {
          setBtnBusy(btn, false, 'Войти');
          loginForm.reset();
          afterAuth(res);
          closeAuth();
          toast('С возвращением, ' + res.user.nick + '!');
        }, function (err) {
          setBtnBusy(btn, false, 'Войти');
          if (err.data && err.data.fields) showAuthErrors(loginForm, err.data.fields);
          $('#auth-login-err').textContent = err.status === 401 ? 'Неверный логин или пароль' : (err.message || 'Не удалось войти');
        });
      });
    }

    var regForm = $('#auth-register-form');
    if (regForm) {
      regForm.addEventListener('input', function (e) {
        var name = e.target && e.target.name;
        if (name) {
          var msg = $('[data-auth-err="' + name + '"]', regForm);
          if (msg) msg.textContent = '';
          if (e.target.removeAttribute) e.target.removeAttribute('aria-invalid');
        }
        $('#auth-reg-err').textContent = '';
      });
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearAuthErrors(regForm);
        $('#auth-reg-err').textContent = '';
        var login = String(regForm.elements.login.value || '').trim();
        var nick = String(regForm.elements.nick.value || '').trim();
        var password = String(regForm.elements.password.value || '');
        var errors = {};
        if (!/^[A-Za-z][A-Za-z0-9_.]{2,19}$/.test(login)) errors.login = 'Логин: 3–20 символов, латиница, цифры, «_» и «.», начинается с буквы';
        if (!/^[A-Za-zА-Яа-яЁё0-9]{2,16}_[A-Za-zА-Яа-яЁё0-9]{2,16}$/.test(nick)) errors.nick = 'Ник в формате Имя_Фамилия, например Tommy_Rayt';
        if (password.length < 6 || password.length > 64) errors.password = 'Пароль от 6 до 64 символов';
        if (Object.keys(errors).length) { showAuthErrors(regForm, errors); return; }

        var btn = regForm.querySelector('button[type=submit]');
        setBtnBusy(btn, true, 'Создаём аккаунт…');
        apiRequest('POST', '/api/auth/register', { login: login, nick: nick, password: password }).then(function (res) {
          setBtnBusy(btn, false, 'Зарегистрироваться');
          regForm.reset();
          afterAuth(res);
          closeAuth();
          toast('Аккаунт создан! Теперь можно подать заявку.');
          var applySection = $('#apply');
          if (applySection && applySection.scrollIntoView) applySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, function (err) {
          setBtnBusy(btn, false, 'Зарегистрироваться');
          if (err.data && err.data.fields) { showAuthErrors(regForm, err.data.fields); return; }
          $('#auth-reg-err').textContent = err.message || 'Не удалось зарегистрироваться';
        });
      });
    }

    var nickForm = $('#acc-nick-form');
    if (nickForm) {
      nickForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = $('#acc-nick-input');
        var err = $('#acc-nick-err');
        err.textContent = '';
        var nick = String(input.value || '').trim();
        if (!/^[A-Za-zА-Яа-яЁё0-9]{2,16}_[A-Za-zА-Яа-яЁё0-9]{2,16}$/.test(nick)) {
          err.textContent = 'Ник в формате Имя_Фамилия, например Tommy_Rayt';
          input.focus();
          return;
        }
        if (auth.user && nick === auth.user.nick) {
          err.textContent = 'Это уже твой ник';
          input.focus();
          return;
        }
        var btn = nickForm.querySelector('button[type=submit]');
        setBtnBusy(btn, true, 'Сохраняем…');
        authRequest('POST', '/api/auth/nick', { nick: nick }).then(function (res) {
          setBtnBusy(btn, false, 'Сохранить');
          applyUser(res.user || null);
          if (res.discordSynced) toast('Ник изменён и обновлён на сервере Discord: ' + nick);
          else if (res.user && res.user.discord && res.user.discord.linked) toast('Ник изменён. На сервере Discord ник обновить не удалось (например, ты владелец сервера или роль бота ниже твоей).');
          else toast('Ник изменён: ' + nick);
        }, function (err2) {
          setBtnBusy(btn, false, 'Сохранить');
          var msg = (err2 && err2.message) || 'Не удалось изменить ник';
          if (err2 && err2.data && err2.data.fields && err2.data.fields.nick) msg = err2.data.fields.nick;
          err.textContent = msg;
          input.focus();
        });
      });
    }

    var passForm = $('#acc-password-form');
    if (passForm) {
      passForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!auth.user) { openAuth('login'); return; }
        var errEl = $('#acc-pass-err');
        errEl.textContent = '';
        var curInput = passForm.elements.currentPassword;
        var newInput = passForm.elements.newPassword;
        var repInput = passForm.elements.repeatPassword;
        var cur = String(curInput.value || '');
        var np = String(newInput.value || '');
        var rp = String(repInput.value || '');
        if (!cur) { errEl.textContent = 'Введи текущий пароль'; curInput.focus(); return; }
        if (np.length < 6 || np.length > 64) { errEl.textContent = 'Новый пароль — от 6 до 64 символов'; newInput.focus(); return; }
        if (np !== rp) { errEl.textContent = 'Новые пароли не совпадают'; repInput.focus(); return; }
        if (np === cur) { errEl.textContent = 'Новый пароль совпадает с текущим'; newInput.focus(); return; }
        var btn = passForm.querySelector('button[type=submit]');
        setBtnBusy(btn, true, 'Сохраняем…');
        authRequest('POST', '/api/auth/password', { currentPassword: cur, newPassword: np }).then(function () {
          setBtnBusy(btn, false, 'Сохранить пароль');
          passForm.hidden = true;
          passForm.reset();
          toast('Пароль изменён — используй новый пароль для входа');
        }, function (err2) {
          setBtnBusy(btn, false, 'Сохранить пароль');
          var msg = (err2 && err2.message) || 'Не удалось сменить пароль';
          if (err2 && err2.data && err2.data.fields) {
            if (err2.data.fields.currentPassword) { msg = err2.data.fields.currentPassword; curInput.focus(); }
            else if (err2.data.fields.newPassword) { msg = err2.data.fields.newPassword; newInput.focus(); }
          }
          errEl.textContent = msg;
        });
      });
    }
  })();

  function validateApplication(data) {
    var errors = {};
    var nick = String(data.nick || '').trim();
    if (!/^[A-Za-zА-Яа-яЁё0-9_]{3,32}$/.test(nick)) errors.nick = 'Ник: 3–32 символа, буквы, цифры и «_», без пробелов';
    if (!/^\d{1,8}$/.test(String(data.statik || '').trim())) errors.statik = 'Статик — число из личного кабинета, до 8 цифр';
    var age = Number(data.age);
    if (!data.age || !isFinite(age) || age < 12 || age > 80) errors.age = 'Укажи возраст от 12 до 80';
    var hours = Number(data.hours);
    if (!data.hours || !isFinite(hours) || hours < 1 || hours > 24) errors.hours = 'От 1 до 24 часов в день';
    if (!data.experience) errors.experience = 'Выбери свой опыт игры';
    if (String(data.contact || '').trim().length < 2) errors.contact = 'Укажи Discord или Telegram для связи';
    if (String(data.families || '').length > 120) errors.families = 'Не больше 120 символов';
    var about = String(data.about || '').trim();
    if (about.length < 20) errors.about = 'Расскажи о себе хотя бы 20 символов';
    if (about.length > 600) errors.about = 'Не больше 600 символов';
    if (!data.agree) errors.agree = 'Нужно согласиться с правилами семьи';
    return errors;
  }

  function showErrors(errors) {
    $$('.field__err', form).forEach(function (el) { el.textContent = ''; });
    $$('[aria-invalid]', form).forEach(function (el) { el.removeAttribute('aria-invalid'); });
    var firstKey = null;
    Object.keys(errors).forEach(function (key) {
      var msg = $('[data-err-for="' + key + '"]', form);
      if (msg) msg.textContent = errors[key];
      var input = form.elements[key];
      if (input && input.setAttribute) input.setAttribute('aria-invalid', 'true');
      if (!firstKey) firstKey = key;
    });
    if (firstKey && form.elements[firstKey] && form.elements[firstKey].focus) {
      form.elements[firstKey].focus();
    }
  }

  function onApplicationCreated(code, user) {
    form.reset();
    $('#about-count').textContent = '0';
    applyView = 'success';
    if (REMOTE && user) auth.user = user;
    renderUserBox();
    renderApplyState();
    var newBtn = $('#btn-new-apply');
    if (newBtn) newBtn.hidden = REMOTE;
    $('#success-code').textContent = code;
    var success = $('#apply-success');
    success.hidden = false;
    success.setAttribute('tabindex', '-1');
    success.focus({ preventScroll: true });
    success.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Заявка ' + code + ' отправлена');
  }

  function createLocalApplication(data) {
    state.counter += 1;
    var code = 'RF-' + String(state.counter).padStart(4, '0');
    while (state.applications.some(function (a) { return a.code === code; })) {
      state.counter += 1;
      code = 'RF-' + String(state.counter).padStart(4, '0');
    }
    state.applications.push({
      id: uid(),
      code: code,
      nick: String(data.nick).trim(),
      statik: String(data.statik).trim(),
      age: String(data.age).trim(),
      hours: String(data.hours).trim(),
      experience: String(data.experience),
      families: String(data.families || '').trim(),
      contact: String(data.contact).trim(),
      about: String(data.about).trim(),
      createdAt: new Date().toISOString(),
      status: 'pending',
      role: null,
      decidedAt: null
    });
    saveLocal();
    renderAll();
    return code;
  }

  if (form) {
    form.addEventListener('input', function (e) {
      var target = e.target;
      if (target && target.name) {
        var msg = $('[data-err-for="' + target.name + '"]', form);
        if (msg) msg.textContent = '';
        if (target.removeAttribute) target.removeAttribute('aria-invalid');
      }
    });

    var aboutInput = $('#f-about');
    if (aboutInput) {
      aboutInput.addEventListener('input', function () {
        $('#about-count').textContent = String(aboutInput.value.length);
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var data = {
        nick: REMOTE && auth.user ? auth.user.nick : fd.get('nick'),
        statik: fd.get('statik'),
        age: fd.get('age'),
        hours: fd.get('hours'),
        experience: fd.get('experience'),
        contact: fd.get('contact'),
        families: fd.get('families'),
        about: fd.get('about'),
        agree: fd.get('agree')
      };
      var errors = validateApplication(data);
      showErrors(errors);
      if (Object.keys(errors).length) return;

      if (REMOTE) {
        if (!auth.user) {
          toast('Войди в аккаунт или зарегистрируйся, чтобы подать заявку');
          openAuth('login');
          return;
        }
        var submitBtn = form.querySelector('button[type=submit]');
        if (submitBtn && submitBtn.disabled) return;
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Отправляем…'; }
        authRequest('POST', '/api/applications', {
          statik: String(data.statik).trim(),
          age: String(data.age).trim(),
          hours: String(data.hours).trim(),
          experience: String(data.experience),
          families: String(data.families || '').trim(),
          contact: String(data.contact).trim(),
          about: String(data.about).trim()
        }).then(function (res) {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Отправить заявку'; }
          onApplicationCreated(res.code, res.user);
          refreshPublic();
        }, function (err) {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Отправить заявку'; }
          if (err.status === 401) {
            toast('Войди в аккаунт или зарегистрируйся, чтобы подать заявку');
            openAuth('login');
            return;
          }
          if (err.status === 400 && err.data && err.data.fields) { showErrors(err.data.fields); return; }
          if (err.status === 409) {
            if (err.data && (err.data.code === 'in_members' || err.data.code === 'pending_exists')) {
              refreshMe(true);
              toast(err.message);
              return;
            }
            showErrors({ nick: err.message });
            return;
          }
          toast(err.message || 'Не удалось отправить заявку');
        });
        return;
      }

      onApplicationCreated(createLocalApplication(data));
    });

    $('#btn-new-apply').addEventListener('click', function () {
      applyView = 'auto';
      renderApplyState();
      var formEl = $('#apply-form');
      if (!formEl) return;
      formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (formEl.elements.nick && !formEl.elements.nick.readOnly) formEl.elements.nick.focus({ preventScroll: true });
    });

    $('#btn-goto-status').addEventListener('click', function () {
      $('#status-code').value = $('#success-code').textContent;
      $('#status').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('#status-code').focus({ preventScroll: true });
      checkStatus($('#status-code').value);
    });
  }

  /* ── Проверка статуса ────────────────────────────────── */

  function renderStatusNotFound(code) {
    $('#status-result').innerHTML = '<span class="status-result--notfound">Заявка с номером ' + esc(code) + ' не найдена. Проверь номер или подай новую анкету.</span>';
  }

  function renderStatus(app) {
    var status = STATUS_LABEL[app.status] ? app.status : 'pending';
    var extra = '';
    if (status === 'accepted') {
      var role = roleById(app.role || 'academy');
      extra = ' — принята на роль <b>' + esc(role.name) + '</b>. Добро пожаловать в Rayt FAMQ!';
    } else if (status === 'rejected') {
      extra = '. К сожалению, в этот раз отказ. Можно доработать анкету и подать снова.';
    } else {
      extra = '. Анкета ещё рассматривается — загляни позже.';
    }
    $('#status-result').innerHTML = '<span class="status-result__badge status-result__badge--' + status + '">' + esc(STATUS_LABEL[status]) + '</span>' +
      '<span>Заявка <b>' + esc(app.code) + '</b> (' + esc(app.nick) + ')' + extra + '</span>';
  }

  function checkStatus(raw) {
    var host = $('#status-result');
    var code = normalizeCode(raw);
    if (!code) {
      host.innerHTML = '<span class="status-result--notfound">Введи номер заявки, например RF-0001.</span>';
      return;
    }
    if (REMOTE) {
      host.textContent = 'Проверяем…';
      apiRequest('POST', '/api/status', { code: code }).then(function (res) {
        if (!res.found) { renderStatusNotFound(code); return; }
        renderStatus(res);
      }, function (err) {
        host.innerHTML = '<span class="status-result--notfound">' + esc(err.message) + '</span>';
      });
      return;
    }
    var app = null;
    for (var i = 0; i < state.applications.length; i++) {
      if (state.applications[i].code === code) { app = state.applications[i]; break; }
    }
    if (!app) { renderStatusNotFound(code); return; }
    renderStatus(app);
  }

  var statusForm = $('#status-form');
  if (statusForm) {
    statusForm.addEventListener('submit', function (e) {
      e.preventDefault();
      checkStatus($('#status-code').value);
    });
  }

  /* ── Навигация ───────────────────────────────────────── */

  var topbar = $('#topbar');
  var nav = $('#nav');
  var navToggle = $('#nav-toggle');

  function onScroll() {
    topbar.classList.toggle('is-scrolled', window.scrollY > 30);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (navToggle && nav) {
    navToggle.addEventListener('click', function () {
      var open = nav.classList.toggle('nav--open');
      topbar.classList.toggle('is-open', open);
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      navToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') {
        nav.classList.remove('nav--open');
        topbar.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ── Админ-панель ────────────────────────────────────── */

  var adminModal = $('#admin-modal');
  var adminLogin = $('#admin-login');
  var adminBody = $('#admin-body');
  var adminAuthed = false;
  var currentTab = 'apps';
  var appsFilter = 'pending';
  var editingMemberId = null;
  var addingMember = false;

  function resetAdminMenuState() {
    adminAuthed = false;
    if (adminModal && !adminModal.hidden) closeAdmin();
  }

  function setLoginBusy(busy) {
    var btn = $('#login-form button[type=submit]');
    if (btn) {
      btn.disabled = busy;
      btn.textContent = busy ? 'Входим…' : 'Войти';
    }
  }

  function showLoginError(message) {
    $('#login-err').textContent = message;
    $('#admin-pass').focus();
  }

  function openAdmin() {
    if (REMOTE && !canOpenAdminMenu()) {
      toast('Админ-меню доступно только боссу и заместителю');
      return;
    }
    adminModal.hidden = false;
    document.body.classList.add('is-locked');
    if (adminAuthed) {
      showAdminBody();
      if (REMOTE) {
        loadAdminData().catch(handleAdminError);
      }
    } else {
      adminLogin.hidden = false;
      adminBody.hidden = true;
      var pass = $('#admin-pass');
      pass.value = '';
      $('#login-err').textContent = '';
      setTimeout(function () { pass.focus(); }, 30);
    }
  }

  function closeAdmin() {
    adminModal.hidden = true;
    document.body.classList.remove('is-locked');
  }

  function showAdminBody() {
    adminLogin.hidden = true;
    adminBody.hidden = false;
    switchTab(currentTab);
  }

  function switchTab(tab) {
    currentTab = tab;
    $$('.tabs [data-tab]').forEach(function (btn) {
      btn.setAttribute('aria-selected', btn.getAttribute('data-tab') === tab ? 'true' : 'false');
    });
    $$('.tab-panel', adminBody).forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-panel') !== tab;
    });
    renderAdmin();
    if (REMOTE && tab === 'news') { loadAdminNews(); loadDiscordChannels(); }
    if (REMOTE && tab === 'audit') { loadAdminAudit(); }
  }

  function loadAdminData() {
    return apiRequest('GET', '/api/admin/data', undefined, auth.token).then(function (data) {
      applyRemoteData(data);
      return data;
    });
  }

  function handleAdminError(err) {
    if (err && (err.status === 401 || err.status === 403)) {
      adminAuthed = false;
      adminLogin.hidden = false;
      adminBody.hidden = true;
      $('#admin-pass').value = '';
      $('#login-err').textContent = err.message || (err.status === 401 ? 'Сессия закончилась — войди в аккаунт заново.' : 'Нет доступа');
      $('#admin-pass').focus();
      return;
    }
    toast((err && err.message) || 'Не удалось выполнить действие');
  }

  $$('[data-open-admin]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      openAdmin();
    });
  });

  $$('[data-close-admin]').forEach(function (btn) {
    btn.addEventListener('click', closeAdmin);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !adminModal.hidden) closeAdmin();
  });

  $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var value = $('#admin-pass').value;

    if (REMOTE) {
      setLoginBusy(true);
      apiRequest('POST', '/api/admin/login', { password: value }, auth.token)
        .then(function () {
          return loadAdminData();
        })
        .then(function () {
          setLoginBusy(false);
          adminAuthed = true;
          $('#login-err').textContent = '';
          showAdminBody();
        })
        .catch(function (err) {
          setLoginBusy(false);
          if (err.status === 401 && err.message === 'Неверный пароль') showLoginError('Неверный пароль. Проверь раскладку и попробуй снова.');
          else showLoginError(err.message || 'Не удалось войти');
        });
      return;
    }

    if (value === state.password) {
      adminAuthed = true;
      $('#login-err').textContent = '';
      showAdminBody();
    } else {
      showLoginError('Неверный пароль. Проверь раскладку и попробуй снова.');
    }
  });

  $$('#apps-filter [data-filter]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      appsFilter = chip.getAttribute('data-filter');
      $$('#apps-filter [data-filter]').forEach(function (c) {
        c.classList.toggle('is-active', c === chip);
      });
      renderApps();
    });
  });

  $$('.tabs [data-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab')); });
  });

  /* Анкеты */

  function renderApps() {
    var host = $('#admin-apps');
    if (!host) return;
    var pending = pendingCount();
    $('#tab-apps-count').textContent = String(pending);

    var list = state.applications.slice().reverse().filter(function (a) {
      return appsFilter === 'all' || a.status === appsFilter;
    });

    if (!list.length) {
      var texts = {
        pending: 'Новых анкет нет. Как только кто-то заполнит форму на сайте, заявка появится здесь.',
        accepted: 'Принятых заявок пока нет.',
        rejected: 'Отклонённых заявок пока нет.',
        all: 'Заявок пока нет.'
      };
      host.innerHTML = '<p class="admin-empty">' + esc(texts[appsFilter]) + '</p>';
      return;
    }

    host.innerHTML = list.map(function (app) {
      var role = app.role ? roleById(app.role) : null;
      var actions = '';
      if (app.status === 'pending') {
        actions = '' +
          '<div class="app-card__actions">' +
            '<label class="sr-only" for="role-' + esc(app.id) + '">Роль при принятии</label>' +
            '<select id="role-' + esc(app.id) + '" data-role-select="' + esc(app.id) + '">' +
              ROLES.slice().reverse().map(function (r) {
                return '<option value="' + r.id + '"' + (r.id === 'academy' ? ' selected' : '') + '>' + esc(r.name) + '</option>';
              }).join('') +
            '</select>' +
            '<button class="btn btn--primary btn--sm" type="button" data-accept="' + esc(app.id) + '">Принять в состав</button>' +
            '<button class="btn btn--danger" type="button" data-reject="' + esc(app.id) + '">Отклонить</button>' +
          '</div>';
      } else if (app.status === 'accepted') {
        actions = '<p class="app-card__decision">Принята' + (role ? ' на роль <b>' + esc(role.name) + '</b>' : '') +
          (app.decidedAt ? ' · ' + esc(formatDateTime(app.decidedAt)) : '') + '</p>';
      } else {
        actions = '<p class="app-card__decision">Отклонена' + (app.decidedAt ? ' · ' + esc(formatDateTime(app.decidedAt)) : '') + '</p>';
      }

      return '' +
        '<article class="app-card" data-app-id="' + esc(app.id) + '">' +
          '<div class="app-card__head">' +
            '<h3 class="app-card__nick">' + esc(app.nick) + '</h3>' +
            '<span class="app-card__code">' + esc(app.code) + '</span>' +
            '<span class="app-card__status app-card__status--' + esc(app.status) + '">' + esc(STATUS_LABEL[app.status] || app.status) + '</span>' +
          '</div>' +
          '<dl class="app-card__facts">' +
            '<div><dt>Статик</dt><dd>' + esc(app.statik || '—') + '</dd></div>' +
            '<div><dt>Возраст</dt><dd>' + esc(app.age || '—') + '</dd></div>' +
            '<div><dt>Онлайн</dt><dd>' + esc(app.hours || '—') + ' ч/день</dd></div>' +
            '<div><dt>Опыт</dt><dd>' + esc(app.experience || '—') + '</dd></div>' +
            '<div><dt>Связь</dt><dd>' + esc(app.contact || '—') + '</dd></div>' +
            '<div><dt>Бывшие семьи</dt><dd>' + esc(app.families || '—') + '</dd></div>' +
            '<div><dt>Подана</dt><dd>' + esc(formatDateTime(app.createdAt)) + '</dd></div>' +
          '</dl>' +
          '<p class="app-card__about">' + esc(app.about || '—') + '</p>' +
          actions +
        '</article>';
    }).join('');
  }

  function findApp(id) {
    for (var i = 0; i < state.applications.length; i++) if (state.applications[i].id === id) return state.applications[i];
    return null;
  }

  function acceptApplication(appId, roleId) {
    var app = findApp(appId);
    if (!app) return;
    var role = roleById(roleId);

    if (REMOTE) {
      apiRequest('POST', '/api/admin/applications/accept', { id: appId, role: roleId }, auth.token)
        .then(function (data) {
          applyRemoteData(data);
          toast('Принято: ' + app.nick + ' → ' + role.name);
        })
        .catch(handleAdminError);
      return;
    }

    var exists = state.members.some(function (m) { return m.nick.toLowerCase() === app.nick.toLowerCase(); });
    if (exists) {
      toast('«' + app.nick + '» уже есть в составе — роль можно поменять во вкладке «Состав»');
      return;
    }
    app.status = 'accepted';
    app.role = roleId;
    app.decidedAt = new Date().toISOString();
    state.members.push({
      id: uid(),
      nick: app.nick,
      role: roleId,
      statik: app.statik,
      since: todayISO()
    });
    saveLocal();
    renderAll();
    toast('Принято: ' + app.nick + ' → ' + role.name);
  }

  function rejectApplication(appId) {
    var rej = findApp(appId);
    if (!rej) return;

    if (REMOTE) {
      apiRequest('POST', '/api/admin/applications/reject', { id: appId }, auth.token)
        .then(function (data) {
          applyRemoteData(data);
          toast('Заявка ' + rej.code + ' отклонена');
        })
        .catch(handleAdminError);
      return;
    }

    rej.status = 'rejected';
    rej.role = null;
    rej.decidedAt = new Date().toISOString();
    saveLocal();
    renderAll();
    toast('Заявка ' + rej.code + ' отклонена');
  }

  $('#admin-apps').addEventListener('click', function (e) {
    var acceptBtn = e.target.closest('[data-accept]');
    var rejectBtn = e.target.closest('[data-reject]');

    if (acceptBtn) {
      var appId = acceptBtn.getAttribute('data-accept');
      var select = $('[data-role-select="' + appId + '"]');
      acceptApplication(appId, select ? select.value : 'academy');
      return;
    }

    if (rejectBtn) {
      rejectApplication(rejectBtn.getAttribute('data-reject'));
    }
  });

  /* Состав */

  function renderMembers() {
    var host = $('#admin-members');
    if (!host) return;

    var slot = $('#member-form-slot');
    slot.innerHTML = addingMember ? memberFormHtml('add', { nick: '', role: 'academy', statik: '', since: todayISO() }) : '';

    var ordered = ROLES.slice().reduce(function (acc, role) {
      var list = state.members.filter(function (m) { return m.role === role.id; });
      return acc.concat(list.map(function (m) { return { member: m, role: role }; }));
    }, []);

    if (!ordered.length) {
      host.innerHTML = '<p class="admin-empty">Состав пуст. Добавь участника вручную или прими заявку во вкладке «Анкеты».</p>';
      return;
    }

    host.innerHTML = ordered.map(function (item) {
      var m = item.member;
      var role = item.role;
      if (editingMemberId === m.id) {
        return memberFormHtml('edit', m);
      }
      var meta = [];
      if (m.statik) meta.push('статик ' + esc(m.statik));
      meta.push('с ' + esc(formatDate(m.since)));
      return '' +
        '<div class="member-row" style="--accent:' + role.accent + '">' +
          '<span class="member-row__dot" aria-hidden="true"></span>' +
          '<span class="member-row__nick">' + esc(m.nick) + '</span>' +
          '<span class="member-row__role">' + esc(role.name) + '</span>' +
          '<span class="member-row__meta">' + meta.join(' · ') + '</span>' +
          '<span class="member-row__btns">' +
            '<button class="btn btn--outline btn--sm" type="button" data-edit-member="' + esc(m.id) + '">Изменить</button>' +
            (REMOTE ? '<button class="btn btn--outline btn--sm" type="button" data-reset-password="' + esc(m.nick) + '" title="Сбросить пароль аккаунта с этим ником">Сбросить пароль</button>' : '') +
            '<button class="btn btn--danger" type="button" data-delete-member="' + esc(m.id) + '">Удалить</button>' +
          '</span>' +
        '</div>';
    }).join('');
  }

  function memberFormHtml(mode, member) {
    var isEdit = mode === 'edit';
    return '' +
      '<form class="admin-form" data-member-form="' + mode + '" data-member-id="' + esc(isEdit ? member.id : '') + '" novalidate>' +
        '<label class="sr-only" for="mf-nick-' + mode + '">Игровой ник</label>' +
        '<input id="mf-nick-' + mode + '" name="nick" type="text" placeholder="Игровой ник" maxlength="32" value="' + esc(member.nick) + '" required>' +
        '<label class="sr-only" for="mf-role-' + mode + '">Роль</label>' +
        '<select id="mf-role-' + mode + '" name="role">' +
          ROLES.map(function (r) {
            return '<option value="' + r.id + '"' + (r.id === member.role ? ' selected' : '') + '>' + esc(r.name) + '</option>';
          }).join('') +
        '</select>' +
        '<label class="sr-only" for="mf-statik-' + mode + '">Статик</label>' +
        '<input id="mf-statik-' + mode + '" name="statik" type="text" inputmode="numeric" placeholder="Статик (необяз.)" maxlength="8" value="' + esc(member.statik) + '">' +
        '<label class="sr-only" for="mf-since-' + mode + '">В семье с</label>' +
        '<input id="mf-since-' + mode + '" name="since" type="date" value="' + esc(member.since) + '">' +
        '<button class="btn btn--primary btn--sm" type="submit">' + (isEdit ? 'Сохранить' : 'Добавить') + '</button>' +
        '<button class="btn btn--outline btn--sm" type="button" data-cancel-member-form>Отмена</button>' +
      '</form>';
  }

  $('#btn-add-member').addEventListener('click', function () {
    addingMember = !addingMember;
    editingMemberId = null;
    renderMembers();
    if (addingMember) {
      var input = $('#mf-nick-add');
      if (input) input.focus();
    }
  });

  $('#panel-roster').addEventListener('click', function (e) {
    var editBtn = e.target.closest('[data-edit-member]');
    var delBtn = e.target.closest('[data-delete-member]');
    var cancelBtn = e.target.closest('[data-cancel-member-form]');
    var resetBtn = e.target.closest('[data-reset-password]');

    if (resetBtn) {
      var rnick = resetBtn.getAttribute('data-reset-password');
      if (!REMOTE) { toast('Сброс пароля работает на сайте с сервером'); return; }
      if (!window.confirm('Сбросить пароль аккаунта с ником «' + rnick + '»?\nБудет создан временный пароль — старый перестанет работать.')) return;
      resetBtn.disabled = true;
      apiRequest('POST', '/api/admin/reset-password', { nick: rnick }, auth.token)
        .then(function (res) {
          resetBtn.disabled = false;
          window.alert('Пароль сброшен.\n\nЛогин: ' + res.login + '\nВременный пароль: ' + res.tempPassword + '\n\nПередай его владельцу. В личном кабинете он сможет сменить пароль на свой.');
          toast('Пароль аккаунта ' + res.login + ' сброшен');
        })
        .catch(function (err) {
          resetBtn.disabled = false;
          handleAdminError(err);
        });
      return;
    }

    if (editBtn) {
      editingMemberId = editBtn.getAttribute('data-edit-member');
      addingMember = false;
      renderMembers();
      var input = $('#mf-nick-edit');
      if (input) input.focus();
      return;
    }

    if (delBtn) {
      var id = delBtn.getAttribute('data-delete-member');
      var member = state.members.filter(function (m) { return m.id === id; })[0];
      if (!member) return;
      if (!window.confirm('Удалить «' + member.nick + '» из состава семьи? Это действие нельзя отменить.')) return;
      editingMemberId = null;

      if (REMOTE) {
        apiRequest('DELETE', '/api/admin/members', { id: id }, auth.token)
          .then(function (data) {
            applyRemoteData(data);
            toast('Участник удалён из состава');
          })
          .catch(handleAdminError);
        return;
      }

      state.members = state.members.filter(function (m) { return m.id !== id; });
      saveLocal();
      renderAll();
      toast('Участник удалён из состава');
      return;
    }

    if (cancelBtn) {
      addingMember = false;
      editingMemberId = null;
      renderMembers();
    }
  });

  $('#panel-roster').addEventListener('submit', function (e) {
    var memberForm = e.target.closest('[data-member-form]');
    if (!memberForm) return;
    e.preventDefault();
    var mode = memberForm.getAttribute('data-member-form');
    var nick = memberForm.elements.nick.value.trim();
    var roleId = memberForm.elements.role.value;
    var statik = memberForm.elements.statik.value.trim();
    var since = memberForm.elements.since.value || todayISO();

    if (!/^[A-Za-zА-Яа-яЁё0-9_]{2,32}$/.test(nick)) {
      toast('Ник: 2–32 символа, буквы, цифры и «_»');
      memberForm.elements.nick.focus();
      return;
    }
    if (statik && !/^\d{1,8}$/.test(statik)) {
      toast('Статик — число до 8 цифр или оставь поле пустым');
      memberForm.elements.statik.focus();
      return;
    }
    statik = statik || '';

    if (REMOTE) {
      var id = memberForm.getAttribute('data-member-id');
      var req = mode === 'edit'
        ? apiRequest('PUT', '/api/admin/members', { id: id, nick: nick, role: roleId, statik: statik, since: since }, auth.token)
        : apiRequest('POST', '/api/admin/members', { nick: nick, role: roleId, statik: statik, since: since }, auth.token);
      req.then(function (data) {
        editingMemberId = null;
        addingMember = false;
        applyRemoteData(data);
        toast(mode === 'edit' ? 'Участник обновлён' : 'Участник «' + nick + '» добавлен в состав');
      }).catch(handleAdminError);
      return;
    }

    if (mode === 'edit') {
      var editId = memberForm.getAttribute('data-member-id');
      var member = state.members.filter(function (m) { return m.id === editId; })[0];
      if (!member) return;
      member.nick = nick;
      member.role = roleId;
      member.statik = statik;
      member.since = since;
      editingMemberId = null;
      saveLocal();
      renderAll();
      toast('Участник обновлён');
    } else {
      var dup = state.members.some(function (m) { return m.nick.toLowerCase() === nick.toLowerCase(); });
      if (dup) {
        toast('«' + nick + '» уже есть в составе');
        return;
      }
      state.members.push({ id: uid(), nick: nick, role: roleId, statik: statik, since: since });
      addingMember = false;
      saveLocal();
      renderAll();
      toast('Участник «' + nick + '» добавлен в состав');
    }
  });

  /* Новости (админ) */

  var adminNews = [];
  var adminAudit = [];

  function renderAdminNews() {
    var host = $('#admin-news');
    if (!host) return;
    if (!adminNews.length) {
      host.innerHTML = '<p class="admin-empty">Новостей пока нет. Напиши первую новость и нажми «Опубликовать».</p>';
      return;
    }
    host.innerHTML = adminNews.map(function (n) {
      return '<div class="member-row member-row--news">' +
        '<span class="member-row__nick">' + esc(n.title) + '</span>' +
        '<span class="member-row__meta">' + esc(formatDateTime(n.createdAt)) + (n.author ? ' · ' + esc(n.author) : '') + (n.discordMessageId ? ' · есть в Discord' : '') + '</span>' +
        '<span class="member-row__btns"><button class="btn btn--danger btn--sm" type="button" data-delete-news="' + esc(n.id) + '">Удалить</button></span>' +
      '</div>';
    }).join('');
  }

  function loadAdminNews() {
    if (!REMOTE) { adminNews = []; renderAdminNews(); return; }
    apiRequest('GET', '/api/news').then(function (data) {
      adminNews = Array.isArray(data.news) ? data.news : [];
      renderAdminNews();
    }, function () {
      renderAdminNews();
    });
  }

  function loadDiscordChannels() {
    var sel = $('#news-channel');
    if (!sel || !REMOTE) return;
    apiRequest('GET', '/api/admin/discord/channels', undefined, auth.token).then(function (data) {
      discordChannels = Array.isArray(data.channels) ? data.channels : [];
      var current = sel.value;
      sel.innerHTML = '<option value="">Не публиковать в Discord</option>' + discordChannels.map(function (c) {
        var label = (c.category ? c.category + ' / ' : '') + '#' + c.name;
        return '<option value="' + esc(c.id) + '">' + esc(label) + '</option>';
      }).join('');
      if (current) sel.value = current;
      if (!discordChannels.length) {
        sel.innerHTML = '<option value="">В Discord: бот не настроен или каналы не найдены</option>';
      }
    }, function () { /* тихо: бот может быть не настроен */ });
  }

  function renderAdminAudit() {
    var host = $('#admin-audit');
    if (!host) return;
    if (!REMOTE) {
      host.innerHTML = '<p class="admin-empty">Журнал действий ведётся на сайте с сервером.</p>';
      return;
    }
    if (!adminAudit.length) {
      host.innerHTML = '<p class="admin-empty">Журнал пока пуст — здесь появятся действия босса и заместителя: приём заявок, изменение состава, новости и сброс паролей.</p>';
      return;
    }
    host.innerHTML = adminAudit.map(function (a) {
      return '<div class="audit-row">' +
        '<span class="audit-row__time">' + esc(formatDateTime(a.at)) + '</span>' +
        '<span class="audit-row__by">' + esc(a.by || '—') + '</span>' +
        '<span class="audit-row__text">' + esc(a.text || '') + '</span>' +
      '</div>';
    }).join('');
  }

  function loadAdminAudit() {
    if (!REMOTE) { renderAdminAudit(); return; }
    apiRequest('GET', '/api/admin/audit', undefined, auth.token).then(function (data) {
      adminAudit = Array.isArray(data.audit) ? data.audit : [];
      renderAdminAudit();
    }, function (err) {
      renderAdminAudit();
      if (err && (err.status === 401 || err.status === 403)) handleAdminError(err);
    });
  }

  var newsForm = $('#news-form');
  if (newsForm) {
    newsForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var title = String(newsForm.elements.title.value || '').trim();
      var text = String(newsForm.elements.text.value || '').trim();
      var channelId = newsForm.elements.channelId.value || '';
      if (title.length < 2) { toast('Укажи заголовок новости (от 2 символов)'); newsForm.elements.title.focus(); return; }
      if (text.length < 2) { toast('Напиши текст новости'); newsForm.elements.text.focus(); return; }
      if (!REMOTE) { toast('Публикация новостей работает на сайте с сервером'); return; }
      var btn = newsForm.querySelector('button[type=submit]');
      setBtnBusy(btn, true, 'Публикуем…');
      apiRequest('POST', '/api/admin/news', { title: title, text: text, channelId: channelId }, auth.token).then(function (res) {
        setBtnBusy(btn, false, 'Опубликовать');
        adminNews = Array.isArray(res.news) ? res.news : adminNews;
        newsList = adminNews.slice();
        renderAdminNews();
        renderNews();
        newsForm.reset();
        var msg = 'Новость опубликована на сайте';
        if (res.discordPosted) msg = 'Новость опубликована на сайте и в Discord';
        else if (res.discordError) msg = 'Новость на сайте, но Discord: ' + res.discordError;
        toast(msg);
      }).catch(function (err) {
        setBtnBusy(btn, false, 'Опубликовать');
        handleAdminError(err);
      });
    });
  }

  var adminNewsHost = $('#admin-news');
  if (adminNewsHost) {
    adminNewsHost.addEventListener('click', function (e) {
      var delBtn = e.target.closest('[data-delete-news]');
      if (!delBtn) return;
      var id = delBtn.getAttribute('data-delete-news');
      if (!REMOTE) { toast('Удаление новостей работает на сайте с сервером'); return; }
      if (!window.confirm('Удалить новость? Она исчезнет с сайта и из Discord (если была опубликована там).')) return;
      delBtn.disabled = true;
      apiRequest('DELETE', '/api/admin/news', { id: id }, auth.token).then(function (res) {
        adminNews = Array.isArray(res.news) ? res.news : adminNews.filter(function (n) { return n.id !== id; });
        newsList = adminNews.slice();
        renderAdminNews();
        renderNews();
        toast('Новость удалена');
      }).catch(function (err) {
        delBtn.disabled = false;
        handleAdminError(err);
      });
    });
  }

  /* Данные */

  $('#password-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (REMOTE) {
      toast('Пароль админ-меню теперь — пароль твоего аккаунта');
      return;
    }
    var input = $('#new-password');
    var value = input.value;
    if (value.length < 4) {
      toast('Пароль должен быть не короче 4 символов');
      input.focus();
      return;
    }
    state.password = value;
    saveLocal();
    input.value = '';
    toast('Пароль админ-меню изменён');
  });

  $('#btn-export').addEventListener('click', function () {
    var payload = JSON.stringify({ members: state.members, applications: state.applications, counter: state.counter }, null, 2);
    var blob = new Blob([payload], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'rayt-famq-data-' + todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Файл с данными сформирован');
  });

  $('#import-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.members) || !Array.isArray(parsed.applications)) {
          throw new Error('bad shape');
        }
        if (!window.confirm('Заменить текущие заявки и состав данными из файла?')) return;
        editingMemberId = null;
        addingMember = false;

        if (REMOTE) {
          apiRequest('POST', '/api/admin/import', { members: parsed.members, applications: parsed.applications, counter: parsed.counter }, auth.token)
            .then(function (data) {
              applyRemoteData(data);
              toast('Данные загружены из файла');
            })
            .catch(handleAdminError);
          return;
        }

        state = normalizeState(parsed);
        saveLocal();
        renderAll();
        toast('Данные загружены из файла');
      } catch (err) {
        toast('Не удалось прочитать файл: это не резервная копия Rayt FAMQ');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  $('#btn-demo').addEventListener('click', function () {
    if (!window.confirm('Добавить демо-участников и демо-анкеты? Вымышленные записи появятся в составе и в анкетах.')) return;

    if (REMOTE) {
      apiRequest('POST', '/api/admin/demo', {}, auth.token)
        .then(function (data) {
          applyRemoteData(data);
          toast('Демо-данные добавлены');
        })
        .catch(handleAdminError);
      return;
    }

    var demoMembers = [
      { nick: 'Mila_Storm', role: 'deputy', statik: '48213', since: '2026-11-02' },
      { nick: 'Dex_Wright', role: 'main', statik: '19074', since: '2026-11-18' },
      { nick: 'Kira_Blade', role: 'main', statik: '60552', since: '2026-12-01' },
      { nick: 'Omar_Drift', role: 'academy', statik: '73810', since: '2026-12-20' }
    ];
    demoMembers.forEach(function (m) {
      if (state.members.some(function (x) { return x.nick.toLowerCase() === m.nick.toLowerCase(); })) return;
      state.members.push({ id: uid(), nick: m.nick, role: m.role, statik: m.statik, since: m.since });
    });
    var demoApps = [
      { nick: 'Alex_River', statik: '55120', age: '19', hours: '5', experience: '1–3 года', families: 'Нет', contact: '@alexriver', about: 'Играю год, люблю капты и фарм. Готов закрывать онлайн вечерами и слушать старших.' },
      { nick: 'Nina_Frost', statik: '88431', age: '23', hours: '3', experience: 'До 1 года', families: 'Была в одной маленькой семье, разошлись', contact: '@ninafrost', about: 'Спокойная, без токсика. Хочу расти до Main и помогать академии.' }
    ];
    demoApps.forEach(function (a) {
      if (state.members.some(function (x) { return x.nick.toLowerCase() === a.nick.toLowerCase(); })) return;
      if (state.applications.some(function (x) { return x.status === 'pending' && x.nick.toLowerCase() === a.nick.toLowerCase(); })) return;
      state.counter += 1;
      state.applications.push({
        id: uid(),
        code: 'RF-' + String(state.counter).padStart(4, '0'),
        nick: a.nick,
        statik: a.statik,
        age: a.age,
        hours: a.hours,
        experience: a.experience,
        families: a.families,
        contact: a.contact,
        about: a.about,
        createdAt: new Date().toISOString(),
        status: 'pending',
        role: null,
        decidedAt: null
      });
    });
    saveLocal();
    renderAll();
    toast('Демо-данные добавлены');
  });

  $('#btn-reset').addEventListener('click', function () {
    if (!window.confirm('Сбросить всё: удалить все заявки и весь состав? Это действие нельзя отменить.')) return;

    if (REMOTE) {
      apiRequest('POST', '/api/admin/reset', {}, auth.token)
        .then(function (data) {
          applyRemoteData(data);
          toast('Данные сброшены к начальному состоянию');
        })
        .catch(handleAdminError);
      return;
    }

    state = defaultState();
    editingMemberId = null;
    addingMember = false;
    saveLocal();
    renderAll();
    toast('Данные сброшены к начальному состоянию');
  });

  function renderModeNote() {
    var el = $('#mode-info');
    if (el) {
      el.innerHTML = REMOTE
        ? 'Общий режим: сайт подключён к серверу <code>' + esc(API_BASE) + '</code>. Заявки и состав видны всем посетителям.'
        : 'Локальный режим: заявки и состав хранятся только в этом браузере. Чтобы сайт работал для всех, укажите адрес API в config.js (инструкция в README).';
    }
    var warning = $('#storage-warning');
    if (warning) warning.hidden = REMOTE || storageAvailable;
    var pwBlock = $('#password-block');
    if (pwBlock) pwBlock.hidden = REMOTE;
    var loginNote = $('#admin-login-note');
    if (loginNote) {
      loginNote.textContent = REMOTE
        ? 'Подтверди пароль от своего аккаунта на сайте, чтобы управлять заявками и составом семьи.'
        : 'Введите пароль, чтобы рассматривать заявки и управлять составом семьи.';
    }
  }

  function renderAdmin() {
    if (!adminBody || adminBody.hidden) return;
    renderApps();
    renderMembers();
    renderAdminNews();
    renderAdminAudit();
    renderModeNote();
  }

  /* Синхронизация между вкладками (локальный режим) */
  window.addEventListener('storage', function (e) {
    if (REMOTE || e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      state = normalizeState(JSON.parse(e.newValue));
      renderAll();
    } catch (err) { /* игнорируем некорректные данные */ }
  });

  /* Галерея: просмотр фото */

  (function bindGallery() {
    var grid = $('#gallery-grid');
    var box = $('#lightbox');
    var img = $('#lightbox-img');
    if (!grid || !box || !img) return;
    function closeLightbox() {
      box.hidden = true;
      img.src = '';
      document.body.classList.remove('is-locked');
    }
    grid.addEventListener('click', function (e) {
      var item = e.target.closest('.gallery__item[data-full]');
      if (!item) return;
      var src = item.getAttribute('data-full');
      if (!src) return;
      var thumb = item.querySelector('img');
      img.src = src;
      img.alt = thumb ? thumb.getAttribute('alt') || '' : 'Фото из жизни семьи Rayt FAMQ';
      box.hidden = false;
      document.body.classList.add('is-locked');
    });
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-close-lightbox]')) closeLightbox();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !box.hidden) closeLightbox();
    });
  })();

  /* Новогодняя тема: снежинки и таймер до Нового года */
  function initSnow() {
    if (!document.body) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var layer = document.createElement('div');
    layer.className = 'snow';
    layer.setAttribute('aria-hidden', 'true');
    var chars = ['❄', '❅', '❆', '❄'];
    var count = Math.max(18, Math.min(42, Math.round((window.innerWidth || 1200) / 40)));
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var flake = document.createElement('span');
      flake.className = 'snow__flake';
      flake.textContent = chars[i % chars.length];
      flake.style.setProperty('--x', (Math.random() * 100).toFixed(2) + 'vw');
      flake.style.setProperty('--size', (8 + Math.random() * 18).toFixed(1) + 'px');
      flake.style.setProperty('--op', (0.25 + Math.random() * 0.5).toFixed(2));
      flake.style.setProperty('--dur', (9 + Math.random() * 15).toFixed(1) + 's');
      flake.style.setProperty('--delay', (-Math.random() * 24).toFixed(1) + 's');
      flake.style.setProperty('--drift', ((Math.random() * 2 - 1) * 16).toFixed(1) + 'vw');
      flake.style.setProperty('--spin', (Math.random() * 540 - 270).toFixed(0) + 'deg');
      frag.appendChild(flake);
    }
    layer.appendChild(frag);
    document.body.appendChild(layer);
  }

  function initNewYear() {
    var root = $('#ny-greet');
    if (!root) return;
    var out = {
      days: $('[data-ny="days"]', root),
      hours: $('[data-ny="hours"]', root),
      minutes: $('[data-ny="minutes"]', root),
      seconds: $('[data-ny="seconds"]', root)
    };
    var titleEl = $('#ny-title', root);
    var labelEl = $('#ny-countdown-label', root);
    var MSK = 3 * 3600 * 1000;
    var lastKey = '';

    function pad(n) { return n < 10 ? '0' + n : String(n); }

    function tick() {
      var now = new Date();
      var nowMs = now.getTime();
      var utcYear = now.getUTCFullYear();
      var nyStart = Date.UTC(utcYear, 0, 1) - MSK;
      var sinceNy = nowMs - nyStart;
      var holiday = sinceNy >= 0 && sinceNy < 86400000;

      var target = Date.UTC(utcYear, 11, 31, 21, 0, 0);
      if (nowMs >= target) target = Date.UTC(utcYear + 1, 11, 31, 21, 0, 0);
      var diff = holiday ? 0 : Math.max(0, target - nowMs);

      var d = Math.floor(diff / 86400000);
      var h = Math.floor((diff % 86400000) / 3600000);
      var m = Math.floor((diff % 3600000) / 60000);
      var s = Math.floor((diff % 60000) / 1000);
      var key = pad(d) + ':' + pad(h) + ':' + pad(m) + ':' + pad(s) + ':' + (holiday ? '1' : '0');
      if (key === lastKey) return;
      lastKey = key;

      if (out.days) out.days.textContent = pad(d);
      if (out.hours) out.hours.textContent = pad(h);
      if (out.minutes) out.minutes.textContent = pad(m);
      if (out.seconds) out.seconds.textContent = pad(s);
      root.classList.toggle('is-holiday', holiday);
      if (titleEl) titleEl.textContent = holiday ? 'С Новым годом!' : 'С наступающим Новым годом!';
      if (labelEl) labelEl.textContent = holiday ? 'Праздник уже наступил' : 'До Нового года осталось';
    }

    tick();
    setInterval(tick, 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tick();
    });
  }

  if ('serviceWorker' in navigator && REMOTE) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  initSnow();
  initNewYear();
  renderModeNote();
  renderTicker();
  initAuth();
  if (REMOTE) {
    refreshPublic();
    refreshNews();
    refreshEvents();
  } else {
    renderNews();
    renderEvents();
    renderAll();
  }
  if (window.location.hash === '#events') setEventsView(true);
  else if (window.location.hash === '#roster') setRosterView(true);
})();
