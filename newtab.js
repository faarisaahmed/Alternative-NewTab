"use strict";

// ---------- Config ----------

const GRID = 80; // size of one grid cell in px
const GAP = 10; // space between widgets in px

const STORAGE = {
  layout: "tabLayout",
  theme: "theme",
  font: "font",
  legacyWallpaper: "wallpaperImage", // wallpapers used to live in localStorage
};

const DEFAULT_THEME = { accent: [144, 238, 144], tone: "dark" };

const DEFAULT_LAYOUT = [
  { type: "clock", x: 0, y: 0 },
  { type: "search-bar", x: 2, y: 0 },
];

const WIDGET_TYPES = {
  "link-small": { label: "Shortcut", w: 1, h: 1, render: renderLink },
  "link-large": { label: "Link", w: 2, h: 1, render: renderLink },
  "search-bar": { label: "Search bar", w: 4, h: 1, render: renderSearch },
  clock: { label: "Clock", w: 2, h: 2, render: renderClock },
  greeting: { label: "Greeting", w: 4, h: 1, render: renderGreeting },
  notes: { label: "Notes", w: 2, h: 2, render: renderNotes },
};

// Fonts for the clock, greeting, search bar and links. The first one is the default.
const FONTS = [
  { id: "playfair", label: "Playfair Display", family: '"Playfair Display", Georgia, serif', google: "Playfair+Display:wght@400;600" },
  { id: "inter", label: "Inter", family: '"Inter", system-ui, sans-serif', google: "Inter:wght@400;600" },
  { id: "poppins", label: "Poppins", family: '"Poppins", system-ui, sans-serif', google: "Poppins:wght@400;600" },
  { id: "lora", label: "Lora", family: '"Lora", Georgia, serif', google: "Lora:wght@400;600" },
  { id: "space-grotesk", label: "Space Grotesk", family: '"Space Grotesk", system-ui, sans-serif', google: "Space+Grotesk:wght@400;600" },
  { id: "caveat", label: "Caveat", family: '"Caveat", cursive', google: "Caveat:wght@400;600" },
  { id: "jetbrains-mono", label: "JetBrains Mono", family: '"JetBrains Mono", ui-monospace, monospace', google: "JetBrains+Mono:wght@400;600" },
  { id: "system", label: "System", family: "var(--font-ui)" },
];

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
};

// ---------- State & elements ----------

let widgets = []; // { type, x, y, name?, url?, text?, el }
let editMode = false;

const $ = (selector) => document.querySelector(selector);
const widgetArea = $("#widgetArea");
const wallpaperEl = $("#wallpaper");
const menu = $("#menu");
const menuButton = $("#menuButton");
const editButton = $("#editButton");
const wallpaperInput = $("#wallpaperInput");
const removeWallpaperItem = $("#removeWallpaperItem");
const toastEl = $("#toast");
const linkDialog = $("#linkDialog");
const linkForm = $("#linkForm");
const linkUrl = $("#linkUrl");
const linkName = $("#linkName");
const linkError = $("#linkError");
const linkIcon = $("#linkIcon");
const linkPreviewIcon = $("#linkPreviewIcon");
const linkPreviewName = $("#linkPreviewName");
const linkPreviewHost = $("#linkPreviewHost");
const dropGhost = h("div", { class: "drop-ghost", hidden: "" });

// ---------- Helpers ----------

/** Creates an element. String children become text nodes, so they are never parsed as HTML. */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") el.className = value;
    else if (value != null) el.setAttribute(key, value);
  }
  el.append(...children.filter((child) => child != null));
  return el;
}

