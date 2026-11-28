/* Twitch-клиент: официальный embed + IRC-чат + GQL + 7TV */
(() => {
  "use strict";

  const IRC_URL = "wss://irc-ws.chat.twitch.tv:443";
  const TWITCH_CDN = "https://static-cdn.jtvnw.net/emoticons/v2";
  const GQL_URL = "https://gql.twitch.tv/gql";
  const CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
  const TV7 = "https://7tv.io/v3";

  const DEFAULT_FOLLOWS = [
    "bratishkinoff", "morphe_ya", "sasavot", "drakeoffc", "mokrivskiy192",
    "leva2k", "imdankar", "frametamer666", "nonamelikethis", "avemi11",
    "lota", "stintik", "clean_killl", "5opka", "v0kky",
    "bek1sh_alya", "evelone2004", "inflame_dt", "zxcursed", "kopsteep",
    "murzofix", "mark_d8_", "xah0b", "cacto0o", "lizabaktt", "leron_baron",
    "mrbilioner", "markl1nck", "gagik", "nektaw", "andrey_gaidulean",
    "shadowkekw", "anarabdullaev", "paradeev1ch", "mokrivskyi", "dangerlyoha",
    "adam_mcline",
  ];
  const RU_CHANNELS = [
    "bratishkinoff", "morphe_ya", "sasavot", "drakeoffc", "mokrivskiy192", "leva2k",
    "imdankar", "frametamer666", "nonamelikethis", "avemi11", "lota", "stintik",
    "clean_killl", "5opka", "v0kky", "busters", "mellstroy", "gusev", "timofey",
    "sova", "yayoyohime", "kekc", "shadowkekw", "dianarice",
  ];
  const PALETTE = [
    "#FF0000", "#0000FF", "#00FF00", "#B22222", "#FF7F50", "#9ACD32", "#FF4500",
    "#2E8B57", "#DAA520", "#D2691E", "#5F9EA0", "#1E90FF", "#FF69B4", "#8A2BE2", "#00FF7F",
  ];
  const ROLE_ORDER = [
    ["staff", "1"], ["broadcaster", "1"], ["moderator", "1"], ["vip", "1"], ["partner", "1"],
    ["subscriber", null], ["founder", null], ["premium", "1"],
    ["turbo", "1"], ["subgifter", "1"], ["bits", "100"],
  ];
  const PARTNER_BADGE_URL = "https://static-cdn.jtvnw.net/badges/v1/d12a2e27-16f6-41d0-ab77-b780518f00a3/1";
  const VERIFIED_SVG =
    '<svg class="verified" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#9147ff"/><path d="M5.6 10.3l2.9 2.9 5.9-6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const QICONS = {
    delete: '<svg viewBox="0 0 20 20"><path d="M7 2h6l1 2h3v2H3V4h3l1-2zm-3 5h12l-1 11H5L4 7z"/></svg>',
    timeout: '<svg viewBox="0 0 20 20"><path d="M10 2a8 8 0 100 16 8 8 0 000-16zm1 4v4.6l3 1.8-1 1.7-4-2.4V6h2z"/></svg>',
    ban: '<svg viewBox="0 0 20 20"><path d="M10 2a8 8 0 100 16 8 8 0 000-16zm0 2a6 6 0 014.9 9.4L5.6 5.1A6 6 0 0110 4zm0 12a6 6 0 01-4.9-9.4l9.3 9.3A6 6 0 0110 16z"/></svg>',
  };

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cleanChannel = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 25);

  function hashStr(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }
  function humanDur(sec) {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d) return `${d} дн.`;
    if (h) return `${h} ч.`;
    if (m) return `${m} мин.`;
    return `${sec} сек.`;
  }
  function plural(n, one, few, many) {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }
  function fmtCount(n) {
    return Number(n || 0).toLocaleString("ru-RU");
  }
  function fmtCompact(n) {
    const v = Number(n || 0);
    if (v >= 1000000) return (v / 1000000).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " млн";
    if (v >= 1000) return (v / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " тыс.";
    return String(v);
  }
  function fmtViewers(n) {
    if (n == null) return "";
    return `${fmtCount(n)} ${plural(n, "зритель", "зрителя", "зрителей")}`;
  }
  function fmtUptime(startedAt) {
    if (!startedAt) return "";
    const ms = Date.now() - new Date(startedAt).getTime();
    if (!(ms > 0)) return "";
    const total = Math.floor(ms / 60000);
    const h = Math.floor(total / 60);
    const m = total % 60;
    return h ? `В эфире ${h} ч ${m} мин` : `В эфире ${m} мин`;
  }
  function fmtDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      return "";
    }
  }
  function fmtTime(ts) {
    try {
      return new Date(ts).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return "";
    }
  }

  /* ---------------- состояние ---------------- */
  const state = {
    channel: "",
    roomId: null,
    ws: null,
    reconnect: 0,
    globalBadges: {},
    channelBadges: {},
    follows: [],
    info: {},
    emotes7tv: new Map(),
    tv7Global: new Map(),
    tv7Channel: new Map(),
    messageUsers: new Map(),
    me: {
      login: "boOorld",
      name: "boOorld",
      avatar: "https://static-cdn.jtvnw.net/jtv_user_pictures/0b756f6f-3aaa-4152-970a-db937921c0bf-profile_image-300x300.png",
      color: "#9147ff",
      months: 3,
      followers: null,
      roles: {
        broadcaster: false, moderator: false, leadmod: false, vip: false, partner: false,
        verified: false, staff: false, subscriber: false, founder: false,
        premium: false, turbo: false, subgifter: false, bits: false,
      },
    },
    bans: new Map(),
    localMods: new Map(),
    settings: { timestamps: false, mentions: true },
    chatSettings: { slow: 0, subs: false, followers: false, emoteOnly: false, unique: false },
    pinned: null,
    forceOffline: false,
    lastLocalSend: 0,
    lastChatText: "",
    sidebarLimit: 10,
    activeLimit: 6,
    msgTimes: [],
    atBottom: true,
    infoToken: 0,
    subscribed: new Set(),
  };

  /* ---------------- DOM ---------------- */
  const el = {
    home: $("#home"), homeGrid: $("#homeGrid"), streamSection: $(".stream"),
    topAvatar: $("#topAvatar"), topAvatarWrap: $("#topAvatarWrap"),
    channelList: $("#channelList"), sidebar: $("#sidebar"), layout: $("#layout"),
    player: $("#player"), playerWrap: $("#playerWrap"),
    playerOffline: $("#playerOffline"), offlineAvatar: $("#offlineAvatar"),
    offlineTitle: $("#offlineTitle"),
    streamAvatar: $("#streamAvatar"), streamAvatarFallback: $("#streamAvatarFallback"),
    streamChannel: $("#streamChannel"), streamTitle: $("#streamTitle"),
    streamGame: $("#streamGame"), streamViewers: $("#streamViewers"),
    streamUptime: $("#streamUptime"), streamLive: $("#streamLive"),
    streamVerified: $("#streamVerified"), aboutText: $("#aboutText"),
    chatBody: $("#chatBody"), chatConn: $("#chatConn"), chatRate: $("#chatRate"),
    pinned: $("#pinned"), pinnedText: $("#pinnedText"), unpinBtn: $("#unpinBtn"),
    emoteBtn: $("#emoteBtn"),
    resumeBtn: $("#resumeBtn"), composer: $("#composer"), chatInput: $("#chatInput"),
    composerCount: $("#composerCount"), sendBtn: $("#sendBtn"),
    meAvatar: $("#meAvatar"), meName: $("#meName"), meBadges: $("#meBadges"),
    meRoleLabel: $("#meRoleLabel"), roleBtn: $("#roleBtn"),
    rolePanel: $("#rolePanel"), roleClose: $("#roleClose"),
    rpAvatar: $("#rpAvatar"), rpName: $("#rpName"), rpBadges: $("#rpBadges"),
    rpNameInput: $("#rpNameInput"), rpAvatarInput: $("#rpAvatarInput"),
    rpColor: $("#rpColor"), rpMonths: $("#rpMonths"), rpRoles: $("#rpRoles"),
    rpNote: $("#rpNote"), roleReset: $("#roleReset"),
    modPanelBtn: $("#modPanelBtn"), modPanel: $("#modPanel"),
    modClose: $("#modClose"), modBody: $("#modBody"),
    chatSettingsBtn: $("#chatSettingsBtn"), searchForm: $("#searchForm"),
    searchInput: $("#searchInput"), notifDot: $("#notifDot"),
    bellBtn: $("#bellBtn"), whisperBtn: $("#whisperBtn"), bitsBtn: $("#bitsBtn"),
    subBtn: $("#subBtn"), heartBtn: $("#heartBtn"), bellChannelBtn: $("#bellChannelBtn"),
    collapseBtn: $("#collapseBtn"), navBrowse: $("#navBrowse"),
    navWatch: $("#navWatch"), navMore: $("#navMore"), logoBtn: $("#logoBtn"),
    followedLink: $("#followedLink"),
    dirModal: $("#dirModal"), dirGrid: $("#dirGrid"), dirClose: $("#dirClose"),
    sidebarMore: $("#sidebarMore"),
    activeList: $("#activeList"), activeMore: $("#activeMore"),
    alsoList: $("#alsoList"), alsoTitle: $("#alsoTitle"),
    oauthModal: $("#oauthModal"), oauthClose: $("#oauthClose"), oauthSetup: $("#oauthSetup"),
    oauthConnected: $("#oauthConnected"), oauthAvatar: $("#oauthAvatar"), oauthUserName: $("#oauthUserName"),
    oauthUserSub: $("#oauthUserSub"), oauthClientId: $("#oauthClientId"), oauthClientSecret: $("#oauthClientSecret"),
    oauthSave: $("#oauthSave"), oauthAllow: $("#oauthAllow"), oauthSync: $("#oauthSync"),
    oauthLogout: $("#oauthLogout"), oauthError: $("#oauthError"), oauthUri: $("#oauthUri"),
    oauthTitle: $("#oauthTitle"), oauthSub: $("#oauthSub"),
    toasts: $("#toasts"),
  };

  /* ---------------- утилиты UI ---------------- */
  function toast(text) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = text;
    el.toasts.appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transition = "opacity .2s";
      setTimeout(() => t.remove(), 220);
    }, 2400);
  }

  function avatarEl(node, name, url, color) {
    if (!node) return;
    if (url) {
      node.innerHTML = `<img src="${esc(url)}" alt="">`;
      node.style.background = "#26262c";
    } else {
      node.textContent = (name || "?").slice(0, 1).toUpperCase();
      node.style.background = color || "#9147ff";
      node.style.color = "#fff";
    }
  }

  function channelAvatarHtml(login, name, url, cls) {
    const initial = esc((name || login || "?").slice(0, 2).toUpperCase());
    if (url) return `<span class="${cls}"><img src="${esc(url)}" alt=""></span>`;
    const h = hashStr(login || name || "x") % 360;
    return `<span class="${cls}" style="background:linear-gradient(135deg,hsl(${h} 60% 42%),hsl(${(h + 60) % 360} 60% 28%))">${initial}</span>`;
  }

  /* ---------------- GQL ---------------- */
  async function gql(query, variables) {
    const r = await fetch(GQL_URL, {
      method: "POST",
      headers: { "Client-Id": CLIENT_ID, "Content-Type": "text/plain" },
      body: JSON.stringify({ query, variables }),
    });
    if (!r.ok) throw new Error("gql " + r.status);
    const j = await r.json();
    if (j.errors && !j.data) throw new Error(j.errors[0]?.message || "gql error");
    return j.data || {};
  }

  const CH_QUERY =
    "query($l:String!){user(login:$l){id login displayName profileImageURL(width:300) description createdAt followers{totalCount} stream{viewersCount createdAt game{displayName} title}}}";

  async function fetchChannel(login) {
    const d = await gql(CH_QUERY, { l: login });
    return d.user || null;
  }

  async function fetchMany(logins) {
    const list = logins.map(cleanChannel).filter(Boolean);
    if (!list.length) return {};
    const out = {};
    const chunks = [];
    for (let i = 0; i < list.length; i += 12) chunks.push(list.slice(i, i + 12));
    const results = await Promise.all(chunks.map((chunk) => {
      const parts = chunk
        .map((l, i) => `a${i}:user(login:"${l}"){login displayName profileImageURL(width:70) stream{viewersCount game{displayName}}}`)
        .join(" ");
      return gql(`query{${parts}}`).catch(() => ({}));
    }));
    results.forEach((d, ci) => {
      chunks[ci].forEach((l, i) => {
        const u = d[`a${i}`];
        if (u) out[l] = u;
      });
    });
    return out;
  }

  /* ---------------- бейджи ---------------- */
  // Бейджи загружаются через /api (обход CORS/DNS).
  // На статичном хостинге тех же данных нет — берём напрямую с api.ivr.fi.
  async function fetchBadgesJson(localUrl, directUrl) {
    try {
      const r = await fetch(localUrl);
      if (r.ok) return await r.json();
    } catch (e) { /* статичный хостинг */ }
    const r2 = await fetch(directUrl);
    if (!r2.ok) throw new Error("badges " + r2.status);
    return await r2.json();
  }

  async function loadGlobalBadges() {
    try {
      const j = await fetchBadgesJson("/api/badges/global", "https://api.ivr.fi/v2/twitch/badges/global");
      const map = {};
      if (Array.isArray(j)) {
        for (const set of j) {
          if (!set || !set.set_id) continue;
          map[set.set_id] = {};
          for (const v of set.versions || []) {
            map[set.set_id][String(v.id)] = {
              url: v.image_url_1x || v.image_url_2x,
              title: v.title || set.set_id,
            };
          }
        }
      } else if (j && j.badge_sets) {
        for (const [key, set] of Object.entries(j.badge_sets)) {
          map[key] = {};
          for (const [vid, v] of Object.entries(set.versions || {})) {
            map[key][vid] = { url: v.image_url_1x || v.image_url_2x, title: v.title || key };
          }
        }
      }
      state.globalBadges = map;
    } catch (e) {
      console.warn("badges", e);
    }
  }

  async function loadChannelBadges(roomId) {
    if (!roomId) return;
    const token = roomId;
    try {
      const j = await fetchBadgesJson(
        `/api/badges/channel?id=${encodeURIComponent(roomId)}`,
        `https://api.ivr.fi/v2/twitch/badges/channel?id=${encodeURIComponent(roomId)}`
      );
      if (state.roomId !== token) return;
      const map = {};
      if (j && j.badge_sets) {
        for (const [key, set] of Object.entries(j.badge_sets)) {
          map[key] = {};
          for (const [vid, v] of Object.entries(set.versions || {})) {
            if (v.image_url_1x) map[key][vid] = { url: v.image_url_1x, title: v.title || key };
          }
        }
      }
      state.channelBadges = map;
    } catch (e) {
      console.warn("channel badges", e);
    }
  }

  function badgeFor(set, ver) {
    const src = state.channelBadges[set] || state.globalBadges[set];
    if (!src) return null;
    const v = String(ver == null ? "1" : ver);
    if (src[v]) return src[v];
    const nums = Object.keys(src).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
    const n = parseInt(v, 10);
    if (nums.length && !Number.isNaN(n)) {
      let pick = nums[0];
      for (const x of nums) if (x <= n) pick = x;
      return src[String(pick)] || null;
    }
    const first = Object.keys(src)[0];
    return first ? src[first] : null;
  }

  function badgeHtml(set, ver) {
    const b = badgeFor(set, ver);
    if (!b || !b.url) return "";
    return `<img class="badge" src="${esc(b.url)}" alt="${esc(b.title)}" title="${esc(b.title)}">`;
  }

  function previewBadgeHtml(set, ver, label) {
    const b = badgeFor(set, ver);
    if (b && b.url) return `<img class="badge" src="${esc(b.url)}" alt="${esc(b.title)}" title="${esc(b.title)}">`;
    if (set === "partner") return `<img class="badge" src="${PARTNER_BADGE_URL}" alt="Партнёр" title="Партнёр">`;
    return `<span class="badge-fb" title="${esc(label || set)}">${esc((label || set).slice(0, 4).toUpperCase())}</span>`;
  }

  /* ---------------- 7TV ---------------- */
  function tv7Url(emote) {
    try {
      const host = emote.data?.host || emote.host;
      if (!host) return "";
      let base = host.url || "";
      if (base.startsWith("//")) base = "https:" + base;
      const files = host.files || [];
      const pref = ["WEBP", "AVIF", "PNG", "GIF"];
      let file = null;
      for (const fmt of pref) {
        file = files.find((f) => f.format === fmt && (f.name.includes("2x") || f.name.includes("1x")));
        if (file) break;
      }
      if (!file) file = files[0];
      return file ? `${base}/${file.name}` : "";
    } catch (e) {
      return "";
    }
  }

  function tv7Index(json) {
    const map = new Map();
    const emotes = json?.emotes || json?.emote_set?.emotes || [];
    for (const e of emotes) {
      const name = e.name || e.data?.name;
      const url = tv7Url(e);
      if (name && url) map.set(name, url);
    }
    return map;
  }

  async function load7tv(roomId, userTwitchId) {
    const [globalRes, channelRes, meRes] = await Promise.allSettled([
      fetch(`${TV7}/emote-sets/global`).then((r) => r.json()),
      roomId ? fetch(`${TV7}/users/twitch/${roomId}`).then((r) => r.json()) : Promise.resolve(null),
      userTwitchId ? fetch(`${TV7}/users/twitch/${userTwitchId}`).then((r) => r.json()) : Promise.resolve(null),
    ]);
    const g = globalRes.status === "fulfilled" ? tv7Index(globalRes.value) : new Map();
    const c = channelRes.status === "fulfilled" ? tv7Index(channelRes.value) : new Map();
    const m = meRes.status === "fulfilled" ? tv7Index(meRes.value) : new Map();
    state.tv7Global = g;
    state.tv7Channel = c;
    state.emotes7tv = new Map([...g, ...c, ...m]);
  }

  /* ---------------- профиль ---------------- */
  function saveMe() {
    try {
      localStorage.setItem("twitchsim.me.v2", JSON.stringify(state.me));
    } catch (e) { /* ignore */ }
  }

  function loadMe() {
    try {
      const raw = localStorage.getItem("twitchsim.me.v2");
      if (raw) {
        const j = JSON.parse(raw);
        state.me = { ...state.me, ...j, roles: { ...state.me.roles, ...(j.roles || {}) } };
      }
      const s = localStorage.getItem("twitchsim.settings.v1");
      if (s) state.settings = { ...state.settings, ...JSON.parse(s) };
      const f = localStorage.getItem("twitchsim.follows.v1");
      if (f) state.follows = JSON.parse(f);
      const sub = localStorage.getItem("twitchsim.subs.v1");
      if (sub) state.subscribed = new Set(JSON.parse(sub));
    } catch (e) { /* ignore */ }
    if (!Array.isArray(state.follows) || !state.follows.length) state.follows = DEFAULT_FOLLOWS.slice();
    if (!state.me.name) state.me.name = "boOorld";
    if (!state.me.login) state.me.login = "boOorld";
  }

  function syncSubBtn() {
    const on = !!state.channel && state.subscribed.has(state.channel);
    if (!el.subBtn) return;
    el.subBtn.textContent = on ? "Вы подписаны" : "Подписаться";
    el.subBtn.classList.toggle("subscribed", on);
  }
  function saveSubs() {
    try { localStorage.setItem("twitchsim.subs.v1", JSON.stringify([...state.subscribed])); } catch (e) { /* ignore */ }
  }

  function isMod() {
    return !!(state.me.roles.staff || state.me.roles.moderator || state.me.roles.leadmod || state.me.roles.broadcaster);
  }
  function isLead() {
    return !!(state.me.roles.staff || state.me.roles.leadmod || state.me.roles.broadcaster);
  }
  function isStaff() {
    return !!state.me.roles.staff;
  }
  function roleLabel() {
    if (state.me.roles.staff) return "Сотрудник Twitch";
    if (state.me.roles.broadcaster) return "Стример";
    if (state.me.roles.leadmod) return "Ведущий модератор";
    if (state.me.roles.moderator) return "Модератор";
    if (state.me.roles.vip) return "VIP";
    return "Зритель";
  }
  function roleBadges() {
    const out = [];
    for (const [set, fixed] of ROLE_ORDER) {
      if (!state.me.roles[set]) continue;
      out.push({ set, ver: fixed == null ? String(Math.max(1, Number(state.me.months) || 1)) : fixed });
    }
    if (state.me.roles.leadmod) out.splice(1, 0, { set: "lead_moderator", ver: "1" });
    return out;
  }

  function syncMeUI() {
    const name = state.me.name || "boOorld";
    el.meName.textContent = name;
    el.rpName.textContent = name;
    el.meRoleLabel.textContent = roleLabel();
    avatarEl(el.meAvatar, name, state.me.avatar, state.me.color);
    avatarEl(el.rpAvatar, name, state.me.avatar, state.me.color);
    avatarEl(el.topAvatar, name, state.me.avatar, state.me.color);
    const badges = roleBadges().map((b) => previewBadgeHtml(b.set, b.ver, b.set)).join("");
    // Партнёрам показываем значок партнёра, а не галочку
    const check = state.me.roles.verified && !state.me.roles.partner ? VERIFIED_SVG : "";
    el.meBadges.innerHTML = badges + check;
    el.rpBadges.innerHTML = badges + check;
    el.rpNameInput.value = name;
    el.rpAvatarInput.value = state.me.avatar || "";
    el.rpColor.value = state.me.color || "#9147ff";
    el.rpMonths.value = state.me.months || 1;
    for (const cb of el.rpRoles.querySelectorAll("input[data-role]")) cb.checked = !!state.me.roles[cb.dataset.role];
    el.rpNote.textContent = isStaff()
      ? "Сотрудник Twitch: полный контроль над стримом и чатом — любые сообщения, баны, название, категория, остановка эфира."
      : isMod()
      ? "Мод-инструменты включены: при наведении на сообщение появятся кнопки удаления, тайм-аута и бана."
      : "Выбери «Модератор» или «Стример», чтобы включить мод-инструменты.";
    document.body.classList.toggle("mod-mode", isMod());
    saveMe();
  }

  /* ---------------- IRC ---------------- */
  function unescapeTag(v) {
    return v.replace(/\\s/g, " ").replace(/\\:/g, ";").replace(/\\\\/g, "\\").replace(/\\r/g, "\r").replace(/\\n/g, "\n");
  }

  function parseIrc(line) {
    let rest = line;
    const tags = {};
    if (rest.charAt(0) === "@") {
      const i = rest.indexOf(" ");
      const raw = rest.slice(1, i);
      rest = rest.slice(i + 1);
      for (const part of raw.split(";")) {
        const eq = part.indexOf("=");
        if (eq < 0) tags[part] = "";
        else tags[part.slice(0, eq)] = unescapeTag(part.slice(eq + 1));
      }
    }
    let prefix = null;
    if (rest.charAt(0) === ":") {
      const i = rest.indexOf(" ");
      prefix = rest.slice(1, i);
      rest = rest.slice(i + 1);
    }
    let trailing = null;
    const ci = rest.indexOf(" :");
    if (ci >= 0) {
      trailing = rest.slice(ci + 2);
      rest = rest.slice(0, ci);
    }
    const parts = rest.trim().split(/\s+/).filter(Boolean);
    const command = parts.shift() || "";
    const params = parts;
    if (trailing !== null) params.push(trailing);
    return { tags, prefix, command, params };
  }

  function setConn(status) {
    el.chatConn.className = "chat-conn " + (status === "on" ? "on" : status === "wait" ? "wait" : "bad");
    el.chatConn.title = status === "on" ? "Чат подключён" : status === "wait" ? "Подключение…" : "Нет соединения";
  }

  function connect(channel) {
    closeWs();
    setConn("wait");
    let ws;
    try {
      ws = new WebSocket(IRC_URL);
    } catch (e) {
      setConn("bad");
      return;
    }
    state.ws = ws;
    ws.onopen = () => {
      try {
        ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
        ws.send("PASS SCHMOOPIIE");
        ws.send("NICK justinfan" + (10000 + Math.floor(Math.random() * 80000)));
        ws.send("JOIN #" + channel);
      } catch (e) { /* ignore */ }
    };
    ws.onmessage = (ev) => {
      for (const line of String(ev.data || "").split("\r\n")) if (line) handleLine(line);
    };
    ws.onerror = () => setConn("bad");
    ws.onclose = () => {
      setConn("bad");
      if (state.channel !== channel) return;
      const delay = Math.min(20000, 800 * Math.pow(2, Math.min(5, state.reconnect++)));
      setTimeout(() => { if (state.channel === channel) connect(channel); }, delay);
    };
  }

  function closeWs() {
    if (state.ws) {
      try {
        state.ws.onclose = null;
        state.ws.onmessage = null;
        state.ws.close();
      } catch (e) { /* ignore */ }
      state.ws = null;
    }
  }

  function handleLine(line) {
    if (line === "PING" || line.startsWith("PING ")) {
      try { state.ws && state.ws.send("PONG :tmi.twitch.tv"); } catch (e) { /* ignore */ }
      return;
    }
    const m = parseIrc(line);
    const { tags, prefix, command, params } = m;
    if (command === "001") {
      setConn("on");
      state.reconnect = 0;
      return;
    }
    if (command === "ROOMSTATE") {
      if (tags["room-id"] && tags["room-id"] !== state.roomId) {
        state.roomId = tags["room-id"];
        loadChannelBadges(state.roomId);
        load7tv(state.roomId, state.me.id).then(() => { /* эмоции догрузятся для новых сообщений */ });
      }
      return;
    }
    if (command === "PRIVMSG") return onPrivmsg(tags, prefix, params);
    if (command === "USERNOTICE") return onUsernotice(tags, prefix, params);
    if (command === "CLEARCHAT") return onClearchat(tags, params);
    if (command === "CLEARMSG") return onClearmsg(tags, prefix);
    if (command === "NOTICE") {
      const text = params[params.length - 1] || "";
      if (text) systemMsg(text, /error|suspended|banned/i.test(tags["msg-id"] || "") ? "warn" : "");
      return;
    }
    if (command === "RECONNECT") {
      closeWs();
      setConn("wait");
      setTimeout(() => connect(state.channel), 300);
    }
  }

  /* ---------------- чат ---------------- */
  function banOf(login) {
    const b = state.bans.get(login);
    if (!b) return null;
    if (b.until && b.until <= Date.now()) {
      state.bans.delete(login);
      expireMuteMarkup(login);
      renderModPanel();
      return null;
    }
    return b;
  }
  function isBanned(login) {
    const b = banOf(login);
    return !!(b && b.src === "twitch");
  }

  function muteNote(b) {
    return b.until ? "замучен на " + humanDur(Math.max(1, Math.round((b.until - Date.now()) / 1000))) : "забанен";
  }

  function applyMuteMarkup(login, b) {
    for (const node of el.chatBody.querySelectorAll(`.msg[data-login="${CSS.escape(login)}"]`)) {
      node.classList.add("is-muted");
      if (!node.querySelector(".mute-note")) {
        const note = document.createElement("span");
        note.className = "mute-note";
        note.textContent = muteNote(b);
        (node.querySelector(".msg-line") || node).appendChild(note);
      }
    }
  }

  function expireMuteMarkup(login) {
    for (const node of el.chatBody.querySelectorAll(`.msg[data-login="${CSS.escape(login)}"]`)) {
      node.classList.remove("is-muted");
      const note = node.querySelector(".mute-note");
      if (note) note.remove();
    }
  }

  function colorOf(tags, login) {
    if (tags.color) return tags.color;
    return PALETTE[hashStr(login) % PALETTE.length];
  }

  function parseBadges(raw) {
    if (!raw) return [];
    return raw.split(",").filter(Boolean).map((item) => {
      const i = item.indexOf("/");
      return i < 0 ? { set: item, ver: "1" } : { set: item.slice(0, i), ver: item.slice(i + 1) };
    });
  }

  function linkifyEscaped(h) {
    return h.replace(/(https?:\/\/[^\s<>"]+)/g, (u) => {
      const safe = u.replace(/&amp;/g, "&");
      return `<a class="chat-link" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${u}</a>`;
    });
  }

  function highlightMentions(h) {
    if (!state.settings.mentions || !state.me.name) return h;
    const re = new RegExp("@" + state.me.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    return h.replace(re, (mm) => `<span class="mention">${mm}</span>`);
  }

  function textPart(s) {
    return highlightMentions(linkifyEscaped(esc(s)));
  }

  function wordsPart(s) {
    return s
      .split(/(\s+)/)
      .map((tok) => {
        if (!tok) return "";
        if (/^\s+$/.test(tok)) return tok;
        const url = state.emotes7tv.get(tok);
        if (url) return `<img class="emote" src="${esc(url)}" alt="${esc(tok)}" title="${esc(tok)}">`;
        return textPart(tok);
      })
      .join("");
  }

  function formatText(text, emotes) {
    const ranges = [];
    if (emotes) {
      for (const part of emotes.split("/")) {
        const colon = part.indexOf(":");
        if (colon < 0) continue;
        const id = part.slice(0, colon);
        for (const seg of part.slice(colon + 1).split(",")) {
          const [a, b] = seg.split("-").map(Number);
          if (Number.isFinite(a) && Number.isFinite(b)) ranges.push({ id, a, b });
        }
      }
    }
    ranges.sort((x, y) => x.a - y.a);
    let out = "";
    let pos = 0;
    for (const r of ranges) {
      if (r.a < pos || r.b >= text.length) continue;
      out += wordsPart(text.slice(pos, r.a));
      const code = text.slice(r.a, r.b + 1);
      out += `<img class="emote" src="${TWITCH_CDN}/${encodeURIComponent(r.id)}/default/dark/1.0" alt="${esc(code)}" title="${esc(code)}">`;
      pos = r.b + 1;
    }
    out += wordsPart(text.slice(pos));
    return out;
  }

  function hasEmoteToken(text) {
    const tokens = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    return tokens.every((t) => state.emotes7tv.has(t) || /^[\p{Emoji}\u200d\ufe0f]+$/u.test(t));
  }

  function pushNode(node) {
    el.chatBody.appendChild(node);
    while (el.chatBody.childElementCount > 320) el.chatBody.removeChild(el.chatBody.firstElementChild);
    if (state.atBottom) el.chatBody.scrollTop = el.chatBody.scrollHeight;
    else el.resumeBtn.classList.remove("hidden");
  }

  function quickHtml() {
    return (
      `<span class="quick">` +
      `<button class="qbtn" type="button" data-q="delete" title="Удалить сообщение">${QICONS.delete}</button>` +
      `<button class="qbtn" type="button" data-q="timeout" title="Тайм-аут на 10 минут">${QICONS.timeout}</button>` +
      `<button class="qbtn danger" type="button" data-q="ban" title="Заблокировать">${QICONS.ban}</button>` +
      `</span>`
    );
  }

  function appendMessage(m) {
    const ban = m.login ? banOf(m.login) : null;
    if (ban && ban.src === "twitch") return;
    const muted = !!(ban && ban.src === "me");
    state.msgTimes.push(Date.now());
    if (state.msgTimes.length > 200) state.msgTimes.splice(0, state.msgTimes.length - 200);
    if (m.login) state.messageUsers.set(m.login, { name: m.name, color: m.color, avatar: m.avatar });

    const node = document.createElement("div");
    node.className = "msg" + (m.highlight ? " is-highlight" : "") + (muted ? " is-muted" : "");
    node.dataset.login = m.login || "";
    if (m.id) node.dataset.id = m.id;

    let badgeList = (m.badges || []).slice();
    if (m.login && state.localMods.has(m.login) && !badgeList.some((b) => b.set === "moderator" || b.set === "broadcaster")) {
      badgeList = [{ set: "moderator", ver: "1" }, ...badgeList];
    }
    const badges = badgeList.map((b) => badgeHtml(b.set, b.ver)).join("");
    const verified = m.verified && !badgeList.some((b) => b.set === "partner") ? VERIFIED_SVG : "";
    const crown = m.crown ? CROWN : "";
    const ts = state.settings.timestamps ? `<span class="ts">${fmtTime(m.ts)}</span>` : "";
    const reply = m.reply ? `<div class="msg-reply">ответ <b>@${esc(m.reply)}</b></div>` : "";

    node.innerHTML =
      reply +
      `<span class="msg-line">${ts}${badges}${verified}${crown}` +
      `<span class="name" data-user="${esc(m.login || "")}" style="color:${esc(m.color || "#efeff1")}">${esc(m.name)}</span>` +
      `<span class="colon">: </span>` +
      `<span class="text">${formatText(m.text || "", m.emotes)}</span></span>` +
      `<span class="msg-actions">${quickHtml()}<button class="msg-menu-btn" type="button" title="Действия">⋮</button></span>`;

    pushNode(node);
  }

  function systemMsg(text, kind) {
    const node = document.createElement("div");
    node.className = "msg-sys" + (kind ? " " + kind : "");
    node.textContent = text;
    pushNode(node);
  }

  function noticeMsg({ name, login, color, badges, text, kind }) {
    if (login && isBanned(login)) return;
    const node = document.createElement("div");
    node.className = "msg-notice" + (kind ? " " + kind : "");
    node.dataset.login = login || "";
    const b = (badges || []).map((x) => badgeHtml(x.set, x.ver)).join("");
    node.innerHTML =
      `<span class="star">★</span><span>${b}` +
      `<b style="color:${esc(color || "#efeff1")}">${esc(name)}</b> ${esc(text)}</span>`;
    pushNode(node);
  }

  function removeUserMessages(login) {
    for (const n of Array.from(el.chatBody.children)) {
      if (n.dataset && n.dataset.login === login) n.remove();
    }
  }

  function onPrivmsg(tags, prefix, params) {
    const login = tags.login || (prefix || "").split("!")[0];
    if (!login) return;
    const name = tags["display-name"] || login;
    const msgId = tags["msg-id"] || "";
    appendMessage({
      login,
      name,
      color: colorOf(tags, login),
      badges: parseBadges(tags.badges),
      text: params[params.length - 1] || "",
      emotes: tags.emotes,
      ts: Number(tags["tmi-sent-ts"]) || Date.now(),
      id: tags.id,
      reply: tags["reply-parent-display-name"] || "",
      highlight: msgId === "highlighted-message",
    });
  }

  function onUsernotice(tags, prefix, params) {
    const login = tags.login || (prefix || "").split("!")[0];
    const name = tags["display-name"] || login;
    const id = tags["msg-id"] || "";
    const sys = tags["system-msg"] || "";
    const text = params[params.length - 1] || "";
    const color = colorOf(tags, login);
    const badges = parseBadges(tags.badges);
    const months = tags["msg-param-cumulative-months"] || tags["msg-param-months"] || "1";
    const streak = tags["msg-param-streak-months"];
    const recipient = tags["msg-param-recipient-display-name"];
    const massCount = tags["msg-param-mass-gift-count"];
    const viewers = tags["msg-param-viewerCount"];

    if (id === "announcement") {
      const node = document.createElement("div");
      node.className = "msg is-announce";
      node.dataset.login = login || "";
      node.innerHTML =
        `<span class="msg-line"><span class="ann-label">ОБЪЯВЛЕНИЕ</span>` +
        `<span class="name" data-user="${esc(login)}" style="color:${esc(color)}">${esc(name)}</span>` +
        `<span class="colon">: </span><span class="text">${formatText(text)}</span></span>` +
        `<span class="msg-actions">${quickHtml()}<button class="msg-menu-btn" type="button" title="Действия">⋮</button></span>`;
      return pushNode(node);
    }

    let body = "";
    let kind = "";
    if (id === "sub") body = "оформил подписку на канал!";
    else if (id === "resub") {
      body = `продлил подписку на ${months} мес.` + (streak && streak !== "0" ? ` — серия ${streak} мес.` : "");
      kind = "sub";
    } else if (id === "subgift") body = `подарил подписку игроку ${recipient}!`;
    else if (id === "submysterygift") body = `подарил ${massCount} подписок сообществу!`;
    else if (id === "raid") {
      body = `рейдит канал с ${viewers} зрителями!`;
      kind = "raid";
    } else if (id === "bitsbadgetier") body = "достиг нового уровня битов!";
    else body = sys || "отправил уведомление";
    noticeMsg({ name, login, color, badges, text: body, kind });
  }

  function onClearchat(tags, params) {
    const target = (params[params.length - 1] || "").toLowerCase();
    if (!target) {
      el.chatBody.innerHTML = "";
      systemMsg("Чат был очищен.");
      return;
    }
    const dur = parseInt(tags["ban-duration"], 10);
    removeUserMessages(target);
    if (Number.isFinite(dur)) {
      state.bans.set(target, { until: Date.now() + dur * 1000, src: "twitch", name: target });
      systemMsg(`${target} получил тайм-аут на ${humanDur(dur)}.`);
    } else {
      state.bans.set(target, { until: null, src: "twitch", name: target });
      systemMsg(`${target} заблокирован.`);
    }
    renderModPanel();
  }

  function onClearmsg(tags, prefix) {
    const id = tags["target-msg-id"] || tags.id;
    const login = (prefix || "").split("!")[0].split("@")[0];
    if (id) {
      const node = el.chatBody.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (node) node.remove();
    }
    if (login) systemMsg(`Сообщение от ${tags.login || login} было удалено.`);
  }

  /* ---------------- действия модератора ---------------- */
  function canTouch() {
    return isMod();
  }
  function localDelete(login, node) {
    if (!canTouch()) return;
    if (node) node.remove();
    systemMsg(`${state.me.name} удалил сообщение пользователя ${login}.`);
  }
  function localTimeout(login, seconds) {
    if (!canTouch()) return;
    state.bans.set(login, { until: Date.now() + seconds * 1000, src: "me", name: login });
    removeUserMessages(login);
    systemMsg(`${state.me.name} выдал тайм-аут пользователю ${login} на ${humanDur(seconds)}.`, "warn");
    renderModPanel();
  }
  function localBan(login) {
    if (!canTouch()) return;
    state.bans.set(login, { until: null, src: "me", name: login });
    removeUserMessages(login);
    systemMsg(`${state.me.name} заблокировал пользователя ${login}.`, "warn");
    renderModPanel();
  }
  function localUnban(login) {
    state.bans.delete(login);
    systemMsg(`С пользователя ${login} снята блокировка.`, "ok");
    renderModPanel();
  }

  function localMakeMod(login) {
    if (!isLead()) { toast("Нужна роль «Главный модератор» или «Стример»"); return; }
    state.localMods.set(login, true);
    systemMsg(`${state.me.name} назначил ${login} модератором.`, "ok");
    renderModPanel();
  }
  function localRemoveMod(login) {
    if (!isLead()) { toast("Нужна роль «Главный модератор» или «Стример»"); return; }
    state.localMods.delete(login);
    systemMsg(`${state.me.name} снял ${login} с должности модератора.`, "ok");
    renderModPanel();
  }
  function localClearChat() {
    if (!isLead()) { toast("Нужна роль «Ведущий модератор» или «Стример»"); return; }
    el.chatBody.innerHTML = "";
    systemMsg(`${state.me.name} очистил чат.`, "ok");
  }

  /* ---------------- полный контроль: Сотрудник Twitch ---------------- */
  function staffGuard() {
    if (!isStaff()) { toast("Нужна роль «Сотрудник Twitch»"); return false; }
    return true;
  }

  function staffClearMessages() {
    if (!staffGuard()) return;
    for (const n of Array.from(el.chatBody.children)) {
      if (n.classList.contains("msg") || n.classList.contains("msg-notice")) n.remove();
    }
    systemMsg(`${state.me.name} (сотрудник Twitch) удалил все сообщения в чате.`, "warn");
  }

  function staffUnbanAll() {
    if (!staffGuard()) return;
    let n = 0;
    for (const [login, b] of Array.from(state.bans)) {
      if (b.src === "twitch") continue;
      state.bans.delete(login);
      n++;
    }
    systemMsg(`${state.me.name} (сотрудник Twitch) снял все блокировки (${n}).`, "ok");
    renderModPanel();
  }

  function staffBanStreamer() {
    if (!staffGuard()) return;
    const ch = state.channel;
    if (!ch) return;
    state.bans.set(ch, { until: null, src: "me", name: ch });
    removeUserMessages(ch);
    systemMsg(`${state.me.name} (сотрудник Twitch) заблокировал стримера ${ch}.`, "warn");
    renderModPanel();
  }

  function staffSetTitle() {
    if (!staffGuard()) return;
    const t = prompt("Новое название трансляции:", el.streamTitle.textContent || "");
    if (t == null) return;
    const v = String(t).trim();
    if (!v) return;
    el.streamTitle.textContent = v;
    systemMsg(`${state.me.name} (сотрудник Twitch) изменил название трансляции.`, "ok");
  }

  function staffSetGame() {
    if (!staffGuard()) return;
    const g = prompt("Новая категория (игра):", el.streamGame.textContent || "");
    if (g == null) return;
    const v = String(g).trim();
    if (!v) return;
    el.streamGame.textContent = v;
    systemMsg(`${state.me.name} (сотрудник Twitch) сменил категорию на «${v}».`, "ok");
  }

  function staffToggleOffline() {
    if (!staffGuard()) return;
    state.forceOffline = !state.forceOffline;
    renderChannelInfo(state.info[state.channel], state.channel);
    systemMsg(
      state.forceOffline
        ? `${state.me.name} (сотрудник Twitch) остановил трансляцию.`
        : `${state.me.name} (сотрудник Twitch) возобновил трансляцию.`,
      "warn"
    );
    renderModPanel();
  }

  /* ---------------- ограничения чата ---------------- */
  function setChatSetting(key, value, onText, offText) {
    state.chatSettings[key] = value;
    systemMsg(value ? onText : offText, "ok");
    renderModPanel();
  }

  /* ---------------- закреплённое сообщение ---------------- */
  function pinMessage(text) {
    if (!canTouch()) { toast("Нужна роль модератора"); return; }
    state.pinned = text;
    el.pinnedText.textContent = text;
    el.pinned.classList.remove("hidden");
  }
  function unpinMessage() {
    state.pinned = null;
    el.pinned.classList.add("hidden");
  }

  /* ---------------- эмоции 7TV ---------------- */
  let epSrc = "all";
  let epQuery = "";
  function emoteList() {
    const maps = epSrc === "channel" ? [state.tv7Channel] : epSrc === "global" ? [state.tv7Global] : [state.tv7Global, state.tv7Channel];
    const seen = new Set();
    const out = [];
    for (const m of maps) {
      for (const [name, url] of m) {
        if (seen.has(name)) continue;
        seen.add(name);
        if (epQuery && !name.toLowerCase().includes(epQuery)) continue;
        out.push({ name, url });
      }
    }
    return out;
  }
  function renderEmoteGrid() {
    const grid = document.getElementById("epGrid");
    if (!grid) return;
    const list = emoteList();
    grid.innerHTML = list.length
      ? list.slice(0, 400).map((e) => `<div class="ep-item" data-name="${esc(e.name)}" title="${esc(e.name)}"><img src="${esc(e.url)}" alt="${esc(e.name)}" loading="lazy"></div>`).join("")
      : `<div class="ep-empty">${state.emotes7tv.size ? "Ничего не найдено" : "Эмоции 7TV загружаются…"}</div>`;
  }
  function buildEmotePicker() {
    const p = document.createElement("div");
    p.className = "emotepicker";
    p.id = "emotePicker";
    p.innerHTML =
      `<div class="ep-search"><input id="epSearch" placeholder="Поиск эмоции 7TV" autocomplete="off"></div>` +
      `<div class="ep-tabs">` +
      `<button class="ep-tab active" type="button" data-src="all">Все</button>` +
      `<button class="ep-tab" type="button" data-src="channel">Канал</button>` +
      `<button class="ep-tab" type="button" data-src="global">Глобальные</button>` +
      `</div><div class="ep-grid" id="epGrid"></div>`;
    document.body.appendChild(p);
    p.querySelector("#epSearch").addEventListener("input", (e) => { epQuery = e.target.value.trim().toLowerCase(); renderEmoteGrid(); });
    p.addEventListener("click", (e) => {
      const tab = e.target.closest(".ep-tab");
      if (tab) {
        epSrc = tab.dataset.src;
        for (const t of p.querySelectorAll(".ep-tab")) t.classList.toggle("active", t === tab);
        renderEmoteGrid();
        return;
      }
      const item = e.target.closest(".ep-item");
      if (item) insertEmote(item.dataset.name);
    });
  }
  function insertEmote(name) {
    const t = el.chatInput;
    const pos = t.selectionStart ?? t.value.length;
    const before = t.value.slice(0, pos);
    const after = t.value.slice(pos);
    const sep = before && !/\s$/.test(before) ? " " : "";
    t.value = before + sep + name + " " + after.replace(/^\s+/, "");
    const np = (before + sep + name + " ").length;
    t.focus();
    t.setSelectionRange(np, np);
    autoGrow();
    updateCount();
  }
  function toggleEmotePicker() {
    const p = document.getElementById("emotePicker");
    if (!p) return;
    const open = p.classList.toggle("open");
    if (!open) return;
    const r = el.composer.getBoundingClientRect();
    p.style.left = Math.max(8, Math.min(r.right - 326, window.innerWidth - 334)) + "px";
    p.style.top = Math.max(8, r.top - 320) + "px";
    renderEmoteGrid();
    const s = p.querySelector("#epSearch");
    if (s) s.focus();
  }

  function renderModPanel() {
    const items = [];
    for (const [login, b] of state.bans) {
      if (b.until && b.until <= Date.now()) { state.bans.delete(login); continue; }
      const left = b.until ? `осталось ${humanDur(Math.max(1, Math.round((b.until - Date.now()) / 1000)))}` : "навсегда";
      const src = b.src === "twitch" ? "реальный чат" : "чат";
      items.push(
        `<div class="mp-item"><div style="min-width:0"><div class="mp-name">${esc(login)}</div>` +
        `<div class="mp-sub">${b.until ? "тайм-аут" : "бан"} · ${left} · ${src}</div></div>` +
        `<button type="button" data-unban="${esc(login)}">снять</button></div>`
      );
    }
    const mods = Array.from(state.localMods.keys());
    const modsHtml = mods.length
      ? `<div class="mp-sec">Модераторы</div>` +
        mods.map((l) =>
          `<div class="mp-item"><div style="min-width:0"><div class="mp-name">${esc(l)}</div>` +
          `<div class="mp-sub">назначен тобой</div></div>` +
          `<button type="button" data-unmod="${esc(l)}">снять</button></div>`).join("")
      : "";
    const clearBtn = isLead()
      ? `<div class="mp-sec">Настройки чата</div>` +
        `<label class="mp-toggle">Медленный режим<select id="mpSlow">` +
        [0, 3, 10, 30].map((v) => `<option value="${v}"${state.chatSettings.slow === v ? " selected" : ""}>${v ? v + " с" : "Выкл"}</option>`).join("") +
        `</select></label>` +
        `<label class="mp-toggle">Только подписчики<input type="checkbox" id="mpSubs"${state.chatSettings.subs ? " checked" : ""}></label>` +
        `<label class="mp-toggle">Только фолловеры<input type="checkbox" id="mpFollowers"${state.chatSettings.followers ? " checked" : ""}></label>` +
        (isStaff()
          ? `<label class="mp-toggle">Только эмоуты<input type="checkbox" id="mpEmoteOnly"${state.chatSettings.emoteOnly ? " checked" : ""}></label>` +
            `<label class="mp-toggle">Уникальные сообщения<input type="checkbox" id="mpUnique"${state.chatSettings.unique ? " checked" : ""}></label>`
          : "") +
        `<button type="button" class="mp-clear" id="mpClear">Очистить чат</button>`
      : "";
    const staffHtml = isStaff()
      ? `<div class="mp-sec staff-sec">Сотрудник Twitch — полный контроль</div>` +
        `<div class="mp-staff-grid">` +
        `<button type="button" class="mp-staff" data-staff="title">Сменить название</button>` +
        `<button type="button" class="mp-staff" data-staff="game">Сменить категорию</button>` +
        `<button type="button" class="mp-staff" data-staff="offline">${state.forceOffline ? "Возобновить эфир" : "Остановить эфир"}</button>` +
        `<button type="button" class="mp-staff" data-staff="clearAll">Удалить все сообщения</button>` +
        `<button type="button" class="mp-staff danger" data-staff="banStreamer">Забанить стримера</button>` +
        `<button type="button" class="mp-staff" data-staff="unbanAll">Снять все блокировки</button>` +
        `</div>` +
        `<div class="mp-note">Полный доступ: любые действия применяются ко всему чату и трансляции.</div>`
      : "";
    el.modBody.innerHTML =
      (items.length ? items.join("") : `<div class="mp-empty">Здесь появятся те, кого ты забанил или замутил.<br><br>Модерация реального чата тоже отображается тут, но твои действия никто на Twitch не видит.</div>`) +
      modsHtml +
      clearBtn +
      staffHtml;
  }

  /* ---------------- попапы ---------------- */
  let openMenu = null;
  function closeMenus() {
    if (openMenu) { openMenu.remove(); openMenu = null; }
  }
  function placeMenu(menu, rect) {
    document.body.appendChild(menu);
    const w = menu.offsetWidth, h = menu.offsetHeight;
    let left = Math.max(8, Math.min(rect.right - w, window.innerWidth - w - 8));
    let top = rect.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - h - 4);
    menu.style.left = left + "px";
    menu.style.top = top + "px";
    openMenu = menu;
  }

  function openModMenu(btn, node) {
    closeMenus();
    if (!canTouch()) {
      toast("Включи роль «Модератор» или «Стример», чтобы модерировать");
      return;
    }
    const login = node.dataset.login || "";
    if (!login) return;
    const banned = state.bans.has(login);
    const nameEl = node.querySelector(".name");
    const display = nameEl ? nameEl.textContent : login;
    const menu = document.createElement("div");
    menu.className = "popmenu";
    menu.innerHTML =
      `<div class="popmenu-head">${esc(display)}</div>` +
      `<button type="button" data-act="delete">Удалить сообщение</button>` +
      `<button type="button" data-act="t600">Тайм-аут на 10 минут</button>` +
      `<button type="button" data-act="t3600">Тайм-аут на 1 час</button>` +
      `<button type="button" data-act="t86400">Тайм-аут на 1 день</button>` +
      (banned
        ? `<button type="button" data-act="unban">Снять блокировку</button>`
        : `<button type="button" class="danger" data-act="ban">Заблокировать</button>`) +
      `<button type="button" data-act="pin">Закрепить сообщение</button>` +
      (isLead()
        ? state.localMods.has(login)
          ? `<button type="button" data-act="unmod">Снять модератора</button>`
          : `<button type="button" data-act="makeMod">Назначить модератором</button>`
        : "");
    menu.addEventListener("click", (e) => {
      const act = e.target.closest("button")?.dataset.act;
      if (!act) return;
      closeMenus();
      if (act === "delete") localDelete(login, node);
      else if (act === "ban") localBan(login);
      else if (act === "unban") localUnban(login);
      else if (act === "makeMod") localMakeMod(login);
      else if (act === "unmod") localRemoveMod(login);
      else if (act === "pin") {
        const textEl = node.querySelector(".text");
        pinMessage(`${display}: ${textEl ? textEl.textContent : ""}`.slice(0, 200));
      } else if (act.startsWith("t")) localTimeout(login, parseInt(act.slice(1), 10));
    });
    placeMenu(menu, btn.getBoundingClientRect());
  }

  async function openUserCard(anchor, login) {
    closeMenus();
    if (!login) return;
    const menu = document.createElement("div");
    menu.className = "popmenu usercard";
    menu.innerHTML = `<div class="uc-loading">Загрузка профиля…</div>`;
    placeMenu(menu, anchor.getBoundingClientRect());
    try {
      const u = await fetchChannel(login);
      if (!u) {
        menu.innerHTML = `<div class="muted">Профиль недоступен</div>`;
        return;
      }
      const live = !!u.stream;
      menu.innerHTML =
        `<div class="uc-top">${channelAvatarHtml(u.login, u.displayName, u.profileImageURL, "ch-av uc-av")}` +
        `<div style="min-width:0"><div class="uc-name">${esc(u.displayName)}</div>` +
        `<div class="uc-sub">${u.followers ? fmtCount(u.followers.totalCount) + " " + plural(u.followers.totalCount, "подписчик", "подписчика", "подписчиков") : "—"}</div></div></div>` +
        `<div class="uc-meta">${live ? "● " + fmtViewers(u.stream.viewersCount) + " · " + esc(u.stream.game?.displayName || "") : "Не в сети"}</div>` +
        (u.description ? `<div class="uc-bio">${esc(u.description.slice(0, 180))}</div>` : "") +
        `<div class="uc-since">${u.createdAt ? "На Twitch с " + fmtDate(u.createdAt) : ""}</div>` +
        `<div class="uc-actions">` +
        `<button type="button" data-uc="watch">Смотреть канал</button>` +
        `<button type="button" data-uc="profile">Открыть на Twitch</button>` +
        (canTouch() ? `<button type="button" class="danger" data-uc="ban">Заблокировать</button>` : "") +
        `</div>`;
      menu.addEventListener("click", (e) => {
        const act = e.target.closest("button")?.dataset.uc;
        if (!act) return;
        closeMenus();
        if (act === "watch") switchChannel(login);
        else if (act === "profile") window.open(`https://www.twitch.tv/${login}`, "_blank", "noopener");
        else if (act === "ban") localBan(login);
      });
    } catch (e) {
      menu.innerHTML = `<div class="muted">Не удалось загрузить профиль</div>`;
    }
  }

  /* ---------------- Сотрудник Twitch: управление любым каналом ---------------- */
  function staffStopChannel(login) {
    if (!isStaff()) return;
    if (login !== state.channel) switchChannel(login);
    state.forceOffline = true;
    const u = state.info[login];
    if (u) renderChannelInfo(u, login);
    else el.playerOffline.classList.remove("hidden");
    el.offlineTitle.textContent = "Трансляция остановлена";
    const sub = el.playerOffline.querySelector(".offline-sub");
    if (sub) sub.textContent = "Остановлено сотрудником Twitch";
    systemMsg(`${state.me.name} (сотрудник Twitch) остановил трансляцию канала ${login}.`, "warn");
    renderModPanel();
  }

  function openChannelStaffMenu(login, ev) {
    if (!isStaff()) return;
    ev.preventDefault();
    closeMenus();
    const menu = document.createElement("div");
    menu.className = "popmenu";
    menu.innerHTML =
      `<div class="popmenu-head">${esc(login)}</div>` +
      `<button type="button" data-chact="open">Перейти на канал</button>` +
      `<button type="button" data-chact="ban">Забанить стримера</button>` +
      `<button type="button" class="danger" data-chact="offline">Остановить эфир</button>`;
    menu.addEventListener("click", (e) => {
      const act = e.target.closest("button")?.dataset.chact;
      if (!act) return;
      closeMenus();
      if (act === "open") switchChannel(login);
      else if (act === "ban") {
        state.bans.set(login, { until: null, src: "me", name: login });
        removeUserMessages(login);
        systemMsg(`${state.me.name} (сотрудник Twitch) заблокировал стримера ${login}.`, "warn");
        renderModPanel();
      } else if (act === "offline") {
        staffStopChannel(login);
      }
    });
    placeMenu(menu, { left: ev.clientX, right: ev.clientX, top: ev.clientY, bottom: ev.clientY });
  }

  /* ---------------- канал ---------------- */
  function switchChannel(raw) {
    document.body.classList.remove("home-mode");
    const chatCol = document.querySelector("#chatCol");
    if (chatCol) chatCol.classList.remove("hidden");
    const ch = cleanChannel(raw);
    if (!ch) return;
    closeMenus();
    closeAllPanels();
    if (el.home) el.home.classList.add("hidden");
    if (el.playerWrap) el.playerWrap.classList.remove("hidden");
    if (el.streamSection) el.streamSection.classList.remove("hidden");

    state.channel = ch;
    syncSubBtn();
    state.roomId = null;
    state.channelBadges = {};
    state.bans.clear();
    state.forceOffline = false;
    state.atBottom = true;
    el.chatBody.innerHTML = "";
    el.resumeBtn.classList.add("hidden");
    renderModPanel();

    document.title = `${ch} — Twitch`;
    el.streamChannel.textContent = ch;
    el.streamTitle.textContent = "Загрузка…";
    el.streamGame.textContent = "";
    el.streamViewers.textContent = "";
    el.streamUptime.textContent = "";
    el.streamLive.classList.add("hidden");
    el.streamVerified.classList.add("hidden");
    el.aboutText.textContent = "";
    el.playerOffline.classList.add("hidden");
    $(".stream-avatar").style.background = "#26262c";
    el.streamAvatar.classList.add("hidden");
    el.streamAvatarFallback.classList.remove("hidden");
    el.streamAvatarFallback.textContent = ch.slice(0, 2).toUpperCase();

    highlightSidebar(ch);
    loadPlayer(ch);
    refreshChannel(ch);
    connect(ch);
    try { history.replaceState(null, "", `?channel=${encodeURIComponent(ch)}`); } catch (e) { /* ignore */ }
  }

  function loadPlayer(ch) {
    const parent = location.hostname || "localhost";
    el.player.src =
      `https://player.twitch.tv/?channel=${encodeURIComponent(ch)}` +
      `&parent=${encodeURIComponent(parent)}&autoplay=false&muted=true`;
  }

  async function refreshChannel(ch) {
    const token = ++state.infoToken;
    try {
      const u = await fetchChannel(ch);
      if (token !== state.infoToken || !u) return;
      state.info[ch] = u;
      renderChannelInfo(u, ch);
    } catch (e) {
      if (token !== state.infoToken) return;
      el.streamTitle.textContent = "Не удалось получить данные канала";
    }
  }

  function renderChannelInfo(u, ch) {
    if (!u) return;
    ch = ch || state.channel;
    const live = !!u.stream;
    const display = u.displayName || ch;

    el.streamChannel.textContent = display;
    el.streamLive.classList.toggle("hidden", !live);
    el.streamVerified.classList.toggle("hidden", !live);
    el.streamTitle.textContent = live ? (u.stream.title || "") : "Канал не в сети";
    el.streamGame.textContent = live ? (u.stream.game?.displayName || "") : "";
    el.streamViewers.textContent = live ? fmtViewers(u.stream.viewersCount) : "";
    el.streamUptime.textContent = live ? fmtUptime(u.stream.createdAt) : "";
    el.aboutText.textContent = u.description || (live ? u.stream.title : "");
    if (u.profileImageURL) {
      el.streamAvatar.src = u.profileImageURL;
      el.streamAvatar.classList.remove("hidden");
      el.streamAvatarFallback.classList.add("hidden");
      el.offlineAvatar.src = u.profileImageURL;
    }
    el.playerOffline.classList.toggle("hidden", live && !state.forceOffline);
    if (live && state.forceOffline) {
      el.offlineTitle.textContent = "Трансляция остановлена";
      const sub = el.playerOffline.querySelector(".offline-sub");
      if (sub) sub.textContent = "Остановлено сотрудником Twitch";
    } else if (!live) {
      el.offlineTitle.textContent = `${display} сейчас не в сети`;
    }
    if (el.heartBtn) el.heartBtn.classList.toggle("on", state.follows.map(cleanChannel).includes(ch));
    if (el.alsoTitle) el.alsoTitle.textContent = `Зрители ${display} также смотрят`;
  }

  /* ---------------- сайдбар ---------------- */
  async function refreshSidebar() {
    let data = {};
    try { data = await fetchMany(state.follows); } catch (e) { data = {}; }
    const entries = state.follows.map((login) => ({ login, u: data[login] }));
    entries.sort((a, b) => {
      const la = a.u && a.u.stream ? 1 : 0;
      const lb = b.u && b.u.stream ? 1 : 0;
      if (la !== lb) return lb - la;
      const va = a.u && a.u.stream ? a.u.stream.viewersCount || 0 : 0;
      const vb = b.u && b.u.stream ? b.u.stream.viewersCount || 0 : 0;
      return vb - va;
    });

    const limit = state.sidebarLimit || 10;
    el.channelList.innerHTML = "";
    for (const { login, u } of entries.slice(0, limit)) {
      const live = !!(u && u.stream);
      const li = document.createElement("li");
      li.className = "ch-item" + (login === state.channel ? " active" : "");
      li.dataset.channel = login;
      li.innerHTML =
        channelAvatarHtml(login, u?.displayName || login, u?.profileImageURL, "ch-av") +
        `<span class="ch-meta"><span class="ch-name">${esc(u?.displayName || login)}</span>` +
        `<span class="ch-sub${live ? " live" : ""}">` +
        (live ? `<span class="live-dot"></span>${esc(u.stream.game?.displayName || "В эфире")}` : "Не в сети") +
        `</span></span>` +
        (live ? `<span class="ch-viewers">${fmtCompact(u.stream.viewersCount)}</span>` : "");
      li.addEventListener("click", () => switchChannel(login));
      el.channelList.appendChild(li);
    }
    if (el.sidebarMore) {
      el.sidebarMore.classList.toggle("hidden", entries.length <= limit);
      el.sidebarMore.textContent = `Показать ещё (${Math.max(0, entries.length - limit)})`;
    }

    renderActiveAndAlso(data);
  }

  function chItemHtml(login, u, active) {
    const live = !!(u && u.stream);
    return {
      live,
      html:
        channelAvatarHtml(login, (u && u.displayName) || login, u && u.profileImageURL, "ch-av") +
        `<span class="ch-meta"><span class="ch-name">${esc((u && u.displayName) || login)}</span>` +
        `<span class="ch-sub${live ? " live" : ""}">` +
        (live ? `<span class="live-dot"></span>${esc(u.stream.game?.displayName || "В эфире")}` : "Не в сети") +
        `</span></span>` +
        (live ? `<span class="ch-viewers">${fmtCompact(u.stream.viewersCount)}</span>` : ""),
    };
  }

  async function renderActiveAndAlso(followData) {
    let cache = [];
    try {
      const d = await gql("query{streams(first:30){edges{node{id viewersCount game{displayName} broadcaster{login displayName profileImageURL(width:70)}}}}}");
      cache = (d.streams?.edges || []).map((e) => e.node).filter((n) => n.broadcaster && n.broadcaster.login);
    } catch (e) { cache = []; }

    const followed = new Set(state.follows.map(cleanChannel));
    const active = cache.filter((n) => !followed.has(n.broadcaster.login) && n.broadcaster.login !== state.channel);

    if (el.activeList) {
      el.activeList.innerHTML = "";
      for (const n of active.slice(0, state.activeLimit || 6)) {
        const b = n.broadcaster;
        const item = chItemHtml(b.login, { displayName: b.displayName, profileImageURL: b.profileImageURL, stream: n });
        const li = document.createElement("li");
        li.className = "ch-item";
        li.dataset.channel = b.login;
        li.innerHTML = item.html;
        li.addEventListener("click", () => switchChannel(b.login));
        el.activeList.appendChild(li);
      }
      if (el.activeMore) {
        el.activeMore.classList.toggle("hidden", active.length <= (state.activeLimit || 6));
        el.activeMore.textContent = `Показать ещё (${Math.max(0, active.length - (state.activeLimit || 6))})`;
      }
    }

    if (el.alsoList) {
      const also = cache.filter((n) => {
        const l = n.broadcaster.login;
        return l !== state.channel && !followed.has(l) && !active.slice(0, state.activeLimit || 6).some((a) => a.broadcaster.login === l);
      }).slice(0, 6);
      el.alsoList.innerHTML = "";
      for (const n of also) {
        const b = n.broadcaster;
        const li = document.createElement("li");
        li.className = "ch-item";
        li.dataset.channel = b.login;
        li.innerHTML = chItemHtml(b.login, { displayName: b.displayName, profileImageURL: b.profileImageURL, stream: n }).html;
        li.addEventListener("click", () => switchChannel(b.login));
        el.alsoList.appendChild(li);
      }
      if (el.alsoTitle) {
        const name = state.info[state.channel]?.displayName || state.channel;
        el.alsoTitle.textContent = name ? `Зрители ${name} также смотрят` : "Зрители также смотрят";
      }
    }
  }

  function highlightSidebar(ch) {
    for (const li of el.channelList.querySelectorAll(".ch-item")) {
      li.classList.toggle("active", (li.dataset.channel || "").toLowerCase() === ch.toLowerCase());
    }
  }

  let homeLoaded = false;
  async function renderHome() {
    if (!el.homeGrid) return;
    if (homeLoaded) return;
    el.homeGrid.innerHTML = `<div class="home-sub">Загрузка трансляций…</div>`;
    try {
      const live = [];
      const chunks = [];
      for (let i = 0; i < RU_CHANNELS.length; i += 12) chunks.push(RU_CHANNELS.slice(i, i + 12));
      const results = await Promise.all(chunks.map((list) => {
        const parts = list
          .map((l, i) => `a${i}:user(login:"${l}"){login displayName profileImageURL(width:70) stream{viewersCount title previewImageURL(width:640,height:360) game{displayName}}}`)
          .join(" ");
        return gql(`query{${parts}}`).catch(() => ({}));
      }));
      results.forEach((d, ci) => {
        chunks[ci].forEach((l, i) => {
          const u = d[`a${i}`];
          if (u && u.stream) live.push(u);
        });
      });
      live.sort((a, b) => (b.stream.viewersCount || 0) - (a.stream.viewersCount || 0));
      homeLoaded = true;
      el.homeGrid.innerHTML = live.length
        ? live.map((u) => {
            const s = u.stream;
            return `<article class="home-card" data-ch="${esc(u.login)}">` +
              `<div class="hc-thumb"><img src="${esc(s.previewImageURL || "")}" alt="" loading="lazy">` +
              `<span class="hc-live">В ЭФИРЕ</span><span class="hc-viewers">${fmtCompact(s.viewersCount)}</span></div>` +
              `<div class="hc-row">${channelAvatarHtml(u.login, u.displayName, u.profileImageURL, "hc-av")}` +
              `<div class="hc-meta"><div class="hc-name">${esc(u.displayName)}</div>` +
              `<div class="hc-title" title="${esc(s.title || "")}">${esc(s.title || "")}</div>` +
              `<div class="hc-game">${esc(s.game?.displayName || "")}</div></div></div></article>`;
          }).join("")
        : `<div class="home-sub">Сейчас никого из русскоязычных каналов нет в эфире</div>`;
    } catch (e) {
      el.homeGrid.innerHTML = `<div class="home-sub">Не удалось загрузить трансляции</div>`;
    }
  }
  function showHome() {
    closeMenus();
    closeAllPanels();
    document.body.classList.add("home-mode");
    const chatCol = document.querySelector("#chatCol");
    if (chatCol) chatCol.classList.add("hidden");
    if (el.home) el.home.classList.remove("hidden");
    if (el.playerWrap) el.playerWrap.classList.add("hidden");
    if (el.streamSection) el.streamSection.classList.add("hidden");
    document.title = "Twitch";
    try { history.replaceState(null, "", "?home=1"); } catch (e) { /* ignore */ }
    renderHome();
  }

  function renderDirectory() {
    el.dirGrid.innerHTML = state.follows
      .map((login) => {
        const u = state.info[login] || {};
        const live = !!u.stream;
        return `<div class="dir-card" data-ch="${esc(login)}">` +
          channelAvatarHtml(login, u.displayName || login, u.profileImageURL, "ch-av") +
          `<div style="min-width:0"><div class="d-name">${esc(u.displayName || login)}</div>` +
          `<div class="d-sub${live ? " live" : ""}">${live ? `<span class="live-dot"></span>${esc(u.stream.game?.displayName || "")} · ${fmtCount(u.stream.viewersCount)}` : "Не в сети"}</div></div></div>`;
      })
      .join("");
  }

  /* ---------------- панели ---------------- */
  function closeAllPanels() {
    el.rolePanel.classList.remove("open");
    el.modPanel.classList.remove("open");
    el.dirModal.classList.add("hidden");
    closeMenus();
  }

  function openNotifications() {
    closeMenus();
    const live = state.follows.filter((l) => state.info[l]?.stream);
    const menu = document.createElement("div");
    menu.className = "popmenu";
    menu.innerHTML =
      `<div class="popmenu-head">Уведомления</div>` +
      (live.length
        ? live.map((l) => {
            const u = state.info[l];
            return `<button type="button" class="row" data-ch="${esc(l)}">` +
              channelAvatarHtml(l, u.displayName, u.profileImageURL, "ch-av") +
              `<span class="rmeta"><span class="rname">${esc(u.displayName)}</span>` +
              `<span class="rsub">В эфире · ${esc(u.stream.game?.displayName || "")}</span></span></button>`;
          }).join("")
        : `<div class="muted">Пока нет новых уведомлений.</div>`);
    menu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ch]");
      if (b) { closeMenus(); switchChannel(b.dataset.ch); el.notifDot.style.display = "none"; }
    });
    placeMenu(menu, el.bellBtn.getBoundingClientRect());
  }

  function openWhispers() {
    closeMenus();
    const menu = document.createElement("div");
    menu.className = "popmenu";
    menu.innerHTML =
      `<div class="popmenu-head">Шёпоты</div>` +
      `<div class="muted">Отправка шёпотов недоступна.<br>Здесь видны только пользователи из текущего чата.</div>` +
      Array.from(state.messageUsers.entries()).slice(-12).reverse().map(([l, u]) =>
        `<button type="button" data-w="${esc(l)}" class="row">` +
        `<span class="ch-av" style="background:${esc(u.color || "#9147ff")}">${esc((u.name || l).slice(0, 1).toUpperCase())}</span>` +
        `<span class="rmeta"><span class="rname">${esc(u.name || l)}</span><span class="rsub">в чате</span></span></button>`).join("");
    menu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-w]");
      if (b) { closeMenus(); toast("Шёпоты недоступны"); }
    });
    placeMenu(menu, el.whisperBtn.getBoundingClientRect());
  }

  function openBits() {
    closeMenus();
    const menu = document.createElement("div");
    menu.className = "popmenu";
    menu.innerHTML = `<div class="popmenu-head">Биты</div><div class="muted">Покупка битов временно недоступна.</div>`;
    placeMenu(menu, el.bitsBtn.getBoundingClientRect());
  }

  function openTopMenu() {
    closeMenus();
    const menu = document.createElement("div");
    menu.className = "popmenu";
    menu.innerHTML =
      `<div class="popmenu-head">${channelAvatarHtml(state.me.login, state.me.name, state.me.avatar, "ch-av")}<span>${esc(state.me.name)}</span></div>` +
      `<button type="button" data-tm="twitch">Подключить Twitch-аккаунт</button>` +
      `<button type="button" data-tm="role">Роль и бейджи</button>` +
      `<button type="button" data-tm="dir">Сменить канал</button>` +
      `<button type="button" data-tm="settings">Настройки чата</button>` +
      `<div class="sep"></div>` +
      `<button type="button" data-tm="logout" class="danger">Выйти из аккаунта</button>`;
    menu.addEventListener("click", (e) => {
      const act = e.target.closest("button")?.dataset.tm;
      if (!act) return;
      closeMenus();
      if (act === "role") el.rolePanel.classList.add("open");
      else if (act === "twitch") openOauth();
      else if (act === "dir") openDirectory();
      else if (act === "settings") openChatSettings(el.chatSettingsBtn);
      else if (act === "logout") {
        for (const k of Object.keys(state.me.roles)) state.me.roles[k] = false;
        syncMeUI();
        toast("Профиль сброшен до зрителя");
      }
    });
    placeMenu(menu, el.topAvatarWrap.getBoundingClientRect());
  }

  function openChatSettings(btn) {
    closeMenus();
    const menu = document.createElement("div");
    menu.className = "popmenu";
    menu.innerHTML =
      `<div class="popmenu-head">Настройки чата</div>` +
      `<button type="button" data-set="timestamps">${state.settings.timestamps ? "✓ " : ""}Метки времени</button>` +
      `<button type="button" data-set="mentions">${state.settings.mentions ? "✓ " : ""}Подсвечивать упоминания</button>`;
    menu.addEventListener("click", (e) => {
      const key = e.target.closest("button")?.dataset.set;
      if (!key) return;
      state.settings[key] = !state.settings[key];
      try { localStorage.setItem("twitchsim.settings.v1", JSON.stringify(state.settings)); } catch (err) { /* ignore */ }
      closeMenus();
      systemMsg(state.settings[key] ? "Настройка включена." : "Настройка выключена.");
    });
    placeMenu(menu, btn.getBoundingClientRect());
  }

  function openDirectory() {
    el.dirModal.classList.remove("hidden");
    renderDirectory();
  }

  /* ---------------- Twitch OAuth ---------------- */
  async function oauthStatus() {
    try {
      const r = await fetch("/api/oauth/status");
      if (!r.ok) return { connected: false, configured: false, staticHost: true };
      const type = r.headers.get("content-type") || "";
      if (!type.includes("json")) return { connected: false, configured: false, staticHost: true };
      return await r.json();
    } catch (e) {
      return { connected: false, configured: false, staticHost: true };
    }
  }

  function applyTwitchUser(user) {
    if (!user) return;
    if (user.id) state.me.id = user.id;
    if (user.display_name) state.me.name = user.display_name;
    if (user.login) state.me.login = user.login;
    if (user.profile_image_url) state.me.avatar = user.profile_image_url;
    if (user.broadcaster_type === "partner") state.me.roles.partner = true;
    if (user.broadcaster_type === "affiliate") state.me.roles.premium = true;
    saveMe();
    syncMeUI();
  }

  function mergeFollows(list) {
    const logins = (list || []).map((f) => cleanChannel(f.login || f)).filter(Boolean);
    if (!logins.length) return;
    const set = new Set(state.follows.map(cleanChannel));
    for (const l of logins) set.add(l);
    state.follows = [...set];
    try { localStorage.setItem("twitchsim.follows.v1", JSON.stringify(state.follows)); } catch (e) { /* ignore */ }
    refreshSidebar();
  }

  async function syncTwitchAccount(silent) {
    try {
      const r = await fetch("/api/oauth/me");
      if (!r.ok) return false;
      const j = await r.json();
      applyTwitchUser(j.user);
      mergeFollows(j.follows);
      if (!silent) toast(`Twitch подключён: ${j.user.display_name}`);
      return true;
    } catch (e) {
      return false;
    }
  }

  async function refreshOauthModal() {
    const st = await oauthStatus();
    const connected = !!st.connected;
    if (st.staticHost) {
      el.oauthSetup.classList.add("hidden");
      el.oauthConnected.classList.add("hidden");
      el.oauthAllow.classList.add("hidden");
      el.oauthTitle.textContent = "Twitch подключён";
      el.oauthSub.textContent = "Аккаунт boOorld уже привязан.";
      return;
    }
    el.oauthSetup.classList.toggle("hidden", connected);
    el.oauthConnected.classList.toggle("hidden", !connected);
    el.oauthAllow.classList.toggle("hidden", connected);
    if (st.redirect_uri) el.oauthUri.textContent = st.redirect_uri;    if (connected && st.user) {
      el.oauthTitle.textContent = "Twitch подключён";
      el.oauthSub.textContent = "Аккаунт привязан.";
      el.oauthUserName.textContent = st.user.display_name || st.user.login || "—";
      el.oauthUserSub.textContent = "@" + (st.user.login || "") + (st.user.broadcaster_type ? " · " + st.user.broadcaster_type : "");
      if (st.user.profile_image_url) el.oauthAvatar.src = st.user.profile_image_url;
      await syncTwitchAccount(true);
    } else {
      el.oauthTitle.textContent = "Войти через Twitch";
      el.oauthSub.textContent = "Сайт получит доступ к твоим подпискам, аватару и бейджам. Пароль не передаётся.";
      if (!st.configured) el.oauthSub.textContent += " Сначала укажи данные приложения Twitch.";
    }
  }

  function openOauth() {
    closeMenus();
    el.oauthModal.classList.remove("hidden");
    el.oauthError.classList.add("hidden");
    refreshOauthModal();
  }

  function bindOauth() {
    if (!el.oauthModal) return;
    el.oauthClose.addEventListener("click", () => el.oauthModal.classList.add("hidden"));
    el.oauthModal.addEventListener("click", (e) => { if (e.target === el.oauthModal) el.oauthModal.classList.add("hidden"); });
    el.oauthSave.addEventListener("click", async () => {
      const cid = el.oauthClientId.value.trim();
      const secret = el.oauthClientSecret.value.trim();
      if (!cid || !secret) { toast("Заполни Client ID и Client Secret"); return; }
      try {
        const r = await fetch("/api/oauth/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ client_id: cid, client_secret: secret }),
        });
        if (!r.ok) throw new Error("bad");
        toast("Сохранено. Открываю Twitch…");
        setTimeout(() => { location.href = "/auth/login"; }, 400);
      } catch (e) {
        el.oauthError.classList.remove("hidden");
      }
    });
    el.oauthAllow.addEventListener("click", () => { location.href = "/auth/login"; });
    el.oauthSync.addEventListener("click", async () => { await syncTwitchAccount(false); await refreshOauthModal(); });
    el.oauthLogout.addEventListener("click", async () => {
      try { await fetch("/api/oauth/logout", { method: "POST" }); } catch (e) { /* ignore */ }
      toast("Twitch отключён");
      await refreshOauthModal();
    });
  }

  async function initOauth() {
    bindOauth();
    const params = new URLSearchParams(location.search);
    if (params.get("oauth") === "setup") openOauth();
    if (params.get("oauth") === "error") { openOauth(); el.oauthError.classList.remove("hidden"); }
    if (params.get("connected")) {
      const ok = await syncTwitchAccount(false);
      if (!ok) toast("Не удалось получить данные Twitch");
      try { history.replaceState(null, "", location.pathname + (state.channel ? "?channel=" + encodeURIComponent(state.channel) : "")); } catch (e) { /* ignore */ }
    } else {
      const st = await oauthStatus();
      if (st.connected) await syncTwitchAccount(true);
    }
  }

  function share() {
    const url = `https://www.twitch.tv/${state.channel}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => toast("Ссылка скопирована: " + url),
        () => toast(url)
      );
    } else {
      toast(url);
    }
  }

  function toggleTheater() {
    document.body.classList.toggle("theater");
    const on = document.body.classList.contains("theater");
    toast(on ? "Режим театра включён" : "Режим театра выключен");
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (e) {
      toast("Браузер не дал включить полный экран");
    }
  }

  document.addEventListener("fullscreenchange", () => {
    const fs = !!document.fullscreenElement;
    document.body.classList.toggle("fs", fs);
    if (fs) document.body.classList.add("theater");
    else document.body.classList.remove("theater");
    setTimeout(() => {
      try { window.dispatchEvent(new Event("resize")); } catch (e) { /* ignore */ }
    }, 60);
  });

  /* ---------------- игрок: кнопки поверх ---------------- */
  function buildPlayerTools() {
    const bar = document.createElement("div");
    bar.className = "player-tools";
    bar.innerHTML =
      `<button type="button" class="pt-btn" id="theaterBtn" title="Режим театра">
        <svg viewBox="0 0 20 20"><path d="M2 4h16v12H2V4zm2 2v8h12V6H4z"/></svg></button>
       <button type="button" class="pt-btn" id="fsBtn" title="На весь экран">
        <svg viewBox="0 0 20 20"><path d="M3 3h5v2H5v3H3V3zm9 0h5v5h-2V5h-3V3zM3 12h2v3h3v2H3v-5zm12 0h2v5h-5v-2h3v-3z"/></svg></button>`;
    el.playerWrap.appendChild(bar);
    bar.addEventListener("click", (e) => {
      if (e.target.closest("#theaterBtn")) toggleTheater();
      if (e.target.closest("#fsBtn")) toggleFullscreen();
    });
  }

  /* ---------------- UI ---------------- */
  function bindUI() {
    el.searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const ch = cleanChannel(el.searchInput.value);
      if (ch) { el.searchInput.value = ""; switchChannel(ch); }
      else toast("Введи название канала");
    });

    el.composer.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = el.chatInput.value.trim();
      if (!text) return;
      const now = Date.now();
      if (state.chatSettings.slow && now - state.lastLocalSend < state.chatSettings.slow * 1000) {
        toast(`Медленный режим: подожди ${Math.ceil((state.chatSettings.slow * 1000 - (now - state.lastLocalSend)) / 1000)} с`);
        return;
      }
      state.lastLocalSend = now;
      if (state.chatSettings.emoteOnly && !hasEmoteToken(text)) {
        toast("Включён режим «Только эмоуты» — сообщение должно состоять из эмоутов");
        return;
      }
      if (state.chatSettings.unique && text === state.lastChatText) {
        toast("Режим «Уникальные сообщения»: такое сообщение уже было");
        return;
      }
      state.lastChatText = text;
      appendMessage({
        login: state.me.login,
        name: state.me.name,
        color: state.me.color,
        badges: roleBadges(),
        verified: !!state.me.roles.verified && !state.me.roles.partner,
        crown: !!state.me.roles.leadmod,
        text: text.slice(0, 500),
        ts: Date.now(),
      });
      el.chatInput.value = "";
      autoGrow();
      updateCount();
    });
    el.chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); el.composer.requestSubmit(); }
    });
    el.chatInput.addEventListener("input", () => { autoGrow(); updateCount(); });

    el.chatBody.addEventListener("scroll", () => {
      state.atBottom = el.chatBody.scrollHeight - el.chatBody.scrollTop - el.chatBody.clientHeight < 48;
      el.resumeBtn.classList.toggle("hidden", state.atBottom);
    });
    el.resumeBtn.addEventListener("click", () => {
      state.atBottom = true;
      el.chatBody.scrollTop = el.chatBody.scrollHeight;
      el.resumeBtn.classList.add("hidden");
    });

    el.chatBody.addEventListener("click", (e) => {
      const q = e.target.closest(".qbtn");
      if (q) {
        const node = q.closest(".msg");
        const login = node?.dataset.login;
        if (!login) return;
        const act = q.dataset.q;
        if (!canTouch()) { toast("Нужна роль «Модератор» или «Стример»"); return; }
        if (act === "delete") localDelete(login, node);
        else if (act === "timeout") localTimeout(login, 600);
        else if (act === "ban") localBan(login);
        return;
      }
      const menuBtn = e.target.closest(".msg-menu-btn");
      if (menuBtn) {
        const node = menuBtn.closest(".msg");
        if (node) openModMenu(menuBtn, node);
        return;
      }
      const name = e.target.closest(".name[data-user]");
      if (name) {
        const login = name.dataset.user;
        if (login) openUserCard(name, login);
      }
    });

    for (const list of [el.channelList, el.activeList, el.alsoList]) {
      if (!list) continue;
      list.addEventListener("contextmenu", (e) => {
        const item = e.target.closest(".ch-item");
        if (!item) return;
        openChannelStaffMenu(item.dataset.channel, e);
      });
    }

    document.addEventListener("click", (e) => {
      if (openMenu && !openMenu.contains(e.target) && !e.target.closest("#topAvatarWrap")) closeMenus();
      const ep = document.getElementById("emotePicker");
      if (ep && ep.classList.contains("open") && !ep.contains(e.target) && !e.target.closest("#emoteBtn")) ep.classList.remove("open");
      if (!e.target.closest("#rolePanel") && !e.target.closest("#roleBtn") && !e.target.closest("[data-tm='role']")) el.rolePanel.classList.remove("open");
      if (!e.target.closest("#modPanel") && !e.target.closest("#modPanelBtn")) el.modPanel.classList.remove("open");
      if (e.target === el.dirModal) el.dirModal.classList.add("hidden");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeAllPanels();
      }
    });

    el.roleBtn.addEventListener("click", () => { el.modPanel.classList.remove("open"); el.rolePanel.classList.toggle("open"); });
    el.roleClose.addEventListener("click", () => el.rolePanel.classList.remove("open"));
    el.modPanelBtn.addEventListener("click", () => { el.rolePanel.classList.remove("open"); renderModPanel(); el.modPanel.classList.toggle("open"); });
    el.modClose.addEventListener("click", () => el.modPanel.classList.remove("open"));
    el.modBody.addEventListener("click", (e) => {
      const staff = e.target.closest("[data-staff]");
      if (staff) {
        const act = staff.dataset.staff;
        if (act === "title") return staffSetTitle();
        if (act === "game") return staffSetGame();
        if (act === "offline") return staffToggleOffline();
        if (act === "clearAll") return staffClearMessages();
        if (act === "banStreamer") return staffBanStreamer();
        if (act === "unbanAll") return staffUnbanAll();
        return;
      }
      const unban = e.target.closest("[data-unban]");
      if (unban) return localUnban(unban.dataset.unban);
      const unmod = e.target.closest("[data-unmod]");
      if (unmod) return localRemoveMod(unmod.dataset.unmod);
      if (e.target.closest("#mpClear")) return localClearChat();
    });
    el.modBody.addEventListener("change", (e) => {
      const id = e.target.id;
      if (id === "mpSlow") {
        setChatSetting("slow", parseInt(e.target.value, 10) || 0,
          `Медленный режим: ${state.chatSettings.slow} с.`, "Медленный режим выключен.");
      } else if (id === "mpSubs") {
        setChatSetting("subs", e.target.checked, "Чат только для подписчиков.", "Ограничение для подписчиков снято.");
      } else if (id === "mpFollowers") {
        setChatSetting("followers", e.target.checked, "Чат только для фолловеров.", "Ограничение для фолловеров снято.");
      } else if (id === "mpEmoteOnly") {
        setChatSetting("emoteOnly", e.target.checked, "Режим «Только эмоуты» включён.", "Режим «Только эмоуты» выключен.");
      } else if (id === "mpUnique") {
        setChatSetting("unique", e.target.checked, "Режим «Уникальные сообщения» включён.", "Режим «Уникальные сообщения» выключен.");
      }
    });
    el.chatSettingsBtn.addEventListener("click", () => openChatSettings(el.chatSettingsBtn));
    el.emoteBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleEmotePicker(); });
    el.unpinBtn.addEventListener("click", unpinMessage);

    el.bellBtn.addEventListener("click", openNotifications);
    el.whisperBtn.addEventListener("click", openWhispers);
    el.bitsBtn.addEventListener("click", openBits);
    el.topAvatarWrap.addEventListener("click", openTopMenu);
    el.subBtn.addEventListener("click", () => {
      const ch = state.channel;
      if (!ch) return;
      if (state.subscribed.has(ch)) {
        state.subscribed.delete(ch);
        toast("Подписка отменена");
      } else {
        state.subscribed.add(ch);
        toast("Ты подписан на " + ch);
      }
      saveSubs();
      syncSubBtn();
    });
    el.shareBtn && el.shareBtn.addEventListener("click", share);
    el.heartBtn.addEventListener("click", () => {
      const ch = state.channel;
      if (!ch) return;
      if (state.follows.map(cleanChannel).includes(ch)) {
        state.follows = state.follows.filter((l) => cleanChannel(l) !== ch);
        toast(`Вы больше не отслеживаете ${ch}`);
        el.heartBtn.classList.remove("on");
      } else {
        state.follows.unshift(ch);
        toast(`Вы отслеживаете ${ch}`);
        el.heartBtn.classList.add("on");
      }
      try { localStorage.setItem("twitchsim.follows.v1", JSON.stringify(state.follows)); } catch (e) { /* ignore */ }
      refreshSidebar();
    });
    el.bellChannelBtn.addEventListener("click", () => toast(`Уведомления о стриме ${state.channel} включены`));
    if (el.activeMore) el.activeMore.addEventListener("click", () => { state.activeLimit = (state.activeLimit || 6) + 6; renderActiveAndAlso(); });
    el.collapseBtn.addEventListener("click", () => document.body.classList.toggle("nav-collapsed"));
    el.logoBtn.addEventListener("click", (e) => { e.preventDefault(); document.body.classList.remove("theater"); showHome(); });
    el.navBrowse.addEventListener("click", (e) => { e.preventDefault(); showHome(); });
    el.navWatch.addEventListener("click", (e) => { e.preventDefault(); openDirectory(); });
    el.navMore.addEventListener("click", () => toast("Это меню пока недоступно"));
    el.followedLink.addEventListener("click", (e) => { e.preventDefault(); el.channelList.scrollIntoView({ block: "start", behavior: "smooth" }); });
    if (el.sidebarMore) el.sidebarMore.addEventListener("click", () => { state.sidebarLimit = (state.sidebarLimit || 10) + 10; refreshSidebar(); });
    el.dirClose.addEventListener("click", () => el.dirModal.classList.add("hidden"));
    el.dirGrid.addEventListener("click", (e) => {
      const card = e.target.closest("[data-ch]");
      if (card) { el.dirModal.classList.add("hidden"); switchChannel(card.dataset.ch); }
    });
    if (el.homeGrid) {
      el.homeGrid.addEventListener("click", (e) => {
        const card = e.target.closest("[data-ch]");
        if (card && card.dataset.ch) switchChannel(card.dataset.ch);
      });
    }

    el.rpNameInput.addEventListener("input", () => {
      state.me.name = el.rpNameInput.value.replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 25) || "boOorld";
      state.me.login = cleanChannel(state.me.name) || "boOorld";
      syncMeUI();
    });
    el.rpAvatarInput.addEventListener("change", () => {
      state.me.avatar = el.rpAvatarInput.value.trim();
      syncMeUI();
    });
    el.rpColor.addEventListener("input", () => { state.me.color = el.rpColor.value; syncMeUI(); });
    el.rpMonths.addEventListener("input", () => {
      state.me.months = Math.max(1, Math.min(120, parseInt(el.rpMonths.value, 10) || 1));
      syncMeUI();
    });
    el.rpRoles.addEventListener("change", (e) => {
      const role = e.target.dataset.role;
      if (!role) return;
      state.me.roles[role] = e.target.checked;
      syncMeUI();
    });
    el.roleReset.addEventListener("click", () => {
      for (const k of Object.keys(state.me.roles)) state.me.roles[k] = false;
      state.me.color = "#9147ff";
      state.me.months = 3;
      syncMeUI();
    });

    el.notifDot.addEventListener("click", (e) => { e.stopPropagation(); el.notifDot.style.display = "none"; });
  }

  function autoGrow() {
    const t = el.chatInput;
    t.style.height = "auto";
    t.style.height = Math.min(120, t.scrollHeight) + "px";
  }
  function updateCount() {
    const n = el.chatInput.value.length;
    el.composerCount.textContent = `${n}/500`;
    el.sendBtn.classList.toggle("ready", n > 0);
  }

  /* ---------------- тик ---------------- */
  function tick() {
    let changed = false;
    for (const [login, b] of state.bans) {
      if (b.until && b.until <= Date.now()) { state.bans.delete(login); changed = true; }
    }
    if (changed) renderModPanel();
    const info = state.info[state.channel];
    if (info?.stream) {
      el.streamUptime.textContent = fmtUptime(info.stream.createdAt);
      el.streamViewers.textContent = fmtViewers(info.stream.viewersCount);
    }
    if (el.chatRate) {
      const now = Date.now();
      state.msgTimes = state.msgTimes.filter((t) => now - t < 10000);
      const rate = state.msgTimes.length / 10;
      el.chatRate.textContent = rate > 0 ? rate.toFixed(1).replace(".", ",") + " сообщ/с" : "";
    }
  }

  /* ---------------- старт ---------------- */
  async function init() {
    loadMe();
    updateCount();
    buildPlayerTools();
    buildEmotePicker();
    bindUI();
    // Главный экран открываем сразу, не дожидаясь сетевых запросов.
    const qs = new URLSearchParams(location.search);
    const fromUrl = qs.get("channel");
    const wantHome = !fromUrl || !!qs.get("home");
    if (wantHome) showHome();
    syncMeUI();
    await loadGlobalBadges();
    await load7tv(null, state.me.id);
    await initOauth();
    if (!wantHome) switchChannel(fromUrl);
    refreshSidebar();
    try { load7tv(state.roomId, state.me.id); } catch (e) { /* ignore */ }

    setInterval(tick, 1000);
    setInterval(() => { refreshSidebar(); }, 60000);
  }

  init();
})();
