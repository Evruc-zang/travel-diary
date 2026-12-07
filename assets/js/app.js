/* =========================================================
   Travel Diary · 旅行记录
   左：照片 / 视频（可添加、可拖拽、可点开大图）
   右：文字说明（标题、链接行、TL;DR、正文）
   按月归档，数据保存在本机浏览器（IndexedDB）。
   ========================================================= */

const MONTHS_EN = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTHS_CN = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const STORAGE_KEY = "travel-diary-state-v1";
const LEGACY_STORAGE_KEY = "travel-atlas-state-v1";
const DB_NAME = "travel-diary-db";
const DB_STORE = "journal";
const MAX_MEDIA = 30;
const MAX_IMAGE_EDGE = 1800;
const IMAGE_QUALITY = 0.82;
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
const SEED_URL = "data/trips.json";

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

const els = {
  yearList: $("#yearList"),
  railStats: $("#railStats"),
  searchInput: $("#searchInput"),
  searchClear: $("#searchClear"),
  timeline: $("#timeline"),
  demoBadge: $("#demoBadge"),
  demoClear: $("#demoClear"),
  themeToggle: $("#themeToggle"),
  themeLabel: $("#themeLabel"),
  addTripBtn: $("#addTripBtn"),
  dataBtn: $("#dataBtn"),
  dataBtnMobile: $("#dataBtnMobile"),
  mobileYear: $("#mobileYear"),
  mobileAdd: $("#mobileAdd"),
  mobileSearch: $("#mobileSearch"),
  mobileSearchWrap: $("#mobileSearchWrap"),
  mobileSearchInput: $("#mobileSearchInput"),
  detail: $("#detail"),
  detailBody: $("#detailBody"),
  detailClose: $("#detailClose"),
  scrim: $("#scrim"),
  tripDialog: $("#tripDialog"),
  tripForm: $("#tripForm"),
  tripDialogTitle: $("#tripDialogTitle"),
  tripDialogKicker: $("#tripDialogKicker"),
  formError: $("#formError"),
  dataDialog: $("#dataDialog"),
  dataCount: $("#dataCount"),
  dataSaved: $("#dataSaved"),
  exportBtn: $("#exportBtn"),
  importBtn: $("#importBtn"),
  resetSeedBtn: $("#resetSeedBtn"),
  clearAllBtn: $("#clearAllBtn"),
  photoInput: $("#photoInput"),
  importInput: $("#importInput"),
  lightbox: $("#lightbox"),
  lightboxFigure: $("#lightboxFigure"),
  lightboxCaption: $("#lightboxCaption"),
  lightboxCounter: $("#lightboxCounter"),
  lightboxDelete: $("#lightboxDelete"),
  lightboxClose: $("#lightboxClose"),
  lightboxPrev: $("#lightboxPrev"),
  lightboxNext: $("#lightboxNext"),
  toast: $("#toast"),
  footYear: $("#footYear")
};

const state = {
  trips: [],
  selectedId: null,
  year: "all",
  query: "",
  theme: "day",
  demoIds: new Set(),
  savedAt: null,
  editingId: null,
  pendingMediaTripId: null,
  lightbox: { tripId: null, index: 0 }
};

let saveTimer = null;
let dbPromise = null;
let toastTimer = null;

/* ---------- Storage ---------- */

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("no-indexeddb"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("idb-open-failed"));
  });
  return dbPromise;
}

async function readDB() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const req = tx.objectStore(DB_STORE).get("state");
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function writeDB(value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).put(value, "state");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readLocal() {
  for (const key of [STORAGE_KEY, LEGACY_STORAGE_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (err) {
      /* ignore broken cache */
    }
  }
  return null;
}

function writeLocal(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch (err) {
    return false;
  }
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    flushSave();
  }, 220);
}

function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const snapshot = serializeState();
  writeDB(snapshot).catch(() => writeLocal(snapshot));
  writeLocal(snapshot);
}

function serializeState() {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    selectedId: state.selectedId,
    theme: state.theme,
    demoIds: Array.from(state.demoIds),
    trips: state.trips
  };
}

/* ---------- Normalisation ---------- */

function isDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function safeMediaSrc(value) {
  if (typeof value !== "string") return "";
  const src = value.trim();
  if (!src) return "";
  if (/^data:(image|video)\//i.test(src)) return src;
  if (/^https?:\/\//i.test(src)) return src;
  if (/^assets\//.test(src)) return src;
  if (/^\.?\/?(images|media)\//.test(src)) return src;
  return "";
}

function normalizeMedia(raw) {
  if (!raw || typeof raw !== "object") return null;
  const type = raw.type === "video" ? "video" : "image";
  const src = safeMediaSrc(raw.src);
  if (!src) return null;
  const media = {
    id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
    type,
    src,
    caption: typeof raw.caption === "string" ? raw.caption.slice(0, 80) : "",
    alt: typeof raw.alt === "string" ? raw.alt.slice(0, 120) : ""
  };
  if (type === "video") {
    media.poster = safeMediaSrc(raw.poster);
    media.duration = Number.isFinite(Number(raw.duration)) ? Number(raw.duration) : null;
  }
  return media;
}

function normalizeTrip(raw) {
  if (!raw || typeof raw !== "object") return null;
  const city = String(raw.city || "").trim().slice(0, 24);
  const start = isDate(raw.start) ? raw.start : "";
  if (!city || !start) return null;
  const end = isDate(raw.end) && raw.end >= start ? raw.end : start;
  const id = typeof raw.id === "string" && raw.id ? raw.id : uid();
  const legacyPhotos = Array.isArray(raw.photos) ? raw.photos : [];
  const mediaSource = Array.isArray(raw.media) ? raw.media : legacyPhotos.map((p) => ({ ...p, type: "image" }));
  const media = mediaSource.map(normalizeMedia).filter(Boolean).slice(0, MAX_MEDIA);
  return {
    id,
    city,
    cityEn: String(raw.cityEn || "").trim().slice(0, 40),
    country: String(raw.country || "").trim().slice(0, 30),
    start,
    end,
    summary: String(raw.summary || "").trim().slice(0, 120),
    note: String(raw.note || "").slice(0, 2000),
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
      : [],
    media,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString()
  };
}

function normalizeTrips(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  rawList.forEach((raw) => {
    const trip = normalizeTrip(raw);
    if (!trip) return;
    if (seen.has(trip.id)) trip.id = uid();
    seen.add(trip.id);
    out.push(trip);
  });
  return out;
}

/* ---------- Seed ---------- */

async function loadSeed() {
  try {
    const res = await fetch(`${SEED_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`seed ${res.status}`);
    const data = await res.json();
    const trips = normalizeTrips(Array.isArray(data) ? data : data.trips);
    return { trips, meta: (data && !Array.isArray(data) && data.meta) || null };
  } catch (err) {
    console.warn("[travel-diary] seed unavailable", err);
    return { trips: [], meta: null };
  }
}

/* ---------- Helpers ---------- */

function uid() {
  return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function todayISO() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function dateParts(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return {
    year: y,
    month: m,
    day: d,
    weekday: WEEKDAYS[date.getUTCDay()]
  };
}

function daysBetween(start, end) {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

function fullRange(trip) {
  const s = dateParts(trip.start);
  const e = dateParts(trip.end);
  if (trip.start === trip.end) return `${s.year}年${s.month}月${s.day}日`;
  if (s.year === e.year && s.month === e.month) return `${s.year}年${s.month}月${s.day}日 – ${e.day}日`;
  if (s.year === e.year) return `${s.year}年${s.month}月${s.day}日 – ${e.month}月${e.day}日`;
  return `${s.year}年${s.month}月${s.day}日 – ${e.year}年${e.month}月${e.day}日`;
}

function sortTrips(list = state.trips) {
  return [...list].sort((a, b) => {
    if (a.start !== b.start) return a.start < b.start ? 1 : -1;
    return a.city.localeCompare(b.city, "zh-Hans-CN");
  });
}

function scopedTrips() {
  return state.year === "all"
    ? sortTrips()
    : sortTrips(state.trips.filter((t) => t.start.startsWith(`${state.year}-`)));
}

function visibleTrips() {
  const q = state.query.trim().toLowerCase();
  const list = scopedTrips();
  if (!q) return list;
  return list.filter((trip) => {
    const haystack = [trip.city, trip.cityEn, trip.country, trip.summary, trip.note, trip.tags.join(" ")]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

function getTrip(id) {
  return state.trips.find((t) => t.id === id) || null;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

function highlight(text, query) {
  const safe = escapeHtml(text);
  const q = query.trim();
  if (!q) return safe;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return safe.replace(new RegExp(escaped, "gi"), (m) => `<mark>${m}</mark>`);
}

function mediaKindLabel(media) {
  if (!media) return "";
  return media.type === "video" ? "视频" : "照片";
}

function countLabel(media) {
  const total = media.length;
  const videos = media.filter((m) => m.type === "video").length;
  if (!total) return "还没有媒体";
  if (!videos) return `${total} 张照片`;
  if (videos === total) return `${total} 段视频`;
  return `${total} 项（含 ${videos} 段视频）`;
}

function formatClock(iso) {
  if (!iso) return "尚未保存";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "尚未保存";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function showToast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("is-visible"), 2600);
}

function syncBodyLock() {
  const locked = !!(
    (els.detail && els.detail.classList.contains("is-open") && window.innerWidth <= 820) ||
    (els.tripDialog && els.tripDialog.open) ||
    (els.dataDialog && els.dataDialog.open) ||
    (els.lightbox && !els.lightbox.hidden)
  );
  document.body.classList.toggle("is-locked", locked);
  if (els.scrim) els.scrim.classList.toggle("is-open", !!(els.detail && els.detail.classList.contains("is-open")));
}

/* ---------- Render ---------- */

function renderAll(options = {}) {
  renderYearNav();
  renderMobileYears();
  renderStats();
  renderTimeline();
  renderDetail();
  updateChrome();
  updateDataStatus();
  if (options.animate) {
    els.timeline.classList.add("animate-in");
    setTimeout(() => els.timeline.classList.remove("animate-in"), 1400);
  }
}

function renderYearNav() {
  if (!els.yearList) return;
  const years = new Map();
  state.trips.forEach((trip) => {
    const year = dateParts(trip.start).year;
    years.set(year, (years.get(year) || 0) + 1);
  });
  const sorted = Array.from(years.keys()).sort((a, b) => b - a);
  const items = [{ key: "all", label: "全部", count: state.trips.length }]
    .concat(sorted.map((year) => ({ key: String(year), label: String(year), count: years.get(year) })));

  els.yearList.innerHTML = items
    .map((item) => {
      const active = item.key === state.year;
      return `<button class="year-btn${active ? " is-active" : ""}" type="button" data-year="${item.key}" aria-pressed="${active}">${item.label}<span class="year-count">${item.count}</span></button>`;
    })
    .join("");
}

function renderMobileYears() {
  if (!els.mobileYear) return;
  const years = Array.from(new Set(state.trips.map((t) => dateParts(t.start).year))).sort((a, b) => b - a);
  els.mobileYear.innerHTML = [`<option value="all">全部年份</option>`]
    .concat(years.map((y) => `<option value="${y}">${y} 年</option>`))
    .join("");
  els.mobileYear.value = state.year;
}

function renderStats() {
  if (!els.railStats) return;
  const trips = scopedTrips();
  const cities = new Set(trips.map((t) => t.city)).size;
  const months = new Set(trips.map((t) => t.start.slice(0, 7))).size;
  const media = trips.reduce((sum, t) => sum + t.media.length, 0);
  const days = trips.reduce((sum, t) => sum + daysBetween(t.start, t.end), 0);
  els.railStats.innerHTML = [
    { value: cities, label: "城市" },
    { value: months, label: "月份" },
    { value: media, label: "照片视频" },
    { value: days, label: "在途天" }
  ]
    .map((s) => `<span class="stat"><span class="stat-value">${s.value}</span><span class="stat-label">${s.label}</span></span>`)
    .join("");
}

function groupedByMonth(trips) {
  const groups = new Map();
  trips.forEach((trip) => {
    const key = trip.start.slice(0, 7);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(trip);
  });
  return Array.from(groups.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

function renderTimeline() {
  if (!els.timeline) return;
  const trips = visibleTrips();
  if (!trips.length) {
    els.timeline.innerHTML = emptyState();
    return;
  }
  els.timeline.innerHTML = groupedByMonth(trips)
    .map(([key, list], index) => monthBlock(key, list, index))
    .join("");
}

function monthBlock(key, list, index) {
  const [year, month] = key.split("-").map(Number);
  const mediaCount = list.reduce((sum, t) => sum + t.media.length, 0);
  return `
    <section class="month" id="month-${key}" style="--i:${index}">
      <header class="month-head">
        <span class="month-number">${String(month).padStart(2, "0")}<sup>${year}</sup></span>
        <span class="month-label"><strong>${MONTHS_EN[month - 1]} · ${year}</strong><span>${MONTHS_CN[month - 1]}</span></span>
        <span class="month-count">${list.length} 座城市 · ${mediaCount} 项媒体</span>
      </header>
      ${list.map((trip) => entryCard(trip)).join("")}
    </section>`;
}

function entryCard(trip) {
  const first = trip.media[0] || null;
  const parts = dateParts(trip.start);
  const active = trip.id === state.selectedId;
  const detailUrl = makeTripLink(trip);

  const mediaInner = first
    ? first.type === "video"
      ? videoMarkup(first, "entry-media-video", { muted: true, preload: "metadata", poster: true })
      : `<img src="${escapeHtml(first.src)}" alt="${escapeHtml(first.alt || `${trip.city} 的旅行照片`)}" loading="lazy" decoding="async">`
    : `<span class="media-empty" aria-hidden="true">${escapeHtml(trip.city.slice(0, 1))}</span>`;

  const badge = first
    ? `<span class="media-badge${first.type === "video" ? " is-video" : ""}">${first.type === "video" ? "▶ VIDEO" : "PHOTO"}</span>`
    : "";
  const countBadge = trip.media.length > 1 ? `<span class="media-count">${trip.media.length} 项</span>` : "";

  const strip = trip.media.slice(0, 4).map((m, i) => {
    const thumb = m.type === "video"
      ? (m.poster ? `<img src="${escapeHtml(m.poster)}" alt="">` : `<span class="media-empty" aria-hidden="true">▶</span>`)
      : `<img src="${escapeHtml(m.src)}" alt="" loading="lazy">`;
    return `<button class="strip-item${i === 0 ? " is-current" : ""}" type="button" data-open-entry="${trip.id}" data-media-index="${i}" aria-label="查看第 ${i + 1} 项媒体">${thumb}</button>`;
  }).join("");
  const more = trip.media.length > 4 ? `<span class="strip-more">+${trip.media.length - 4}</span>` : "";

  const tags = trip.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");
  const links = [
    first ? `<a href="${escapeHtml(first.src)}" target="_blank" rel="noopener" data-media-link="${trip.id}" data-media-index="0">[media]</a>` : "",
    `<a href="${escapeHtml(detailUrl)}" data-open-entry="${trip.id}">[detail]</a>`,
    `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${trip.city} ${trip.country}`)}" target="_blank" rel="noopener">[map]</a>`,
    trip.tags.length ? `<a href="#month-${trip.start.slice(0, 7)}" data-tag-link="${escapeHtml(trip.tags[0])}">[${escapeHtml(trip.tags[0])}]</a>` : ""
  ].filter(Boolean);

  return `
    <article class="entry${active ? " is-active" : ""}" data-trip-id="${trip.id}" aria-labelledby="title-${trip.id}">
      <div class="entry-media">
        <button class="entry-media-btn" type="button" data-open-entry="${trip.id}" aria-label="打开 ${escapeHtml(trip.city)} 的媒体">
          ${mediaInner}
        </button>
        ${badge}
        ${countBadge}
        ${strip ? `<div class="media-strip">${strip}${more}</div>` : ""}
      </div>
      <div class="entry-body">
        <h3 class="entry-title" id="title-${trip.id}">${highlight(trip.city, state.query)}</h3>
        ${trip.cityEn ? `<p class="entry-sub">${highlight(trip.cityEn, state.query)}</p>` : ""}
        <p class="entry-links">${links.map((l, i) => (i ? `<span class="link-sep"></span>${l}` : l)).join("")}</p>
        <p class="entry-people">${escapeHtml(trip.country || "地点未填写")} · ${fullRange(trip)} · ${daysBetween(trip.start, trip.end)} 天<i>${parts.weekday === "六" || parts.weekday === "日" ? " †" : ""}</i></p>
        ${trip.summary ? `<p class="entry-tldr"><strong>TL;DR:</strong> ${highlight(trip.summary, state.query)}</p>` : ""}
        ${trip.note ? `<p class="entry-note">${highlight(trip.note, state.query)}</p>` : ""}
        <div class="entry-foot">
          <div class="tags">${tags}</div>
          <button class="entry-open${trip.media.some((m) => m.type === "video") ? " is-video" : ""}" type="button" data-open-entry="${trip.id}">
            <span class="dot" aria-hidden="true"></span>打开 · ${countLabel(trip.media)}
          </button>
        </div>
      </div>
    </article>`;
}

function makeTripLink(trip) {
  const base = location.href.split("#")[0];
  return `${base}#month-${trip.start.slice(0, 7)}-${encodeURIComponent(trip.city)}`;
}

function videoMarkup(media, className, opts = {}) {
  const poster = opts.poster && media.poster ? ` poster="${escapeHtml(media.poster)}"` : "";
  const muted = opts.muted ? " muted" : "";
  return `<video class="${className}" src="${escapeHtml(media.src)}"${poster}${muted} controls preload="${opts.preload || "metadata"}" playsinline></video>`;
}

function emptyState() {
  const searching = state.query.trim();
  return `
    <div class="empty-state">
      <span class="empty-glyph" aria-hidden="true">${searching ? "？" : "TD"}</span>
      <h3>${searching ? `没有找到「${escapeHtml(searching)}」` : "这里还没有旅行记录"}</h3>
      <p>${searching ? "换个城市名、标签或关键词试试，或者清空搜索回到全部记录。" : "添加第一段旅程，左边放照片或视频，右边写说明，它会自动归到对应的月份里。"}</p>
      <button class="btn btn-primary" type="button" data-action="${searching ? "clear-search" : "add-trip"}">${searching ? "清空搜索" : "＋ 添加第一段旅程"}</button>
    </div>`;
}

function updateChrome() {
  if (els.demoBadge) els.demoBadge.hidden = !state.trips.some((t) => state.demoIds.has(t.id));
  if (els.searchClear) els.searchClear.hidden = !state.query;
  if (els.footYear) els.footYear.textContent = `© ${new Date().getFullYear()}`;
  const active = state.selectedId;
  $$(".entry", els.timeline).forEach((node) => {
    node.classList.toggle("is-active", node.dataset.tripId === active);
  });
}

function updateDataStatus() {
  if (els.dataCount) els.dataCount.textContent = `${state.trips.length} 段旅程`;
  if (els.dataSaved) els.dataSaved.textContent = formatClock(state.savedAt);
}

/* ---------- Detail panel ---------- */

function getSelectedTrip() {
  return getTrip(state.selectedId);
}

function renderDetail() {
  if (!els.detailBody) return;
  const trip = getSelectedTrip();
  if (!trip) {
    els.detailBody.innerHTML = `
      <div class="detail-empty">
        <p>左侧是照片与视频，右侧是文字说明。<br>点开一段旅程，就能在这里查看全部媒体、补充说明。</p>
        <button class="btn btn-primary" type="button" data-action="add-trip">＋ 添加一段旅程</button>
      </div>`;
    return;
  }

  const index = Math.min(state.lightbox.index, Math.max(0, trip.media.length - 1));
  const current = trip.media[index] || null;

  const stage = current
    ? current.type === "video"
      ? videoMarkup(current, "detail-video", { preload: "metadata" })
      : `<img src="${escapeHtml(current.src)}" alt="${escapeHtml(current.alt || `${trip.city} 的照片`)}" decoding="async">`
    : `<span class="media-empty" aria-hidden="true">${escapeHtml(trip.city.slice(0, 1))}</span>`;

  const list = trip.media.map((m, i) => {
    const inner = m.type === "video"
      ? `${m.poster ? `<img src="${escapeHtml(m.poster)}" alt="" loading="lazy">` : `<span class="media-empty" aria-hidden="true">▶</span>`}<span class="play-dot" aria-hidden="true">▶</span>`
      : `<img src="${escapeHtml(m.src)}" alt="" loading="lazy">`;
    return `<button class="media-item${i === index ? " is-current" : ""}" type="button" data-pick-media="${i}" aria-label="第 ${i + 1} 项：${mediaKindLabel(m)}">${inner}</button>`;
  }).join("");

  const tags = trip.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");

  els.detailBody.innerHTML = `
    <div class="detail-intro">
      <h3 class="detail-city">${escapeHtml(trip.city)}${trip.cityEn ? `<span>${escapeHtml(trip.cityEn)}</span>` : ""}</h3>
      <p class="detail-meta">
        <span>${escapeHtml(trip.country || "地点未填写")}</span>
        <span>${fullRange(trip)}</span>
        <span>${countLabel(trip.media)}</span>
      </p>
    </div>
    <div class="detail-stage">
      ${stage}
      ${current && current.caption ? `<span class="stage-caption">${escapeHtml(current.caption)}</span>` : ""}
    </div>
    <div class="media-list">${list}</div>
    <div class="add-media">
      <button class="add-media-btn" type="button" data-add-media="${trip.id}"><span aria-hidden="true">＋</span><span>添加照片 / 视频</span></button>
      ${current ? `<button class="add-media-btn" type="button" data-open-lightbox="${index}" aria-label="放大查看"><span aria-hidden="true">⤢</span></button>` : ""}
    </div>
    ${trip.summary ? `<p class="entry-tldr" style="margin-top:16px"><strong>TL;DR:</strong> ${escapeHtml(trip.summary)}</p>` : ""}
    ${trip.note ? `<div class="detail-note"><p>${escapeHtml(trip.note)}</p></div>` : ""}
    ${tags ? `<div class="tags" style="margin-top:14px">${tags}</div>` : ""}
    <div class="detail-actions">
      <button class="text-btn" type="button" data-edit="${trip.id}">编辑说明</button>
      <button class="text-btn danger" type="button" data-delete="${trip.id}">删除这段旅程</button>
    </div>
    <p class="drop-hint">提示：把照片或视频拖进这里，也能直接添加</p>`;
}

function selectTrip(id, options = {}) {
  const trip = getTrip(id);
  if (!trip) return;
  state.selectedId = trip.id;
  state.lightbox.index = Math.max(0, Math.min(Number(options.index) || 0, trip.media.length - 1));
  renderDetail();
  updateChrome();
  openDetail();
  if (els.detailBody) els.detailBody.scrollTop = 0;
  persist();
}

function openDetail() {
  els.detail.classList.add("is-open");
  els.detail.setAttribute("aria-hidden", "false");
  syncBodyLock();
}

function closeDetail() {
  els.detail.classList.remove("is-open");
  els.detail.setAttribute("aria-hidden", "true");
  syncBodyLock();
}

/* ---------- Theme ---------- */

function applyTheme(theme) {
  state.theme = theme === "night" ? "night" : "day";
  document.documentElement.setAttribute("data-theme", state.theme);
  if (els.themeLabel) els.themeLabel.textContent = state.theme === "night" ? "日间" : "夜间";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", state.theme === "night" ? "#111111" : "#ffffff");
}

function toggleTheme() {
  applyTheme(state.theme === "night" ? "day" : "night");
  persist();
}

/* ---------- Trip dialog ---------- */

function openTripDialog(trip = null) {
  state.editingId = trip ? trip.id : null;
  const form = els.tripForm;
  form.reset();
  hideFormError();
  if (trip) {
    els.tripDialogKicker.textContent = "EDIT ENTRY";
    els.tripDialogTitle.textContent = `编辑「${trip.city}」`;
    form.elements.city.value = trip.city;
    form.elements.cityEn.value = trip.cityEn;
    form.elements.country.value = trip.country;
    form.elements.start.value = trip.start;
    form.elements.end.value = trip.end;
    form.elements.summary.value = trip.summary;
    form.elements.note.value = trip.note;
    form.elements.tags.value = trip.tags.join(", ");
  } else {
    els.tripDialogKicker.textContent = "NEW ENTRY";
    els.tripDialogTitle.textContent = "添加一段旅程";
    form.elements.start.value = todayISO();
    form.elements.end.value = todayISO();
  }
  els.tripDialog.showModal();
  syncBodyLock();
  setTimeout(() => form.elements.city.focus(), 60);
}

function closeTripDialog() {
  if (els.tripDialog.open) els.tripDialog.close();
  syncBodyLock();
}

function showFormError(message) {
  if (!els.formError) return;
  els.formError.textContent = message;
  els.formError.hidden = false;
}

function hideFormError() {
  if (!els.formError) return;
  els.formError.hidden = true;
  els.formError.textContent = "";
}

function handleTripSubmit(event) {
  event.preventDefault();
  const form = els.tripForm;
  const data = new FormData(form);
  const city = String(data.get("city") || "").trim();
  const start = String(data.get("start") || "").trim();
  const endRaw = String(data.get("end") || "").trim();
  const end = endRaw || start;

  if (!city) {
    showFormError("请填写城市名称。");
    form.elements.city.focus();
    return;
  }
  if (!start || !isDate(start)) {
    showFormError("请选择开始日期。");
    form.elements.start.focus();
    return;
  }
  if (endRaw && end < start) {
    showFormError("结束日期不能早于开始日期。");
    form.elements.end.focus();
    return;
  }

  const tags = String(data.get("tags") || "")
    .split(/[,，、]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8);

  const payload = {
    city: city.slice(0, 24),
    cityEn: String(data.get("cityEn") || "").trim().slice(0, 40),
    country: String(data.get("country") || "").trim().slice(0, 30),
    start,
    end,
    summary: String(data.get("summary") || "").trim().slice(0, 120),
    note: String(data.get("note") || "").trim().slice(0, 2000),
    tags,
    updatedAt: new Date().toISOString()
  };

  if (state.editingId) {
    const trip = getTrip(state.editingId);
    if (trip) {
      Object.assign(trip, payload);
      if (!state.year || (state.year !== "all" && !trip.start.startsWith(`${state.year}-`))) {
        state.year = "all";
      }
      state.selectedId = trip.id;
      showToast(`已更新「${trip.city}」`);
    }
  } else {
    const trip = normalizeTrip({ ...payload, id: uid(), media: [] });
    state.trips.push(trip);
    state.year = "all";
    state.selectedId = trip.id;
    showToast(`已添加「${trip.city}」，接下来可以放照片或视频`);
  }

  state.savedAt = new Date().toISOString();
  closeTripDialog();
  state.query = "";
  if (els.searchInput) els.searchInput.value = "";
  renderAll({ animate: true });
  persist();
  const trip = getSelectedTrip();
  if (trip) {
    if (!isMobileDetail()) openDetail();
    setTimeout(() => revealEntry(trip.id), 120);
  }
}

function isMobileDetail() {
  return window.innerWidth <= 820;
}

// 只滚到条目上沿，避免被 sticky 顶栏盖住
function revealEntry(tripId) {
  const node = document.getElementById(`title-${tripId}`);
  if (!node) return;
  const bar = isMobileDetail() ? 56 + 10 : 20;
  const top = node.getBoundingClientRect().top + window.scrollY - bar;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

function deleteTrip(id) {
  const trip = getTrip(id);
  if (!trip) return;
  const ok = window.confirm(`确定删除「${trip.city}」这段旅程吗？照片和视频也会一起移除。`);
  if (!ok) return;
  state.trips = state.trips.filter((t) => t.id !== id);
  state.demoIds.delete(id);
  if (state.selectedId === id) state.selectedId = null;
  state.savedAt = new Date().toISOString();
  renderAll();
  if (!getSelectedTrip()) closeDetail();
  persist();
  showToast(`已删除「${trip.city}」`);
}

/* ---------- Media handling ---------- */

async function handleMediaFiles(list, tripId) {
  const trip = getTrip(tripId);
  if (!trip) return;
  const files = Array.from(list || []);
  if (!files.length) return;
  const room = MAX_MEDIA - trip.media.length;
  if (room <= 0) {
    showToast(`每段旅程最多 ${MAX_MEDIA} 项媒体，先删掉一些再加吧`);
    return;
  }
  const accepted = files.slice(0, room);
  const skipped = files.length - accepted.length;
  let added = 0;
  let failed = 0;

  for (const file of accepted) {
    try {
      if (file.type.startsWith("image/")) {
        const src = await compressImage(file);
        trip.media.push({ id: uid(), type: "image", src, caption: "", alt: file.name.replace(/\.[^.]+$/, "") });
        added += 1;
      } else if (file.type.startsWith("video/")) {
        if (file.size > MAX_VIDEO_BYTES) {
          failed += 1;
          continue;
        }
        const src = await readAsDataURL(file);
        const poster = await grabVideoPoster(file).catch(() => "");
        const duration = await readVideoDuration(file).catch(() => null);
        trip.media.push({ id: uid(), type: "video", src, poster, duration, caption: "", alt: file.name.replace(/\.[^.]+$/, "") });
        added += 1;
      }
    } catch (err) {
      console.warn("[travel-diary] media failed", err);
      failed += 1;
    }
  }

  if (added) {
    trip.updatedAt = new Date().toISOString();
    state.selectedId = trip.id;
    state.lightbox.index = Math.max(0, trip.media.length - added);
    state.savedAt = new Date().toISOString();
    renderAll();
    persist();
    showToast(`已添加 ${added} 项媒体${skipped ? `，${skipped} 项超出上限` : ""}${failed ? `，${failed} 项读取失败` : ""}`);
  } else {
    showToast("没有可添加的照片或视频");
  }
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function loadBitmap(file) {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file);
    } catch (err) {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image-decode-failed"));
      img.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

async function compressImage(file) {
  const bitmap = await loadBitmap(file);
  const width = bitmap.width || bitmap.naturalWidth;
  const height = bitmap.height || bitmap.naturalHeight;
  if (!width || !height) return readAsDataURL(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", IMAGE_QUALITY);
  return dataUrl.length > 40 ? dataUrl : readAsDataURL(file);
}

function grabVideoPoster(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      resolve(value);
    };
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.6, (video.duration || 1) / 3);
      } catch (err) {
        finish("");
      }
    };
    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        const w = video.videoWidth || 640;
        const h = video.videoHeight || 360;
        const scale = Math.min(1, 900 / Math.max(w, h));
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.75));
      } catch (err) {
        finish("");
      }
    };
    video.onerror = () => finish("");
    setTimeout(() => finish(""), 4000);
    video.src = url;
    video.load();
  });
}

function readVideoDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const d = Number(video.duration);
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) ? d : null);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

function requestMedia(tripId) {
  state.pendingMediaTripId = tripId;
  els.photoInput.value = "";
  els.photoInput.click();
}

/* ---------- Lightbox ---------- */

function openLightbox(index = state.lightbox.index) {
  const trip = getSelectedTrip();
  if (!trip || !trip.media.length) return;
  state.lightbox.index = (index + trip.media.length) % trip.media.length;
  renderLightbox();
  els.lightbox.hidden = false;
  syncBodyLock();
  setTimeout(() => els.lightboxCaption.focus(), 40);
}

function renderLightbox() {
  const trip = getSelectedTrip();
  if (!trip || !trip.media.length) return;
  const media = trip.media[state.lightbox.index];
  els.lightboxFigure.innerHTML = media.type === "video"
    ? videoMarkup(media, "lightbox-video", { preload: "metadata" })
    : `<img src="${escapeHtml(media.src)}" alt="${escapeHtml(media.alt || `${trip.city} 的照片`)}">`;
  els.lightboxCaption.value = media.caption || "";
  els.lightboxCounter.textContent = `${state.lightbox.index + 1} / ${trip.media.length} · ${mediaKindLabel(media)}`;
  els.lightboxDelete.textContent = media.type === "video" ? "删除这段视频" : "删除这张照片";
  const single = trip.media.length < 2;
  els.lightboxPrev.hidden = single;
  els.lightboxNext.hidden = single;
  renderDetail();
}