function icon(name) {
  const template = document.createElement("template");
  template.innerHTML =
    `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return template.content.firstChild;
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

const isLinkType = (type) => type === "link-small" || type === "link-large";
const isTyping = (el) => el instanceof Element && el.closest("input, textarea, [contenteditable]");

/** Turns user input like "github.com" into a full URL, or returns null if it isn't one. */
function normalizeUrl(raw) {
  let value = String(raw ?? "").trim();
  if (!value || /\s/.test(value)) return null;
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(value)) value = "https://" + value;

  try {
    const url = new URL(value);
    const isWeb = url.protocol === "http:" || url.protocol === "https:";
    if (isWeb && !url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.href;
  } catch {
    return null;
  }
}

/** "https://www.github.com/foo" → "Github", "news.bbc.co.uk" → "Bbc" */
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// docs.google.com hosts several apps, told apart by the first path segment
const GOOGLE_DOCS_APPS = { document: "Docs", spreadsheets: "Sheets", presentation: "Slides", forms: "Forms", drawings: "Drawings" };

/** "https://www.github.com/foo" → "Github", "news.bbc.co.uk" → "Bbc", "mail.google.com" → "Gmail" */
function nameFromUrl(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const firstSegment = parsed.pathname.split("/")[1] ?? "";

    // Google apps: name them after the app, not "Google"
    const googleApp = host.match(/^([a-z0-9-]+)\.google\.com$/)?.[1];
    if (googleApp === "docs") return GOOGLE_DOCS_APPS[firstSegment] ?? "Docs";
    if (googleApp === "mail") return "Gmail";
    if (googleApp) return capitalize(googleApp);
    if (/^google\.[a-z.]+$/.test(host) && firstSegment === "maps") return "Maps";

    const parts = host.split(".");
    let name = parts.length > 1 ? parts[parts.length - 2] : parts[0];
    const looksLikeCountryDomain = parts.length > 2 && name.length <= 3 && parts.at(-1).length === 2;
    if (looksLikeCountryDomain) name = parts[parts.length - 3];
    return capitalize(name);
  } catch {
    return "";
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

const googleProductIcon = (name) => `https://ssl.gstatic.com/images/branding/product/2x/${name}_2020q4_48dp.png`;

// Google products the favicon service gets wrong (it shows the plain "G"), mostly
// because they share a host with other products.
const ICON_OVERRIDES = [
  { test: (u) => u.hostname === "docs.google.com" && u.pathname.startsWith("/forms"), icon: googleProductIcon("forms") },
  { test: (u) => u.hostname === "forms.gle", icon: googleProductIcon("forms") },
  { test: (u) => u.hostname === "classroom.google.com", icon: "https://ssl.gstatic.com/classroom/ic_product_classroom_144.png" },
  { test: (u) => /^(www\.)?google\.[a-z.]+$/.test(u.hostname) && u.pathname.startsWith("/maps"), lookup: "https://maps.google.com/" },
];

/**
 * Icon for a link. Google's faviconV2 service looks at the path as well as the host, so
 * docs.google.com/document, /spreadsheets and /presentation get the Docs, Sheets and Slides
 * icons instead of the generic Google logo. Only the first path segment is sent, never
 * document IDs or query strings.
 */
function faviconUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return "";
  }

  const override = ICON_OVERRIDES.find((o) => o.test(parsed));
  if (override?.icon) return override.icon;

  // The trailing slash matters: ".../document/" gets the Docs icon, ".../document" doesn't
  const firstSegment = parsed.pathname.split("/")[1] ?? "";
  const target = override?.lookup ?? `${parsed.origin}/${firstSegment ? firstSegment + "/" : ""}`;
  return (
    "https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL" +
    `&size=64&url=${encodeURIComponent(target)}`
  );
}

// ---------- Theme (accent color & glass tone from the wallpaper) ----------

function applyTheme(theme) {
  document.documentElement.style.setProperty("--accent", theme.accent.join(" "));
  document.body.dataset.tone = theme.tone;
}

function saveTheme(theme) {
  applyTheme(theme);
  localStorage.setItem(STORAGE.theme, JSON.stringify(theme));
}

function loadCachedTheme() {
  try {
    const theme = JSON.parse(localStorage.getItem(STORAGE.theme));
    if (Array.isArray(theme?.accent) && theme.accent.length === 3) return theme;
  } catch {}
  return DEFAULT_THEME;
}

async function themeFromImage(blob) {
  const size = 48;
  const bitmap = await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size });
  const canvas = h("canvas", { width: size, height: size });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return extractTheme(ctx.getImageData(0, 0, size, size).data);
}

/**
 * Finds the wallpaper's most prominent vivid color (for the accent / edit glow)
 * and whether the image is mostly light or dark (for glass contrast).
 */
function extractTheme(pixels) {
  const BINS = 24;
  const bins = Array.from({ length: BINS }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  let luminance = 0;
  let count = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    luminance += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    count++;

    const [hue, sat, light] = rgbToHsl(r, g, b);
    if (sat < 0.2 || light < 0.1 || light > 0.9) continue; // skip greys, near-black, near-white

    const weight = sat * (1 - Math.abs(light - 0.5) * 1.4);
    const bin = bins[Math.floor(hue * BINS) % BINS];
    bin.weight += weight;
    bin.r += r * weight;
    bin.g += g * weight;
    bin.b += b * weight;
  }

  const tone = luminance / count > 0.55 ? "light" : "dark";
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a));

  // Mostly black-and-white image: use a soft neutral glow
  if (best.weight < count * 0.01) return { accent: [215, 222, 235], tone };

  const [hue, sat] = rgbToHsl(best.r / best.weight, best.g / best.weight, best.b / best.weight);
  const accent = hslToRgb(hue, clamp(sat, 0.5, 0.9), 0.64).map(Math.round);
  return { accent, tone };
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  if (max === min) return [0, 0, light];

  const d = max - min;
  const sat = light > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hue;
  if (max === r) hue = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  return [hue / 6, sat, light];
}

function hslToRgb(hue, sat, light) {
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const channel = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(hue + 1 / 3), channel(hue), channel(hue - 1 / 3)].map((v) => v * 255);
}

// ---------- Wallpaper (stored in IndexedDB, which has room for large images) ----------

