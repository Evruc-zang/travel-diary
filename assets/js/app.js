/* =========================================================
   Travel Diary
   Left: photos & videos (add, drag & drop, open in lightbox)
   Right: written notes (title, links, Image, body)
   Grouped by month; data stays in the browser (IndexedDB).
   ========================================================= */

const MONTHS_EN = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// A second copy of the site (e.g. /personal/) can set data-site on <html> so it
// keeps its own browser storage instead of sharing the main diary's.
const SITE_TAG = document.documentElement.getAttribute("data-site") || "";
const STORAGE_KEY = "travel-diary-state-v1" + (SITE_TAG ? `_${SITE_TAG}` : "");
const LEGACY_STORAGE_KEY = SITE_TAG ? "" : "travel-atlas-state-v1";
const DB_NAME = "travel-diary-db" + (SITE_TAG ? `_${SITE_TAG}` : "");
const DB_STORE = "journal";
const MAX_MEDIA = 30;
const MAX_IMAGE_EDGE = 1800;
const IMAGE_QUALITY = 0.82;
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
const SEED_URL = document.documentElement.getAttribute("data-seed") || "data/trips.json";
// ISO 3166-1 alpha-2 codes with a bundled flag in assets/flags/ (plus XK = Kosovo).
const REGION_CODES = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK".split(" ");

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

const GLOBE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><ellipse cx="12" cy="12" rx="4" ry="9"></ellipse></svg>';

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
  lightboxCover: $("#lightboxCover"),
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
  const dim = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : null);
  const media = {
    id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
    type,
    src,
    width: dim(raw.width),
    height: dim(raw.height),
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
  const cover = typeof raw.cover === "string" ? raw.cover : "";
  return {
    id,
    city,
    country: String(raw.country || "").trim().slice(0, 30),
    start,
    end,
    summary: String(raw.summary || "").trim().slice(0, 120),
    note: String(raw.note || "").slice(0, 2000),
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
      : [],
    media,
    cover: cover && media.some((m) => m.id === cover) ? cover : "",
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
    weekend: date.getUTCDay() === 0 || date.getUTCDay() === 6
  };
}