function moveLightbox(step) {
  const trip = getSelectedTrip();
  if (!trip || !trip.media.length) return;
  state.lightbox.index = (state.lightbox.index + step + trip.media.length) % trip.media.length;
  renderLightbox();
}

function closeLightbox() {
  els.lightbox.hidden = true;
  els.lightboxFigure.innerHTML = "";
  syncBodyLock();
}

function saveLightboxCaption() {
  const trip = getSelectedTrip();
  if (!trip) return;
  const media = trip.media[state.lightbox.index];
  if (!media) return;
  const value = els.lightboxCaption.value.trim().slice(0, 80);
  if (media.caption === value) return;
  media.caption = value;
  trip.updatedAt = new Date().toISOString();
  state.savedAt = new Date().toISOString();
  renderDetail();
  persist();
}

function deleteLightboxMedia() {
  const trip = getSelectedTrip();
  if (!trip) return;
  const media = trip.media[state.lightbox.index];
  if (!media) return;
  const ok = window.confirm(`删除这项${mediaKindLabel(media)}？`);
  if (!ok) return;
  trip.media.splice(state.lightbox.index, 1);
  trip.updatedAt = new Date().toISOString();
  state.savedAt = new Date().toISOString();
  if (!trip.media.length) {
    closeLightbox();
    renderAll();
  } else {
    state.lightbox.index = Math.min(state.lightbox.index, trip.media.length - 1);
    renderLightbox();
    renderAll();
  }
  persist();
  showToast(`已删除一项${mediaKindLabel(media)}`);
}