const store = (() => {
  let dbPromise;
  const open = () =>
    (dbPromise ??= new Promise((resolve, reject) => {
      const request = indexedDB.open("alternative-newtab", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("kv");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }));

  const run = async (mode, action) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("kv", mode);
      const request = action(tx.objectStore("kv"));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
    });
  };

  return {
    get: (key) => run("readonly", (s) => s.get(key)),
    set: (key, value) => run("readwrite", (s) => s.put(value, key)),
    delete: (key) => run("readwrite", (s) => s.delete(key)),
  };
})();

let wallpaperUrl = null;
let glassUrl = null;
let wallpaperVersion = 0; // bumps on every change so a slow load can't overwrite a newer pick

// How glass surfaces treat the wallpaper behind them, per wallpaper tone
const GLASS_LOOK = {
  dark: { blur: 24, filter: "saturate(1.6) brightness(0.9)" },
  light: { blur: 24, filter: "saturate(1.4) brightness(0.62)" },
};

/**
 * Makes a small blurred copy of the wallpaper for glass surfaces to display.
 * This replaces CSS backdrop-filter, which left hard seams across tiles in Chrome.
 */
async function makeGlassImage(blob, tone) {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  // Screen px per canvas px once the image is stretched to cover the viewport
  const coverScale = Math.max(window.innerWidth / width, window.innerHeight / height);
  const { blur, filter } = GLASS_LOOK[tone] ?? GLASS_LOOK.dark;

  const canvas = h("canvas", { width, height });
  const ctx = canvas.getContext("2d");
  ctx.filter = filter; // unblurred base layer, so edges don't fade out where the blur runs off the image
  ctx.drawImage(bitmap, 0, 0, width, height);
  ctx.filter = `blur(${Math.max(1, blur / coverScale)}px) ${filter}`;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const out = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return out ? URL.createObjectURL(out) : null;
}

async function showWallpaper(blob, tone = document.body.dataset.tone) {
  const version = ++wallpaperVersion;
  let url = null;
  let glass = null;

  if (blob) {
    url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
    } catch {
      URL.revokeObjectURL(url);
      showToast("That image couldn't be loaded.");
      return false;
    }
    glass = await makeGlassImage(blob, tone).catch(() => null);
    if (version !== wallpaperVersion) {
      URL.revokeObjectURL(url);
      if (glass) URL.revokeObjectURL(glass);
      return false;
    }
  }

  wallpaperEl.style.backgroundImage = url ? `url("${url}")` : "";
  const rootStyle = document.documentElement.style;
  if (url) rootStyle.setProperty("--glass-image", `url("${glass ?? url}")`);
  else rootStyle.removeProperty("--glass-image");

  if (wallpaperUrl) URL.revokeObjectURL(wallpaperUrl);
  if (glassUrl) URL.revokeObjectURL(glassUrl);
  wallpaperUrl = url;
  glassUrl = glass;

  removeWallpaperItem.hidden = !blob;
  wallpaperEl.classList.add("is-loaded");
  document.body.classList.add("is-ready");
  return true;
}

async function setWallpaper(blob) {
  if (!blob?.type?.startsWith("image/")) {
    showToast("Please choose an image file.");
    return;
  }

  const theme = await themeFromImage(blob).catch(() => DEFAULT_THEME);
  if (!(await showWallpaper(blob, theme.tone))) return;
  saveTheme(theme);

  try {
    await store.set("wallpaper", blob);
  } catch {
    showToast("Couldn't save this wallpaper. It will show until you close the tab.");
  }
}

async function removeWallpaper() {
  const previous = await store.get("wallpaper").catch(() => null);
  await store.delete("wallpaper").catch(() => {});
  saveTheme(DEFAULT_THEME);
  await showWallpaper(null);
  if (previous) showToast("Wallpaper removed", { label: "Undo", run: () => setWallpaper(previous) });
}

async function loadWallpaper() {
  try {
    const legacy = localStorage.getItem(STORAGE.legacyWallpaper);
    if (legacy) {
      const blob = await (await fetch(legacy)).blob();
      await setWallpaper(blob);
      localStorage.removeItem(STORAGE.legacyWallpaper);
      return;
    }
    const version = wallpaperVersion;
    const saved = (await store.get("wallpaper")) ?? null;
    if (version === wallpaperVersion) await showWallpaper(saved);
  } catch (err) {
    console.warn("Couldn't load wallpaper:", err);
  } finally {
    wallpaperEl.classList.add("is-loaded");
    document.body.classList.add("is-ready");
  }
}

wallpaperInput.addEventListener("change", () => {
  const file = wallpaperInput.files[0];
  wallpaperInput.value = ""; // allow picking the same file again later
  if (file) setWallpaper(file);
});

// ---------- Grid ----------

function sizeOf(widget) {
  const { w, h } = WIDGET_TYPES[widget.type];
  return { w, h };
}