function daysBetween(start, end) {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

const shortMonth = (m) => MONTHS_EN[m - 1][0] + MONTHS_EN[m - 1].slice(1).toLowerCase();

function fullRange(trip) {
  const s = dateParts(trip.start);
  const e = dateParts(trip.end);
  if (trip.start === trip.end) return `${shortMonth(s.month)} ${s.day}, ${s.year}`;
  if (s.year === e.year && s.month === e.month) return `${shortMonth(s.month)} ${s.day} – ${e.day}, ${s.year}`;
  if (s.year === e.year) return `${shortMonth(s.month)} ${s.day} – ${shortMonth(e.month)} ${e.day}, ${s.year}`;
  return `${shortMonth(s.month)} ${s.day}, ${s.year} – ${shortMonth(e.month)} ${e.day}, ${e.year}`;
}

function sortTrips(list = state.trips) {
  return [...list].sort((a, b) => {
    if (a.start !== b.start) return a.start < b.start ? 1 : -1;
    return a.city.localeCompare(b.city);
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
    const haystack = [trip.city, trip.country, trip.summary, trip.note, trip.tags.join(" ")]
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
  return media.type === "video" ? "video" : "photo";
}

function countLabel(media) {
  const total = media.length;
  const videos = media.filter((m) => m.type === "video").length;
  if (!total) return "No media yet";
  if (!videos) return `${total} ${total === 1 ? "photo" : "photos"}`;
  if (videos === total) return `${total} ${total === 1 ? "video" : "videos"}`;
  return `${total} items · ${videos} video${videos === 1 ? "" : "s"}`;
}

// Clamp a media item's intrinsic aspect ratio into a readable range so a very
// tall portrait or a super-wide panorama doesn't wreck the layout.
function mediaRatio(media, min = 0.5, max = 3) {
  const w = Number(media && media.width);
  const h = Number(media && media.height);
  if (!(w > 0 && h > 0)) return null;
  return Math.min(max, Math.max(min, w / h));
}

function frameStyle(media, min, max) {
  const ratio = mediaRatio(media, min, max);
  return ratio ? ` style="aspect-ratio:${ratio.toFixed(4)}"` : "";
}

// The cover (首图) is an explicitly chosen media id, falling back to the first item.
function coverMedia(trip) {
  if (!trip || !trip.media.length) return null;
  if (trip.cover) {
    const found = trip.media.find((m) => m.id === trip.cover);
    if (found) return found;
  }
  return trip.media[0];
}

function coverIndex(trip) {
  const cover = coverMedia(trip);
  return cover ? trip.media.indexOf(cover) : 0;
}

/* ---------- Country flags ---------- */

let regionMapCache = null;

// Build name -> ISO code from the browser's own region names (English + Chinese),
// so we don't need a hand-written table for every country.
function regionNameMap() {
  if (regionMapCache) return regionMapCache;
  const map = new Map();
  const add = (name, code) => {
    const key = String(name || "").trim().toLowerCase();
    if (key && !map.has(key)) map.set(key, code);
  };
  for (const locale of ["en", "zh"]) {
    let dn = null;
    try {
      dn = new Intl.DisplayNames([locale], { type: "region" });
    } catch (err) {
      dn = null;
    }
    if (!dn) continue;
    for (const code of REGION_CODES) {
      try {
        const name = dn.of(code);
        if (name && name !== code) add(name, code);
      } catch (err) {
        /* unknown code for this locale */
      }
    }
  }
  const alias = {
    usa: "US", "united states of america": "US", america: "US", uk: "GB", england: "GB",
    britain: "GB", "great britain": "GB", holland: "NL", "south korea": "KR", korea: "KR",
    "north korea": "KP", russia: "RU", vietnam: "VN", "viet nam": "VN", laos: "LA",
    syria: "SY", bolivia: "BO", tanzania: "TZ", venezuela: "VE", moldova: "MD",
    macedonia: "MK", "czech republic": "CZ", czechia: "CZ", turkey: "TR", "türkiye": "TR",
    "ivory coast": "CI", "cote d'ivoire": "CI", "cape verde": "CV", swaziland: "SZ",
    burma: "MM", myanmar: "MM", uae: "AE", "united arab emirates": "AE",
    "u.s.": "US", "u.s.a.": "US", "hong kong": "HK", "hong kong sar china": "HK",
    "hong kong sar": "HK", macau: "MO", macao: "MO", "macao sar china": "MO",
    "中国香港": "HK", "中国澳门": "MO",
    japan: "JP", china: "CN", portugal: "PT", malaysia: "MY", singapore: "SG",
    thailand: "TH", indonesia: "ID", philippines: "PH", spain: "ES", france: "FR",
    germany: "DE", italy: "IT", canada: "CA", australia: "AU", "new zealand": "NZ",
    india: "IN", egypt: "EG", brazil: "BR", mexico: "MX", argentina: "AR",
    "south africa": "ZA", switzerland: "CH", netherlands: "NL", belgium: "BE",
    austria: "AT", greece: "GR", sweden: "SE", norway: "NO", denmark: "DK",
    finland: "FI", ireland: "IE", iceland: "IS", poland: "PL", hungary: "HU",
    croatia: "HR", morocco: "MA", kenya: "KE", peru: "PE", chile: "CL",
    colombia: "CO", cuba: "CU", maldives: "MV", nepal: "NP", "sri lanka": "LK",
    cambodia: "KH",
    "香港": "HK", "澳门": "MO", "台湾": "TW", "中国": "CN", "日本": "JP", "韩国": "KR",
    "朝鲜": "KP", "马来西亚": "MY", "新加坡": "SG", "泰国": "TH", "越南": "VN",
    "印度尼西亚": "ID", "印尼": "ID", "菲律宾": "PH", "葡萄牙": "PT", "西班牙": "ES",
    "法国": "FR", "德国": "DE", "意大利": "IT", "英国": "GB", "美国": "US", "加拿大": "CA",
    "澳大利亚": "AU", "新西兰": "NZ", "俄罗斯": "RU", "印度": "IN", "土耳其": "TR", "埃及": "EG"
  };
  Object.entries(alias).forEach(([name, code]) => add(name, code));
  regionMapCache = map;
  return map;
}

function countryISO(country) {
  const raw = String(country || "").trim();
  if (!raw) return "";
  const map = regionNameMap();
  const probes = raw.split(/[·,，/|()（）]+/).map((s) => s.trim()).filter(Boolean);
  probes.push(raw);
  for (const probe of probes) {
    const hit = map.get(probe.toLowerCase());
    if (hit) return hit.toLowerCase();
  }
  for (const probe of raw.split(/[-–—]/).map((s) => s.trim())) {
    const hit = map.get(probe.toLowerCase());
    if (hit) return hit.toLowerCase();
  }
  return "";
}

function flagImg(country, className) {
  const cc = countryISO(country);
  if (!cc) return "";
  const label = escapeHtml(country || cc.toUpperCase());
  return `<img class="${className}" src="assets/flags/${cc}.png" alt="Flag of ${label}" title="${label}" loading="lazy" decoding="async" onerror="this.remove()">`;
}

function formatClock(iso) {
  if (!iso) return "Not saved yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not saved yet";
  const pad = (n) => String(n).padStart(2, "0");
  return `${shortMonth(d.getMonth() + 1)} ${d.getDate()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
  const items = [{ key: "all", label: "All", count: state.trips.length }]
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
  els.mobileYear.innerHTML = [`<option value="all">All years</option>`]
    .concat(years.map((y) => `<option value="${y}">${y}</option>`))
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
    { value: cities, label: "cities" },
    { value: months, label: "months" },
    { value: media, label: "media" },
    { value: days, label: "days" }
  ]
    .map((s) => `<span class="stat"><span class="stat-value">${s.value}</span> ${s.label}</span>`)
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
  observeEntryVideos();
}

function monthBlock(key, list, index) {
  const [year, month] = key.split("-").map(Number);
  const mediaCount = list.reduce((sum, t) => sum + t.media.length, 0);
  return `
    <section class="month" id="month-${key}" style="--i:${index}">
      <header class="month-head">
        <span class="month-number">${String(month).padStart(2, "0")}<sup>${year}</sup></span>
        <span class="month-label"><strong>${MONTHS_LONG[month - 1]} ${year}</strong></span>
        <span class="month-count">${list.length} ${list.length === 1 ? "city" : "cities"} · ${mediaCount} media</span>
      </header>
      ${list.map((trip) => entryCard(trip)).join("")}
    </section>`;
}

function entryCard(trip) {
  const first = coverMedia(trip);
  const firstIndex = coverIndex(trip);
  const parts = dateParts(trip.start);
  const active = trip.id === state.selectedId;
  const detailUrl = makeTripLink(trip);
  const title = escapeHtml(trip.city);

  const mediaInner = first
    ? first.type === "video"
      ? videoThumb(first, trip.city)
      : `<img src="${escapeHtml(first.src)}" alt="${escapeHtml(first.alt || `${trip.city} travel photo`)}" loading="lazy" decoding="async">`
    : `<span class="media-empty" aria-hidden="true">${escapeHtml(trip.city.slice(0, 1))}</span>`;

  const badge = first
    ? `<span class="media-badge${first.type === "video" ? " is-video" : ""}">${first.type === "video" ? "VIDEO" : "PHOTO"}</span>`
    : "";
  const countBadge = trip.media.length > 1 ? `<span class="media-count">${trip.media.length}</span>` : "";

  const strip = trip.media.slice(0, 3).map((m, i) => {
    const thumb = m.type === "video"
      ? (m.poster ? `<img src="${escapeHtml(m.poster)}" alt="">` : `<span class="media-empty" aria-hidden="true">▶</span>`)
      : `<img src="${escapeHtml(m.src)}" alt="" loading="lazy">`;
    return `<button class="strip-item${i === firstIndex ? " is-current" : ""}" type="button" data-open-entry="${trip.id}" data-media-index="${i}" aria-label="Open media ${i + 1}">${thumb}</button>`;
  }).join("");
  const more = trip.media.length > 3 ? `<span class="strip-more">+${trip.media.length - 3}</span>` : "";

  const tags = trip.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");
  const links = [
    `<a href="${escapeHtml(detailUrl)}" data-open-entry="${trip.id}">media</a>`,
    `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${trip.city} ${trip.country}`)}" target="_blank" rel="noopener">map</a>`,
    trip.tags.length ? `<a href="#month-${trip.start.slice(0, 7)}" data-tag-link="${escapeHtml(trip.tags[0])}">${escapeHtml(trip.tags[0])}</a>` : ""
  ].filter(Boolean);

  return `
    <article class="entry${active ? " is-active" : ""}" data-trip-id="${trip.id}" aria-labelledby="title-${trip.id}">
      <div class="entry-media"${frameStyle(first, 0.7, 2.0)}>
        <button class="entry-media-btn" type="button" data-open-entry="${trip.id}" data-media-index="${firstIndex}" aria-label="Open ${title} media">
          ${mediaInner}
        </button>
        ${badge}
        ${countBadge}
        ${strip ? `<div class="media-strip">${strip}${more}</div>` : ""}
      </div>
      <div class="entry-body">
        <div class="entry-head">
          <h3 class="entry-title" id="title-${trip.id}">${highlight(trip.city, state.query)}</h3>
          ${flagImg(trip.country, "entry-flag")}
        </div>
        <p class="entry-venue">${escapeHtml(trip.country || "—")}</p>
        <p class="entry-sub">${fullRange(trip)} · ${daysBetween(trip.start, trip.end)} days</p>
        <p class="entry-links">${links.map((l, i) => (i ? `<span class="link-sep">·</span>${l}` : l)).join("")}</p>
        ${trip.summary ? `<p class="entry-tldr"><strong>Image:</strong> ${highlight(trip.summary, state.query)}</p>` : ""}
        ${trip.note ? `<p class="entry-note">${highlight(trip.note, state.query)}</p>` : ""}
        <div class="entry-foot">
          <div class="tags">${tags}</div>
          <button class="entry-open" type="button" data-open-entry="${trip.id}">${countLabel(trip.media)} →</button>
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

// Entry-card video thumbnail: a poster image + play badge, never a nested player
// (a <video controls> inside a <button> is invalid and hijacks the click).
function videoThumb(media, city) {
  const label = escapeHtml(media.alt || `${city} video`);
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Autoplay a muted looping preview inline; fall back to a still poster when
  // the visitor prefers reduced motion.
  if (reduce) {
    const inner = media.poster
      ? `<img src="${escapeHtml(media.poster)}" alt="${label}" loading="lazy" decoding="async">`
      : `<span class="media-empty" aria-hidden="true">▶</span>`;
    return `${inner}<span class="media-play" aria-hidden="true">▶</span>`;
  }
  const poster = media.poster ? ` poster="${escapeHtml(media.poster)}"` : "";
  return `<video class="entry-media-video" src="${escapeHtml(media.src)}"${poster} autoplay muted loop playsinline preload="metadata" aria-label="${label}"></video>`;
}

// Play entry previews only while they are on screen; pause the rest.
let entryVideoObserver = null;
function observeEntryVideos() {
  if (!("IntersectionObserver" in window)) return;
  if (!entryVideoObserver) {
    entryVideoObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const video = entry.target;
        if (entry.isIntersecting) {
          const played = video.play();
          if (played && played.catch) played.catch(() => {});
        } else {
          video.pause();
        }
      });
    }, { threshold: 0.25 });
  }
  $$(".entry video.entry-media-video").forEach((video) => {
    primeEntryVideo(video);
    entryVideoObserver.observe(video);
  });
}

// Make sure a preview starts once the media is ready (autoplay can be rejected
// before metadata loads), and retry on hover.
function primeEntryVideo(video) {
  if (video.dataset.primed === "1") return;
  video.dataset.primed = "1";
  video.muted = true;
  const tryPlay = () => {
    const played = video.play();
    if (played && played.catch) played.catch(() => {});
  };
  video.addEventListener("loadeddata", tryPlay);
  video.addEventListener("canplay", tryPlay);
  video.addEventListener("mouseenter", tryPlay);
}

function emptyState() {
  const searching = state.query.trim();
  return `
    <div class="empty-state">
      <span class="empty-glyph" aria-hidden="true">${searching ? "?" : GLOBE_ICON}</span>
      <h3>${searching ? `Nothing matches “${escapeHtml(searching)}”` : "No entries yet"}</h3>
      <p>${searching ? "Try another city, tag or keyword — or clear the search to see every entry." : "Add your first trip: photos and videos on the left, notes on the right. It lands in the right month automatically."}</p>
      <button class="btn btn-primary" type="button" data-action="${searching ? "clear-search" : "add-trip"}">${searching ? "Clear search" : "+ Add first trip"}</button>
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
  if (els.dataCount) els.dataCount.textContent = `${state.trips.length} ${state.trips.length === 1 ? "entry" : "entries"}`;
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
        <p>Photos and videos on the left, notes on the right.<br>Open an entry to see all its media and edit the text.</p>
        <button class="btn btn-primary" type="button" data-action="add-trip">+ Add a trip</button>
      </div>`;
    return;
  }

  const index = Math.min(state.lightbox.index, Math.max(0, trip.media.length - 1));
  const current = trip.media[index] || null;

  const stage = current
    ? current.type === "video"
      ? videoMarkup(current, "detail-video", { preload: "metadata", poster: true })
      : `<img src="${escapeHtml(current.src)}" alt="${escapeHtml(current.alt || `${trip.city} photo`)}" decoding="async">`
    : `<span class="media-empty" aria-hidden="true">${escapeHtml(trip.city.slice(0, 1))}</span>`;

  const list = trip.media.map((m, i) => {
    const inner = m.type === "video"
      ? `${m.poster ? `<img src="${escapeHtml(m.poster)}" alt="" loading="lazy">` : `<span class="media-empty" aria-hidden="true">▶</span>`}<span class="play-dot" aria-hidden="true">▶</span>`
      : `<img src="${escapeHtml(m.src)}" alt="" loading="lazy">`;
    const isCover = trip.cover ? m.id === trip.cover : i === 0;
    return `<div class="media-cell">
      <button class="media-item${i === index ? " is-current" : ""}" type="button" data-pick-media="${i}" aria-label="Media ${i + 1}: ${mediaKindLabel(m)}">${inner}</button>
      <button class="media-cover${isCover ? " is-cover" : ""}" type="button" data-set-cover="${i}" aria-pressed="${isCover}" title="${isCover ? "Current cover" : "Set as cover"}" aria-label="${isCover ? "Current cover image" : "Set as cover image"}">★</button>
    </div>`;
  }).join("");

  const tags = trip.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");

  els.detailBody.innerHTML = `
    <div class="detail-intro">
      <h3 class="detail-city">${escapeHtml(trip.city)}</h3>
      <p class="detail-meta">
        <span class="detail-country">${flagImg(trip.country, "detail-flag")}${escapeHtml(trip.country || "—")}</span>
        <span>${fullRange(trip)}</span>
        <span>${daysBetween(trip.start, trip.end)} days</span>
        <span>${countLabel(trip.media)}</span>
      </p>
    </div>
    <div class="detail-stage"${frameStyle(current, 0.56, 2.4)}>
      ${stage}
      ${current && current.caption ? `<span class="stage-caption">${escapeHtml(current.caption)}</span>` : ""}
    </div>
    <div class="media-list">${list}</div>
    <div class="add-media">
      <button class="add-media-btn" type="button" data-add-media="${trip.id}"><span aria-hidden="true">+</span><span>Add photos / videos</span></button>
      ${current ? `<button class="add-media-btn" type="button" data-open-lightbox="${index}" aria-label="View larger"><span aria-hidden="true">⤢</span></button>` : ""}
    </div>
    ${trip.summary ? `<p class="entry-tldr" style="margin-top:16px"><strong>Image:</strong> ${escapeHtml(trip.summary)}</p>` : ""}
    ${trip.note ? `<div class="detail-note"><p>${escapeHtml(trip.note)}</p></div>` : ""}
    ${tags ? `<div class="tags" style="margin-top:14px">${tags}</div>` : ""}
    <div class="detail-actions">
      <button class="text-btn" type="button" data-edit="${trip.id}">Edit note</button>
      <button class="text-btn danger" type="button" data-delete="${trip.id}">Delete entry</button>
    </div>
    <p class="drop-hint">Tip: drop photos or videos here to add them. Tap ★ on a thumbnail to set the cover image.</p>`;
}

function setTripCover(index) {
  const trip = getSelectedTrip();
  if (!trip) return;
  const media = trip.media[Number(index)];
  if (!media) return;
  if (trip.cover === media.id) return;
  trip.cover = media.id;
  trip.updatedAt = new Date().toISOString();
  state.savedAt = new Date().toISOString();
  renderAll();
  if (!els.lightbox.hidden) renderLightbox();
  persist();
  showToast("Cover image updated");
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
  pauseVideos(els.detailBody);
  els.detail.classList.remove("is-open");
  els.detail.setAttribute("aria-hidden", "true");
  syncBodyLock();
}

function pauseVideos(scope) {
  if (!scope) return;
  $$("video", scope).forEach((video) => {
    try {
      video.pause();
    } catch (err) {
      /* ignore */
    }
  });
}

/* ---------- Date fields (English-only picker) ---------- */
// The native <input type="date"> renders its calendar/popup in the OS language
// (e.g. "2026年12月"), which can't be changed from HTML. These fields replace it
// with a small English calendar so no Chinese text appears.

const WEEKDAYS_SHORT = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const dateFieldList = [];

const pad2 = (n) => String(n).padStart(2, "0");

function initDateFields() {
  $$("[data-date-field]").forEach((root) => {
    if (root.dataset.bound === "1") return;
    const field = {
      root,
      input: $("[data-date-input]", root),
      trigger: $("[data-date-trigger]", root),
      valueEl: $("[data-date-value]", root),
      pop: $("[data-date-pop]", root),
      clearable: root.dataset.clearable === "true",
      open: false,
      view: null
    };
    if (!field.input || !field.trigger || !field.pop) return;
    root.dataset.bound = "1";
    dateFieldList.push(field);
    field.trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleDatePop(field);
    });
    field.pop.addEventListener("click", (event) => handleDatePopClick(field, event));
    syncDateField(field);
  });
  document.addEventListener("click", (event) => {
    dateFieldList.forEach((field) => {
      if (field.open && !field.root.contains(event.target)) closeDatePop(field);
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") dateFieldList.forEach((field) => field.open && closeDatePop(field));
  });
}

function syncDateField(field) {
  const value = field.input.value;
  if (isDate(value)) {
    const [y, m, d] = value.split("-").map(Number);
    field.valueEl.textContent = `${shortMonth(m)} ${d}, ${y}`;
    field.valueEl.classList.remove("is-placeholder");
  } else {
    field.valueEl.textContent = "Select date";
    field.valueEl.classList.add("is-placeholder");
  }
}

function refreshDateFields() {
  dateFieldList.forEach(syncDateField);
}

function focusDateField(name) {
  const input = els.tripForm ? els.tripForm.elements[name] : null;
  const field = dateFieldList.find((f) => f.input === input);
  if (field) field.trigger.focus();
  else if (input) input.focus();
}

function dateViewFor(field) {
  const value = field.input.value;
  if (isDate(value)) {
    const [y, m] = value.split("-").map(Number);
    return { y, m };
  }
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1 };
}

function toggleDatePop(field) {
  if (field.open) {
    closeDatePop(field);
    return;
  }
  dateFieldList.forEach((other) => other !== field && closeDatePop(other));
  field.view = dateViewFor(field);
  renderDatePop(field);
  field.pop.hidden = false;
  field.open = true;
  field.trigger.setAttribute("aria-expanded", "true");
}

function closeDatePop(field) {
  if (!field.open) return;
  field.open = false;
  field.pop.hidden = true;
  field.trigger.setAttribute("aria-expanded", "false");
}

function renderDatePop(field) {
  const { y, m } = field.view;
  const selected = field.input.value;
  const today = todayISO();
  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const total = new Date(y, m, 0).getDate();
  let cells = "";
  for (let i = 0; i < firstDow; i++) cells += '<span class="cal-empty"></span>';
  for (let d = 1; d <= total; d++) {
    const iso = `${y}-${pad2(m)}-${pad2(d)}`;
    const cls = ["cal-day"];
    if (iso === selected) cls.push("is-selected");
    if (iso === today) cls.push("is-today");
    cells += `<button type="button" class="${cls.join(" ")}" data-cal-day="${iso}">${d}</button>`;
  }
  field.pop.innerHTML = `
    <div class="cal-head">
      <button type="button" class="cal-nav" data-cal-prev aria-label="Previous month">‹</button>
      <span class="cal-title">${MONTHS_LONG[m - 1]} ${y}</span>
      <button type="button" class="cal-nav" data-cal-next aria-label="Next month">›</button>
    </div>
    <div class="cal-grid cal-week">${WEEKDAYS_SHORT.map((w) => `<span>${w}</span>`).join("")}</div>
    <div class="cal-grid cal-days">${cells}</div>
    <div class="cal-foot">
      <button type="button" class="cal-link" data-cal-today>Today</button>
      ${field.clearable ? '<button type="button" class="cal-link cal-clear" data-cal-clear>Clear</button>' : ""}
    </div>`;
}

function handleDatePopClick(field, event) {
  const target = event.target;
  const prev = target.closest("[data-cal-prev]");
  const next = target.closest("[data-cal-next]");
  if (prev || next) {
    const { y, m } = field.view;
    const moved = new Date(y, m - 1 + (prev ? -1 : 1), 1);
    field.view = { y: moved.getFullYear(), m: moved.getMonth() + 1 };
    renderDatePop(field);
    return;
  }
  const today = target.closest("[data-cal-today]");
  if (today) {
    setDateFieldValue(field, todayISO());
    closeDatePop(field);
    return;
  }
  const clear = target.closest("[data-cal-clear]");
  if (clear) {
    setDateFieldValue(field, "");
    closeDatePop(field);
    return;
  }
  const day = target.closest("[data-cal-day]");
  if (day) {
    setDateFieldValue(field, day.dataset.calDay);
    closeDatePop(field);
  }
}

function setDateFieldValue(field, iso) {
  field.input.value = iso;
  syncDateField(field);
  field.input.dispatchEvent(new Event("input", { bubbles: true }));
  field.input.dispatchEvent(new Event("change", { bubbles: true }));
}

/* ---------- Theme ---------- */

function applyTheme(theme) {
  state.theme = theme === "night" ? "night" : "day";
  document.documentElement.setAttribute("data-theme", state.theme);
  if (els.themeLabel) els.themeLabel.textContent = state.theme === "night" ? "Day" : "Night";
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
    els.tripDialogTitle.textContent = `Edit ${trip.city}`;
    form.elements.city.value = trip.city;
    form.elements.country.value = trip.country;
    form.elements.start.value = trip.start;
    form.elements.end.value = trip.end;
    form.elements.summary.value = trip.summary;
    form.elements.note.value = trip.note;
    form.elements.tags.value = trip.tags.join(", ");
  } else {
    els.tripDialogKicker.textContent = "NEW ENTRY";
    els.tripDialogTitle.textContent = "Add a trip";
    form.elements.start.value = todayISO();
    form.elements.end.value = todayISO();
  }
  refreshDateFields();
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
    showFormError("Please enter a city name.");
    form.elements.city.focus();
    return;
  }
  if (!start || !isDate(start)) {
    showFormError("Please pick a start date.");
    focusDateField("start");
    return;
  }
  if (endRaw && end < start) {
    showFormError("The end date cannot be earlier than the start date.");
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
      showToast(`Updated ${trip.city}`);
    }
  } else {
    const trip = normalizeTrip({ ...payload, id: uid(), media: [] });
    state.trips.push(trip);
    state.year = "all";
    state.selectedId = trip.id;
    showToast(`Added ${trip.city} — now add photos or videos`);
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

// Scroll the entry flush to the top, clear of the sticky bar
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
  const ok = window.confirm(`Delete the ${trip.city} entry? Its photos and videos will be removed too.`);
  if (!ok) return;
  state.trips = state.trips.filter((t) => t.id !== id);
  state.demoIds.delete(id);
  if (state.selectedId === id) state.selectedId = null;
  state.savedAt = new Date().toISOString();
  renderAll();
  if (!getSelectedTrip()) closeDetail();
  persist();
  showToast(`Deleted ${trip.city}`);
}

/* ---------- Media handling ---------- */

async function handleMediaFiles(list, tripId) {
  const trip = getTrip(tripId);
  if (!trip) return;
  const files = Array.from(list || []);
  if (!files.length) return;
  const room = MAX_MEDIA - trip.media.length;
  if (room <= 0) {
    showToast(`Up to ${MAX_MEDIA} media per trip — remove a few first`);
    return;
  }
  const accepted = files.slice(0, room);
  const skipped = files.length - accepted.length;
  let added = 0;
  let failed = 0;

  for (const file of accepted) {
    try {
      if (file.type.startsWith("image/")) {
        const { src, width, height } = await compressImage(file);
        trip.media.push({ id: uid(), type: "image", src, width, height, caption: "", alt: file.name.replace(/\.[^.]+$/, "") });
        added += 1;
      } else if (file.type.startsWith("video/")) {
        if (file.size > MAX_VIDEO_BYTES) {
          failed += 1;
          continue;
        }
        const src = await readAsDataURL(file);
        const poster = await grabVideoPoster(file).catch(() => "");
        const probe = await probeVideo(file).catch(() => ({ duration: null, width: null, height: null }));
        trip.media.push({ id: uid(), type: "video", src, poster, caption: "", alt: file.name.replace(/\.[^.]+$/, ""), ...probe });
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
    showToast(`Added ${added} media${skipped ? `, ${skipped} skipped (limit)` : ""}${failed ? `, ${failed} could not be read` : ""}`);
  } else {
    showToast("No photos or videos to add");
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
  if (!width || !height) return { src: await readAsDataURL(file), width: null, height: null };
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
  // Keep the source width/height so the diary can render any aspect ratio.
  return dataUrl.length > 40
    ? { src: dataUrl, width: canvas.width, height: canvas.height }
    : { src: await readAsDataURL(file), width, height };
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

// Read duration + intrinsic size so videos render at their true ratio too.
function probeVideo(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const finish = (value) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    video.onloadedmetadata = () => {
      const d = Number(video.duration);
      finish({
        duration: Number.isFinite(d) ? d : null,
        width: video.videoWidth || null,
        height: video.videoHeight || null
      });
    };
    video.onerror = () => finish({ duration: null, width: null, height: null });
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
    ? videoMarkup(media, "lightbox-video", { preload: "metadata", poster: true })
    : `<img src="${escapeHtml(media.src)}" alt="${escapeHtml(media.alt || `${trip.city} photo`)}">`;
  els.lightboxCaption.value = media.caption || "";
  els.lightboxCounter.textContent = `${state.lightbox.index + 1} / ${trip.media.length} · ${mediaKindLabel(media)}`;
  els.lightboxDelete.textContent = media.type === "video" ? "Delete this video" : "Delete this photo";
  if (els.lightboxCover) {
    const isCover = trip.cover ? media.id === trip.cover : state.lightbox.index === 0;
    els.lightboxCover.textContent = isCover ? "★ Current cover" : "Set as cover";
    els.lightboxCover.classList.toggle("is-cover", isCover);
    els.lightboxCover.disabled = isCover;
  }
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
  pauseVideos(els.lightboxFigure);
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
  const ok = window.confirm(`Delete this ${mediaKindLabel(media)}?`);
  if (!ok) return;
  trip.media.splice(state.lightbox.index, 1);
  if (trip.cover && !trip.media.some((m) => m.id === trip.cover)) trip.cover = "";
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
  showToast(`Deleted one ${mediaKindLabel(media)}`);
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
  showToast("Exported JSON backup");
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
    showToast(`Imported ${trips.length} ${trips.length === 1 ? "entry" : "entries"}`);
  } catch (err) {
    showToast("Import failed: this is not a valid Travel Diary backup");
  }
}

function resetSeed() {
  loadSeed().then(({ trips }) => {
    if (!trips.length) {
      showToast("The sample data could not be loaded");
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
    showToast("Sample entries restored");
  });
}

function clearAll() {
  if (!window.confirm("Clear every entry stored in this browser? This cannot be undone (files in the repo are untouched).")) return;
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
  showToast("Local entries cleared");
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
  showToast("Sample entries removed — your diary starts here");
}

/* ---------- Search ---------- */

function setQuery(value) {
  state.query = value;
  const q = value.trim().toLowerCase();
  if (q) {
    const anywhere = sortTrips(state.trips).some((trip) =>
      [trip.city, trip.country, trip.summary, trip.note, trip.tags.join(" ")]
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
  initDateFields();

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
    const cover = event.target.closest("[data-set-cover]");
    if (cover) {
      setTripCover(Number(cover.dataset.setCover));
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
  if (els.lightboxCover) {
    els.lightboxCover.addEventListener("click", () => setTripCover(state.lightbox.index));
  }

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
    // A browser that only holds the built-in sample should pick up the published
    // (real) entries instead of being stuck on the old demo forever.
    const onlySample = state.trips.length > 0 && state.trips.every((t) => state.demoIds.has(t.id));
    if (onlySample) {
      const { trips, meta } = await loadSeed();
      if (trips.length && !(meta && meta.demo)) {
        state.trips = trips;
        state.demoIds = new Set();
      }
    }
    state.selectedId = getTrip(stored.selectedId) ? stored.selectedId : null;
    state.theme = stored.theme === "night" ? "night" : "day";
    state.savedAt = stored.savedAt || null;
  } else {
    const { trips, meta } = await loadSeed();
    state.trips = trips;
    // Only treat the built-in data as a demo when meta.demo isn't explicitly false.
    state.demoIds = new Set(meta && meta.demo === false ? [] : trips.map((t) => t.id));
  }

  applyTheme(state.theme);
  bindEvents();
  // Always start on the list; do not reopen the last detail panel on load
  state.selectedId = null;
  renderAll({ animate: true });
  document.documentElement.classList.add("is-ready");
}

init().catch((err) => {
  console.error("[travel-diary] init failed", err);
  if (els.timeline) {
    els.timeline.innerHTML = `<div class="empty-state"><h3>The diary could not load</h3><p>Refresh the page to try again. If it keeps failing, the browser may have blocked local storage.</p></div>`;
  }
});