/* ---------- Data dialog ---------- */

function openDataDialog() {
  updateDataStatus();
  els.dataDialog.showModal();
  syncBodyLock();
}

function closeDataDialog() {
  if (els.dataDialog.open) els.dataDialog.close();
  syncBodyLock();
}

function exportData() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const payload = {
    meta: {
      title: "Travel Diary",
      owner: "Evruc-zang",
      version: "1.0",
      exportedAt: now.toISOString()
    },
    trips: sortTrips()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Travel-Diary-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast("已导出 JSON 备份");
}

async function importData(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const raw = Array.isArray(parsed) ? parsed : parsed.trips;
    const trips = normalizeTrips(raw);
    if (!trips.length) throw new Error("no-trips");
    state.trips = trips;
    state.demoIds = new Set();
    state.selectedId = null;
    state.year = "all";
    state.query = "";
    state.savedAt = new Date().toISOString();
    renderAll({ animate: true });
    persist();
    showToast(`已导入 ${trips.length} 段旅程`);
  } catch (err) {
    showToast("导入失败：文件不是有效的 Travel Diary 备份");
  }
}

function resetSeed() {
  loadSeed().then(({ trips }) => {
    if (!trips.length) {
      showToast("示例数据暂时读不到");
      return;
    }
    state.trips = trips;
    state.demoIds = new Set(trips.map((t) => t.id));
    state.selectedId = null;
    state.year = "all";
    state.query = "";
    state.savedAt = new Date().toISOString();
    renderAll({ animate: true });
    persist();
    showToast("已恢复演示内容");
  });
}