/** How many grid cells fit on screen (leaving room for the dock). */
function gridBounds() {
  const rect = widgetArea.getBoundingClientRect();
  return {
    cols: Math.max(1, Math.floor((window.innerWidth - rect.left - 20) / GRID)),
    rows: Math.max(1, Math.floor((window.innerHeight - rect.top - 70) / GRID)),
  };
}

function isFree(x, y, w, h, ignore = null) {
  if (x < 0 || y < 0) return false;
  return widgets.every((other) => {
    if (other === ignore) return true;
    const o = sizeOf(other);
    return x >= other.x + o.w || other.x >= x + w || y >= other.y + o.h || other.y >= y + h;
  });
}

/** Nearest free on-screen spot to (tx, ty), or null if the screen is full. */
function findSpot(tx, ty, w, h, ignore = null) {
  const { cols, rows } = gridBounds();
  tx = clamp(tx, 0, Math.max(0, cols - w));
  ty = clamp(ty, 0, Math.max(0, rows - h));

  for (let ring = 0; ring <= Math.max(cols, rows); ring++) {
    let best = null;
    let bestDistance = Infinity;
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const x = tx + dx;
        const y = ty + dy;
        const onScreen = x + w <= cols && y + h <= rows;
        const distance = dx * dx + dy * dy;
        if (onScreen && distance < bestDistance && isFree(x, y, w, h, ignore)) {
          best = { x, y };
          bestDistance = distance;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** First free spot reading left-to-right, top-to-bottom. */
function firstFreeSpot(w, h) {
  const maxX = Math.max(0, gridBounds().cols - w);
  for (let y = 0; y < 500; y++) {
    for (let x = 0; x <= maxX; x++) if (isFree(x, y, w, h)) return { x, y };
  }
  return { x: 0, y: 0 };
}

function placeBox(el, x, y, w, h) {
  el.style.left = x * GRID + "px";
  el.style.top = y * GRID + "px";
  el.style.width = w * GRID - GAP + "px";
  el.style.height = h * GRID - GAP + "px";
}

function positionWidget(widget) {
  const { w, h } = sizeOf(widget);
  placeBox(widget.el, widget.x, widget.y, w, h);
}

// ---------- Widgets ----------

/**
 * Adds a widget. `place` decides where it goes:
 *   "exact" – at data.x/y if free (used when loading a saved layout)
 *   "near"  – nearest free spot to data.x/y
 *   "auto"  – first free spot
 */
function addWidget(data, { place = "auto", animate = true } = {}) {
  const def = WIDGET_TYPES[data.type];
  if (!def) return null;

  const widget = { type: data.type, x: 0, y: 0 };
  if (isLinkType(data.type)) {
    widget.url = normalizeUrl(data.url);
    if (!widget.url) return null;
    widget.name = String(data.name ?? "").trim() || nameFromUrl(widget.url);
    const icon = data.icon ? normalizeUrl(data.icon) : null;
    if (icon) widget.icon = icon;
  }
  if (data.type === "notes") widget.text = String(data.text ?? "");

  const hasPosition = Number.isFinite(data.x) && Number.isFinite(data.y);
  let spot = null;
  if (hasPosition && place === "exact" && isFree(data.x, data.y, def.w, def.h)) spot = { x: data.x, y: data.y };
  else if (hasPosition && place !== "auto") spot = findSpot(data.x, data.y, def.w, def.h);
  spot ??= firstFreeSpot(def.w, def.h);
  widget.x = spot.x;
  widget.y = spot.y;

  widget.el = h("div");
  widget.el.addEventListener("pointerdown", (e) => onWidgetPointerDown(widget, e));
  widget.el.addEventListener("contextmenu", (e) => {
    if (isTyping(e.target) && !editMode) return; // keep the normal menu inside notes/search
    e.preventDefault();
    openContextMenu(widget, e.clientX, e.clientY);
  });

  renderWidget(widget);
  widgets.push(widget);
  widgetArea.append(widget.el);
  tick();

  if (animate) {
    widget.el.classList.add("is-new");
    widget.el.addEventListener("animationend", () => widget.el.classList.remove("is-new"), { once: true });
  }
  return widget;
}

function renderWidget(widget) {
  const def = WIDGET_TYPES[widget.type];
  const removeButton = h(
    "button",
    { class: "widget__badge widget__remove", type: "button", title: "Remove", "aria-label": `Remove ${widget.name ?? def.label}` },
    icon("close")
  );
  removeButton.addEventListener("click", (e) => {
    e.stopPropagation();
    removeWidget(widget);
  });

  widget.el.className = `widget widget--${widget.type}`;
  widget.el.replaceChildren(def.render(widget), removeButton);

  if (isLinkType(widget.type)) {
    const editButton = h(
      "button",
      { class: "widget__badge widget__edit", type: "button", title: "Edit", "aria-label": `Edit ${widget.name}` },
      icon("pencil")
    );
    editButton.addEventListener("click", (e) => {
      e.stopPropagation();
      openLinkDialog({ widget });
    });
    widget.el.append(editButton);
  }
  positionWidget(widget);
}

function removeWidget(widget) {
  const snapshot = serialize(widget);
  widgets = widgets.filter((w) => w !== widget);
  widget.el.classList.add("is-removing");
  setTimeout(() => widget.el.remove(), 200);
  saveLayout();

  const label = widget.name ? `"${widget.name}"` : WIDGET_TYPES[widget.type].label;
  showToast(`${label} removed`, {
    label: "Undo",
    run: () => {
      addWidget(snapshot, { place: "exact" });
      saveLayout();
    },
  });
}

function renderLink(widget) {
  const link = h("a", {
    class: "link",
    href: widget.url,
    target: "_blank",
    rel: "noopener noreferrer",
    title: `${widget.name}\n${hostOf(widget.url)}`,
    draggable: "false",
  });
  link.append(faviconImage(widget), h("span", { class: "link__label" }, widget.name));
  return link;
}

/** Icon for a link: the custom icon if set, otherwise the site's favicon, or its first letter if the icon fails to load. */
function faviconImage({ url, name, icon }) {
  const letter = () => h("span", { class: "favicon letter-icon" }, (name || hostOf(url) || "?").charAt(0).toUpperCase());
  const src = icon || faviconUrl(url);
  if (!src) return letter();

  const img = h("img", { class: "favicon", src, alt: "", draggable: "false", referrerpolicy: "no-referrer" });
  // Small icons are kept: the service's "no icon" globe is 16px, but so are many real
  // favicons (e.g. hollowknight.wiki), and the page can't tell them apart.
  img.addEventListener("error", () => img.replaceWith(letter()), { once: true });
  return img;
}

function renderSearch() {
  const input = h("input", {
    class: "search__input",
    type: "search",
    name: "q",
    placeholder: "Search Google",
    "aria-label": "Search Google",
    autocomplete: "off",
    spellcheck: "false",
  });
  const form = h("form", { class: "search", role: "search" }, icon("search"), input);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (query) location.href = "https://www.google.com/search?q=" + encodeURIComponent(query);
  });
  return form;
}

function renderClock() {
  return h(
    "div",
    { class: "clock" },
    h("div", { class: "clock__time" }, h("span", { class: "clock__hm" }), h("span", { class: "clock__period" })),
    h("div", { class: "clock__date" })
  );
}

function renderGreeting() {
  return h("div", { class: "greeting" });
}

function renderNotes(widget) {
  const textarea = h("textarea", { class: "notes", placeholder: "Write a note…", "aria-label": "Notes" });
  textarea.value = widget.text;
  textarea.addEventListener("input", () => {
    widget.text = textarea.value;
    saveLayoutSoon();
  });
  return textarea;
}

// One shared timer keeps every clock and greeting up to date.
const timeFormat = new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat([], { weekday: "short", month: "short", day: "numeric" });

function tick() {
  const now = new Date();
  const parts = timeFormat.formatToParts(now);
  const period = parts.find((p) => p.type === "dayPeriod")?.value ?? "";
  const time = parts
    .filter((p) => p.type !== "dayPeriod")
    .map((p) => p.value)
    .join("")
    .trim();
  const date = dateFormat.format(now);

  const hour = now.getHours();
  const greeting =
    hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : hour < 22 ? "Good evening" : "Good night";

  document.querySelectorAll(".clock__hm").forEach((el) => (el.textContent = time));
  document.querySelectorAll(".clock__period").forEach((el) => (el.textContent = period));
  document.querySelectorAll(".clock__date").forEach((el) => (el.textContent = date));
  document.querySelectorAll(".greeting").forEach((el) => (el.textContent = greeting));
}

// ---------- Dragging ----------

function onWidgetPointerDown(widget, e) {
  if (!editMode || e.button !== 0 || e.target.closest(".widget__badge")) return;
  e.preventDefault();

  const el = widget.el;
  const { w, h } = sizeOf(widget);
  const area = widgetArea.getBoundingClientRect();
  const offsetX = e.clientX - (area.left + widget.x * GRID);
  const offsetY = e.clientY - (area.top + widget.y * GRID);
  let target = { x: widget.x, y: widget.y };
  let dragging = false;

  el.setPointerCapture(e.pointerId);

  const onMove = (ev) => {
    if (!dragging) {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; // ignore tiny jitters
      dragging = true;
      el.classList.add("is-dragging");
      dropGhost.hidden = false;
      placeBox(dropGhost, widget.x, widget.y, w, h);
    }
    const left = ev.clientX - area.left - offsetX;
    const top = ev.clientY - area.top - offsetY;
    el.style.left = left + "px";
    el.style.top = top + "px";

    const spot = findSpot(Math.round(left / GRID), Math.round(top / GRID), w, h, widget);
    if (spot) {
      target = spot;
      placeBox(dropGhost, spot.x, spot.y, w, h);
    }
  };

  const onEnd = () => {
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onEnd);
    el.removeEventListener("pointercancel", onEnd);

    // A click without dragging edits the link
    if (!dragging) {
      if (isLinkType(widget.type)) openLinkDialog({ widget });
      return;
    }

    el.classList.remove("is-dragging");
    dropGhost.hidden = true;
    widget.x = target.x;
    widget.y = target.y;
    positionWidget(widget);
    saveLayout();
  };

  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onEnd);
  el.addEventListener("pointercancel", onEnd);
}