function clearAll() {
  if (!window.confirm("清空当前浏览器里的所有记录？这个操作不可撤销（仓库里的文件不受影响）。")) return;
  state.trips = [];
  state.demoIds = new Set();
  state.selectedId = null;
  state.year = "all";
  state.query = "";
  if (els.searchInput) els.searchInput.value = "";
  state.savedAt = new Date().toISOString();
  renderAll();
  closeDetail();
  persist();
  showToast("已清空本机记录");
}

function clearDemoContent() {
  const demoIds = new Set(state.demoIds);
  if (!demoIds.size) return;
  state.trips = state.trips.filter((t) => !demoIds.has(t.id));
  if (state.selectedId && demoIds.has(state.selectedId)) {
    state.selectedId = null;
    closeDetail();
  }
  state.demoIds = new Set();
  state.savedAt = new Date().toISOString();
  renderAll();
  persist();
  showToast("演示内容已移除，现在开始记你自己的旅程吧");
}

/* ---------- Search ---------- */

function setQuery(value) {
  state.query = value;
  const q = value.trim().toLowerCase();
  if (q) {
    const anywhere = sortTrips(state.trips).some((trip) =>
      [trip.city, trip.cityEn, trip.country, trip.summary, trip.note, trip.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
    if (anywhere) state.year = "all";
  }
  if (els.searchInput && els.searchInput.value !== value) els.searchInput.value = value;
  if (els.mobileSearchInput && els.mobileSearchInput.value !== value) els.mobileSearchInput.value = value;
  renderYearNav();
  renderStats();
  renderTimeline();
  updateChrome();
}

function clearSearch() {
  setQuery("");
}

/* ---------- Events ---------- */

function findTripId(node) {
  const entry = node.closest("[data-trip-id]");
  return entry ? entry.dataset.tripId : null;
}

function bindEvents() {
  // Year filter
  els.yearList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-year]");
    if (!btn) return;
    state.year = btn.dataset.year;
    renderAll();
    updateChrome();
  });

  els.mobileYear.addEventListener("change", (event) => {
    state.year = event.target.value;
    renderAll();
  });

  if (els.mobileSearch) {
    els.mobileSearch.addEventListener("click", () => {
      const open = els.mobileSearchWrap.hidden;
      els.mobileSearchWrap.hidden = !open;
      els.mobileSearch.setAttribute("aria-expanded", String(open));
      if (open) setTimeout(() => els.mobileSearchInput.focus(), 40);
    });
    els.mobileSearchInput.addEventListener("input", (event) => setQuery(event.target.value));
    els.mobileSearchInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      els.mobileSearchInput.blur();
      els.mobileSearchWrap.hidden = true;
      els.mobileSearch.setAttribute("aria-expanded", "false");
      const first = $("#timeline .entry", els.timeline);
      if (first) revealEntry(first.dataset.tripId);
    });
  }

  // Search
  els.searchInput.addEventListener("input", (event) => setQuery(event.target.value));
  els.searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") clearSearch();
  });
  els.searchClear.addEventListener("click", () => {
    clearSearch();
    els.searchInput.focus();
  });

  // Timeline interactions
  els.timeline.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]");
    if (action) {
      if (action.dataset.action === "add-trip") openTripDialog();
      if (action.dataset.action === "clear-search") clearSearch();
      return;
    }
    const mediaLink = event.target.closest("[data-media-link]");
    if (mediaLink) {
      event.preventDefault();
      selectTrip(mediaLink.dataset.mediaLink, { index: Number(mediaLink.dataset.mediaIndex) || 0 });
      openLightbox(Number(mediaLink.dataset.mediaIndex) || 0);
      return;
    }
    const tagLink = event.target.closest("[data-tag-link]");
    if (tagLink) {
      event.preventDefault();
      setQuery(tagLink.dataset.tagLink);
      window.scrollTo({ top: els.timeline.offsetTop - 40, behavior: "smooth" });
      return;
    }
    const opener = event.target.closest("[data-open-entry]");
    if (opener) {
      event.preventDefault();
      selectTrip(opener.dataset.openEntry, { index: Number(opener.dataset.mediaIndex) || 0 });
      return;
    }
    const id = findTripId(event.target);
    if (id) selectTrip(id);
  });

  els.timeline.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const id = findTripId(event.target);
    if (id && event.target === event.target.closest("[data-trip-id]")) {
      event.preventDefault();
      selectTrip(id);
    }
  });

  // Detail panel
  els.detail.addEventListener("click", (event) => {
    const add = event.target.closest("[data-add-media]");
    if (add) {
      requestMedia(add.dataset.addMedia);
      return;
    }
    const zoom = event.target.closest("[data-open-lightbox]");
    if (zoom) {
      openLightbox(Number(zoom.dataset.openLightbox) || 0);
      return;
    }
    const pick = event.target.closest("[data-pick-media]");
    if (pick) {
      state.lightbox.index = Number(pick.dataset.pickMedia) || 0;
      renderDetail();
      return;
    }
    const edit = event.target.closest("[data-edit]");
    if (edit) {
      const trip = getTrip(edit.dataset.edit);
      if (trip) openTripDialog(trip);
      return;
    }
    const del = event.target.closest("[data-delete]");
    if (del) {
      deleteTrip(del.dataset.delete);
      return;
    }
    const action = event.target.closest("[data-action]");
    if (action && action.dataset.action === "add-trip") openTripDialog();
  });
  els.detailClose.addEventListener("click", closeDetail);

  // Drag & drop media onto the detail panel
  ["dragenter", "dragover"].forEach((type) => {
    els.detail.addEventListener(type, (event) => {
      if (!event.dataTransfer || !Array.from(event.dataTransfer.types).includes("Files")) return;
      event.preventDefault();
      els.detail.classList.add("is-dragover");
    });
  });
  ["dragleave", "dragend"].forEach((type) => {
    els.detail.addEventListener(type, (event) => {
      if (event.target !== els.detail && els.detail.contains(event.relatedTarget)) return;
      els.detail.classList.remove("is-dragover");
    });
  });
  els.detail.addEventListener("drop", (event) => {
    els.detail.classList.remove("is-dragover");
    const trip = getSelectedTrip();
    if (!trip || !event.dataTransfer) return;
    event.preventDefault();
    handleMediaFiles(event.dataTransfer.files, trip.id);
  });

  els.scrim.addEventListener("click", closeDetail);

  // Theme
  els.themeToggle.addEventListener("click", toggleTheme);

  // Dialogs
  els.addTripBtn.addEventListener("click", () => openTripDialog());
  els.mobileAdd.addEventListener("click", () => openTripDialog());
  els.dataBtn.addEventListener("click", openDataDialog);
  els.dataBtnMobile.addEventListener("click", openDataDialog);
  els.tripForm.addEventListener("submit", handleTripSubmit);
  $$("[data-close-dialog]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (els.tripDialog.open) closeTripDialog();
      if (els.dataDialog.open) closeDataDialog();
    });
  });
  els.tripDialog.addEventListener("close", syncBodyLock);
  els.dataDialog.addEventListener("close", syncBodyLock);

  // Data actions
  els.exportBtn.addEventListener("click", exportData);
  els.importBtn.addEventListener("click", () => {
    els.importInput.value = "";
    els.importInput.click();
  });
  els.resetSeedBtn.addEventListener("click", resetSeed);
  els.clearAllBtn.addEventListener("click", clearAll);
  els.demoClear.addEventListener("click", clearDemoContent);

  els.photoInput.addEventListener("change", (event) => {
    const files = event.target.files;
    const tripId = state.pendingMediaTripId || state.selectedId;
    state.pendingMediaTripId = null;
    if (files && files.length && tripId) handleMediaFiles(files, tripId);
  });

  els.importInput.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (file) importData(file);
  });

  // Lightbox
  els.lightboxClose.addEventListener("click", closeLightbox);
  $$("[data-lightbox-close]").forEach((node) => node.addEventListener("click", closeLightbox));
  els.lightboxPrev.addEventListener("click", () => moveLightbox(-1));
  els.lightboxNext.addEventListener("click", () => moveLightbox(1));
  els.lightboxCaption.addEventListener("change", saveLightboxCaption);
  els.lightboxCaption.addEventListener("blur", saveLightboxCaption);
  els.lightboxDelete.addEventListener("click", deleteLightboxMedia);

  // Keyboard
  document.addEventListener("keydown", (event) => {
    if (!els.lightbox.hidden) {
      if (event.key === "Escape") closeLightbox();
      if (event.key === "ArrowLeft") moveLightbox(-1);
      if (event.key === "ArrowRight") moveLightbox(1);
      return;
    }
    if (event.key === "Escape") {
      if (els.tripDialog.open) return;
      if (els.dataDialog.open) return;
      if (els.detail.classList.contains("is-open")) closeDetail();
    }
  });

  window.addEventListener("resize", () => syncBodyLock());
  window.addEventListener("pagehide", flushSave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSave();
  });
}