// ---------- Saving & loading ----------

function serialize(widget) {
  const data = { type: widget.type, x: widget.x, y: widget.y };
  if (widget.name != null) data.name = widget.name;
  if (widget.url != null) data.url = widget.url;
  if (widget.icon) data.icon = widget.icon;
  if (widget.text) data.text = widget.text;
  return data;
}

function saveLayout() {
  localStorage.setItem(STORAGE.layout, JSON.stringify(widgets.map(serialize)));
}

const saveLayoutSoon = debounce(saveLayout, 400);

function loadLayout() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE.layout));
  } catch {}

  const items = Array.isArray(saved) ? saved : DEFAULT_LAYOUT;
  items.forEach((item) => addWidget(item, { place: "exact", animate: false }));
  if (!Array.isArray(saved)) saveLayout();
}

function resetLayout() {
  const previous = widgets.map(serialize);
  widgets.forEach((w) => w.el.remove());
  widgets = [];
  DEFAULT_LAYOUT.forEach((item) => addWidget(item, { place: "exact" }));
  saveLayout();

  showToast("Layout reset", {
    label: "Undo",
    run: () => {
      widgets.forEach((w) => w.el.remove());
      widgets = [];
      previous.forEach((item) => addWidget(item, { place: "exact" }));
      saveLayout();
    },
  });
}