/* ---------- Boot ---------- */

async function init() {
  let stored = null;
  try {
    stored = await readDB();
  } catch (err) {
    console.warn("[travel-diary] IndexedDB unavailable", err);
  }
  if (!stored) stored = readLocal();

  if (stored && Array.isArray(stored.trips) && stored.trips.length) {
    state.trips = normalizeTrips(stored.trips);
    state.demoIds = new Set(Array.isArray(stored.demoIds) ? stored.demoIds : []);
    state.selectedId = getTrip(stored.selectedId) ? stored.selectedId : null;
    state.theme = stored.theme === "night" ? "night" : "day";
    state.savedAt = stored.savedAt || null;
  } else {
    const { trips } = await loadSeed();
    state.trips = trips;
    state.demoIds = new Set(trips.map((t) => t.id));
  }

  applyTheme(state.theme);
  bindEvents();
  // 每次打开页面都从列表开始，不自动恢复上次选中的详情面板
  state.selectedId = null;
  renderAll({ animate: true });
  document.documentElement.classList.add("is-ready");
}

init().catch((err) => {
  console.error("[travel-diary] init failed", err);
  if (els.timeline) {
    els.timeline.innerHTML = `<div class="empty-state"><h3>旅行记录没有加载成功</h3><p>请刷新页面重试；如果一直失败，可能是浏览器禁用了本地存储。</p></div>`;
  }
});