// ---------- Edit mode ----------

function setEditMode(on) {
  editMode = on;
  document.body.classList.toggle("is-editing", on);
  editButton.setAttribute("aria-pressed", String(on));
  editButton.title = on ? "Done editing" : "Edit layout";
  editButton.replaceChildren(icon(on ? "check" : "pencil"));
  setMenuOpen(false);

  if (on && widgetArea.contains(document.activeElement)) document.activeElement.blur();
  if (!on) saveLayout();
}

editButton.addEventListener("click", () => setEditMode(!editMode));

// ---------- Menu ----------

function setMenuOpen(open) {
  menu.classList.toggle("is-open", open);
  menuButton.setAttribute("aria-expanded", String(open));
}

menuButton.addEventListener("click", () => setMenuOpen(!menu.classList.contains("is-open")));

document.addEventListener("pointerdown", (e) => {
  if (!menu.contains(e.target) && !menuButton.contains(e.target)) setMenuOpen(false);
});

menu.addEventListener("click", (e) => {
  const item = e.target.closest("button");
  if (!item) return;
  setMenuOpen(false);

  const { add, action } = item.dataset;
  if (add && isLinkType(add)) openLinkDialog({ type: add });
  else if (add) {
    addWidget({ type: add });
    saveLayout();
  } else if (action === "wallpaper") wallpaperInput.click();
  else if (action === "remove-wallpaper") removeWallpaper();
  else if (action === "font") openFontDialog();
  else if (action === "reset") resetLayout();
});

// ---------- Add / edit link dialog ----------

let editingWidget = null;
let nameEdited = false;

function openLinkDialog({ widget = null, type = "link-small" } = {}) {
  editingWidget = widget;
  linkForm.reset();
  linkUrl.value = widget?.url ?? "";
  linkName.value = widget?.name ?? "";
  linkIcon.value = widget?.icon ?? "";
  linkForm.elements.size.value = widget?.type ?? type;
  nameEdited = Boolean(widget);

  $("#linkDialogTitle").textContent = widget ? "Edit shortcut" : "Add shortcut";
  $("#linkSave").textContent = widget ? "Save" : "Add";
  $("#linkDelete").hidden = !widget;
  setLinkError(null);
  updatePreview();
  refreshPreviewIcon.now();

  linkDialog.showModal();
  linkUrl.focus();
  linkUrl.select();
}

function setLinkError(message, field = linkUrl) {
  linkError.hidden = !message;
  linkError.textContent = message ?? "";
  linkUrl.setAttribute("aria-invalid", String(Boolean(message) && field === linkUrl));
  linkIcon.setAttribute("aria-invalid", String(Boolean(message) && field === linkIcon));
}

function updatePreview() {
  const url = normalizeUrl(linkUrl.value);
  linkPreviewName.textContent = linkName.value.trim() || (url && nameFromUrl(url)) || "Shortcut";
  linkPreviewHost.textContent = url ? hostOf(url) : "Enter a web address";
  refreshPreviewIcon();
}

// Rebuilds the preview icon (debounced, since it fetches from the network)
const refreshPreviewIcon = Object.assign(debounce(setPreviewIcon, 300), { now: setPreviewIcon });

function setPreviewIcon() {
  const url = normalizeUrl(linkUrl.value);
  const icon = normalizeUrl(linkIcon.value);
  linkPreviewIcon.replaceChildren(url ? faviconImage({ url, name: linkPreviewName.textContent, icon }) : "");
}

linkIcon.addEventListener("input", () => {
  setLinkError(null);
  refreshPreviewIcon();
});

linkUrl.addEventListener("input", () => {
  setLinkError(null);
  if (!nameEdited) {
    const url = normalizeUrl(linkUrl.value);
    linkName.value = url ? nameFromUrl(url) : "";
  }
  updatePreview();
});

linkName.addEventListener("input", () => {
  nameEdited = linkName.value.trim() !== "";
  updatePreview();
});

linkForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const url = normalizeUrl(linkUrl.value);
  if (!url) {
    setLinkError("Enter a valid web address, like github.com");
    linkUrl.focus();
    return;
  }

  const iconInput = linkIcon.value.trim();
  const icon = iconInput ? normalizeUrl(iconInput) : null;
  if (iconInput && !icon) {
    setLinkError("The icon should be an image address, or leave it empty for automatic", linkIcon);
    linkIcon.focus();
    return;
  }

  const name = linkName.value.trim() || nameFromUrl(url);
  const type = linkForm.elements.size.value;

  if (editingWidget) {
    updateLink(editingWidget, { url, name, type, icon });
  } else {
    addWidget({ type, url, name, icon });
  }
  saveLayout();
  linkDialog.close();
});

$("#linkCancel").addEventListener("click", () => linkDialog.close());

$("#linkDelete").addEventListener("click", () => {
  const widget = editingWidget;
  linkDialog.close();
  if (widget) removeWidget(widget);
});

// Clicking the dimmed backdrop closes the dialog
linkDialog.addEventListener("click", (e) => {
  if (e.target === linkDialog) linkDialog.close();
});

function updateLink(widget, { url, name, type, icon }) {
  const oldType = widget.type;
  Object.assign(widget, { url, name, type });
  if (icon) widget.icon = icon;
  else delete widget.icon;

  if (WIDGET_TYPES[type].w !== WIDGET_TYPES[oldType].w) {
    const { w, h } = sizeOf(widget);
    if (!isFree(widget.x, widget.y, w, h, widget)) {
      const spot = findSpot(widget.x, widget.y, w, h, widget) ?? firstFreeSpot(w, h);
      widget.x = spot.x;
      widget.y = spot.y;
    }
  }
  renderWidget(widget);
}

// ---------- Drag & drop links and images onto the page ----------

let dragDepth = 0;

const isExternalDrag = (e) => {
  const types = [...(e.dataTransfer?.types ?? [])];
  return types.includes("Files") || types.includes("text/uri-list");
};

document.addEventListener("dragenter", (e) => {
  if (!isExternalDrag(e)) return;
  dragDepth++;
  document.body.classList.add("is-drop-target");
});

document.addEventListener("dragleave", (e) => {
  if (!isExternalDrag(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) document.body.classList.remove("is-drop-target");
});

document.addEventListener("dragover", (e) => {
  if (!isExternalDrag(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "copy";
});

document.addEventListener("drop", (e) => {
  if (!isExternalDrag(e)) return;
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("is-drop-target");

  const { dataTransfer: data } = e;
  const image = [...data.files].find((file) => file.type.startsWith("image/"));
  if (image) return setWallpaper(image);
  if (data.files.length) return showToast("Only images can be used as a wallpaper.");

  const uri = data.getData("text/uri-list").split(/\r?\n/).find((line) => line && !line.startsWith("#"));
  const url = normalizeUrl(uri || data.getData("text/plain"));
  if (!url) return;

  const area = widgetArea.getBoundingClientRect();
  const widget = addWidget(
    {
      type: "link-small",
      url,
      name: linkTextFromHtml(data.getData("text/html")),
      x: Math.floor((e.clientX - area.left) / GRID),
      y: Math.floor((e.clientY - area.top) / GRID),
    },
    { place: "near" }
  );
  if (!widget) return;

  saveLayout();
  showToast(`Added "${widget.name}"`, { label: "Edit", run: () => openLinkDialog({ widget }) });
});

/** Uses the text of a dragged link (e.g. a bookmark's title) as the shortcut name. */
function linkTextFromHtml(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html"); // inert: scripts never run
  const text = (doc.querySelector("a")?.textContent ?? "").replace(/\s+/g, " ").trim();
  return text.length > 40 ? text.slice(0, 39).trimEnd() + "…" : text;
}

// ---------- Font ----------

const fontDialog = $("#fontDialog");
const fontOptions = $("#fontOptions");
const loadedFonts = new Set(["playfair"]); // Playfair is linked in index.html

function loadFonts(fonts) {
  const missing = fonts.filter((font) => font.google && !loadedFonts.has(font.id));
  if (!missing.length) return;
  missing.forEach((font) => loadedFonts.add(font.id));
  const families = missing.map((font) => `family=${font.google}`).join("&");
  document.head.append(h("link", { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?${families}&display=swap` }));
}

function currentFontId() {
  const saved = localStorage.getItem(STORAGE.font);
  return FONTS.some((font) => font.id === saved) ? saved : FONTS[0].id;
}

function applyFont(id) {
  const font = FONTS.find((f) => f.id === id) ?? FONTS[0];
  loadFonts([font]);
  document.documentElement.style.setProperty("--font-display", font.family);
  fontOptions.querySelectorAll(".font-option").forEach((option) => {
    option.setAttribute("aria-checked", String(option.dataset.font === font.id));
  });
}

function openFontDialog() {
  loadFonts(FONTS); // so every option previews in its own font
  applyFont(currentFontId());
  fontDialog.showModal();
  fontOptions.querySelector('[aria-checked="true"]')?.focus();
}

FONTS.forEach((font, index) => {
  const option = h(
    "button",
    { class: "font-option", type: "button", role: "radio", "data-font": font.id, style: `font-family: ${font.family}` },
    h("span", { class: "font-option__sample" }, "Aa"),
    h("span", { class: "font-option__name" }, font.label + (index === 0 ? " (default)" : ""))
  );
  option.addEventListener("click", () => {
    if (font.id === FONTS[0].id) localStorage.removeItem(STORAGE.font);
    else localStorage.setItem(STORAGE.font, font.id);
    applyFont(font.id);
  });
  fontOptions.append(option);
});

$("#fontDone").addEventListener("click", () => fontDialog.close());
fontDialog.addEventListener("click", (e) => {
  if (e.target === fontDialog) fontDialog.close();
});

// ---------- Right-click menu ----------

const contextMenu = $("#contextMenu");
let contextWidget = null;

function openContextMenu(widget, x, y) {
  contextWidget = widget;
  const isLink = isLinkType(widget.type);
  contextMenu.querySelectorAll("[data-link-only]").forEach((item) => (item.hidden = !isLink));
  contextMenu.querySelector('[data-ctx="arrange"]').hidden = editMode;
  contextMenu.querySelector('[data-ctx="remove"]').textContent = isLink
    ? "Remove shortcut"
    : `Remove ${WIDGET_TYPES[widget.type].label.toLowerCase()}`;

  setMenuOpen(false);
  contextMenu.classList.add("is-open");
  const { offsetWidth: width, offsetHeight: height } = contextMenu;
  contextMenu.style.left = Math.min(x, window.innerWidth - width - 8) + "px";
  contextMenu.style.top = Math.min(y, window.innerHeight - height - 8) + "px";
}

function closeContextMenu() {
  contextMenu.classList.remove("is-open");
  contextWidget = null;
}

contextMenu.addEventListener("click", (e) => {
  const item = e.target.closest("button");
  const widget = contextWidget;
  if (!item || !widget) return;
  closeContextMenu();

  const action = item.dataset.ctx;
  if (action === "open-new") window.open(widget.url, "_blank", "noopener");
  else if (action === "edit") openLinkDialog({ widget });
  else if (action === "arrange") setEditMode(true);
  else if (action === "remove") removeWidget(widget);
});

document.addEventListener("pointerdown", (e) => {
  if (!contextMenu.contains(e.target)) closeContextMenu();
});
window.addEventListener("blur", closeContextMenu);
window.addEventListener("resize", closeContextMenu);

// ---------- Toast ----------

let toastTimer;

function showToast(message, action = null) {
  toastEl.replaceChildren(h("span", {}, message));
  if (action) {
    const button = h("button", { class: "toast__action", type: "button" }, action.label);
    button.addEventListener("click", () => {
      hideToast();
      action.run();
    });
    toastEl.append(button);
  }
  toastEl.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}

function hideToast() {
  toastEl.classList.remove("is-visible");
}

// ---------- Keyboard ----------

document.addEventListener("keydown", (e) => {
  if (linkDialog.open || fontDialog.open) return;

  if (e.key === "Escape") {
    if (contextMenu.classList.contains("is-open")) closeContextMenu();
    else if (menu.classList.contains("is-open")) setMenuOpen(false);
    else if (editMode) setEditMode(false);
    return;
  }

  // "/" jumps to the search bar
  if (e.key === "/" && !isTyping(e.target) && !editMode) {
    const search = $(".search__input");
    if (search) {
      e.preventDefault();
      search.focus();
    }
  }
});

window.addEventListener("pagehide", saveLayout);

// ---------- Init ----------

applyTheme(loadCachedTheme());
applyFont(currentFontId());
document.querySelectorAll("[data-icon]").forEach((el) => el.append(icon(el.dataset.icon)));
widgetArea.append(dropGhost);
loadLayout();
tick();
setInterval(tick, 1000);
loadWallpaper();
