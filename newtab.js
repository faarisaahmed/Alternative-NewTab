// ---------- Constants & state ----------

const GRID_SIZE = 80;
const GAP = 10;
const STORAGE_KEYS = {
  layout: "tabLayout",
  wallpaper: "wallpaperImage",
};

let editMode = false;
const occupied = new Set();

const widgetArea = document.getElementById("widgetArea");
const addButton = document.getElementById("addButton");
const editButton = document.getElementById("editButton");
const addPanel = document.getElementById("addPanel");
const wallpaperButton = document.getElementById("wallpaperButton");
const wallpaperInput = document.getElementById("wallpaperInput");

// ---------- Wallpaper ----------

wallpaperButton.addEventListener("click", () => wallpaperInput.click());

wallpaperInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please choose an image file.");
    return;
  }

  const reader = new FileReader();
  reader.onload = (evt) => {
    const dataUrl = evt.target.result;
    setWallpaper(dataUrl);
    try {
      localStorage.setItem(STORAGE_KEYS.wallpaper, dataUrl);
    } catch (err) {
      // Most likely a QuotaExceededError from a very large image.
      alert(
        "That image is too large to save permanently, but it will stay as your " +
          "wallpaper until you reload this tab. Try a smaller image to make it stick."
      );
    }
  };
  reader.readAsDataURL(file);
});

function setWallpaper(dataUrl) {
  document.body.style.backgroundImage = `url("${dataUrl}")`;
}

function loadWallpaper() {
  const saved = localStorage.getItem(STORAGE_KEYS.wallpaper);
  if (saved) setWallpaper(saved);
}

// ---------- Edit mode ----------

editButton.addEventListener("click", () => {
  editMode = !editMode;
  document.body.classList.toggle("edit-mode-active", editMode);
  addButton.style.display = editMode ? "block" : "none";
  editButton.textContent = editMode ? "✓" : "✎";

  if (!editMode) addPanel.style.display = "none";
  document.querySelectorAll(".widget").forEach(setWidgetState);
  if (!editMode) saveLayout();
});

addButton.addEventListener("click", () => {
  addPanel.style.display = addPanel.style.display === "block" ? "none" : "block";
});

addPanel.addEventListener("click", (e) => {
  const action = e.target.dataset.action;
  if (action === "clock") addClock();
  else if (action === "search") addSearchBar();
  else if (action === "link-large") addLink("large");
  else if (action === "link-small") addLink("small");
  else if (action === "clear") clearStorage();
});

function setWidgetState(w) {
  if (!editMode) {
    w.onmousedown = null;
    w.oncontextmenu = null;
    w.ondblclick = null;
    return;
  }

  enableDragging(w);

  // Right-click deletes the widget
  w.oncontextmenu = (e) => {
    e.preventDefault();
    unoccupy(...gridRect(w));
    w.remove();
    saveLayout();
  };

  // Double-click renames link widgets
  if (w.dataset.type === "link-large" || w.dataset.type === "link-small") {
    w.ondblclick = () => {
      const newName = prompt("Enter new name for this link:", w.dataset.name);
      if (newName !== null && newName.trim() !== "") {
        w.dataset.name = newName.trim();
        updateWidgetDisplay(w);
        saveLayout();
      }
    };
  }
}

function updateWidgetDisplay(w) {
  const name = w.dataset.name;
  const content = w.querySelector(".link-content");

  if (w.dataset.type === "link-large") {
    content.textContent = name;
  } else {
    const textEl = content.querySelector(".small-text");
    if (textEl) textEl.textContent = name;
  }
}

// ---------- Dragging & grid ----------

function enableDragging(el) {
  el.onmousedown = (e) => {
    if (!editMode || e.button !== 0) return;

    const rect = el.getBoundingClientRect();
    const parentRect = widgetArea.getBoundingClientRect();
    const shiftX = e.clientX - rect.left;
    const shiftY = e.clientY - rect.top;

    el.classList.add("dragging");
    unoccupy(...gridRect(el));

    function onMouseMove(e) {
      el.style.left = e.clientX - parentRect.left - shiftX - 5 + "px";
      el.style.top = e.clientY - parentRect.top - shiftY - 5 + "px";
    }

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener(
      "mouseup",
      () => {
        document.removeEventListener("mousemove", onMouseMove);
        el.classList.remove("dragging");
        snapToGrid(el);
        saveLayout();
      },
      { once: true }
    );
  };
}

/** Returns [x, y, w, h] of a widget in grid units. */
function gridRect(el) {
  return [
    parseInt(el.dataset.lastX),
    parseInt(el.dataset.lastY),
    parseInt(el.dataset.w),
    parseInt(el.dataset.h),
  ];
}

/** Snaps a widget to the nearest free grid cell, searching outward if taken. */
function snapToGrid(el) {
  const wU = parseInt(el.dataset.w);
  const hU = parseInt(el.dataset.h);
  const tx = Math.round(parseInt(el.style.left) / GRID_SIZE);
  const ty = Math.round(parseInt(el.style.top) / GRID_SIZE);
  let fx = tx;
  let fy = ty;

  if (isOccupied(tx, ty, wU, hU)) {
    let found = false;
    let dist = 1;

    while (!found && dist < 15) {
      for (let dx = -dist; dx <= dist && !found; dx++) {
        for (let dy = -dist; dy <= dist; dy++) {
          if (Math.abs(dx) !== dist && Math.abs(dy) !== dist) continue;

          const nx = tx + dx;
          const ny = ty + dy;
          if (nx >= 0 && ny >= 0 && !isOccupied(nx, ny, wU, hU)) {
            fx = nx;
            fy = ny;
            found = true;
            break;
          }
        }
      }
      dist++;
    }
  }

  occupy(fx, fy, wU, hU);
  el.dataset.lastX = fx;
  el.dataset.lastY = fy;
  el.style.left = fx * GRID_SIZE + "px";
  el.style.top = fy * GRID_SIZE + "px";
}

function forEachCell(x, y, w, h, fn) {
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) fn(`${x + i}-${y + j}`);
  }
}

function isOccupied(x, y, w, h) {
  let taken = false;
  forEachCell(x, y, w, h, (key) => {
    if (occupied.has(key)) taken = true;
  });
  return taken;
}

function occupy(x, y, w, h) {
  forEachCell(x, y, w, h, (key) => occupied.add(key));
}

function unoccupy(x, y, w, h) {
  forEachCell(x, y, w, h, (key) => occupied.delete(key));
}

// ---------- Widgets ----------

function createWidgetBase(wU, hU, type) {
  const el = document.createElement("div");
  el.className = "widget " + type;
  el.style.width = GRID_SIZE * wU - GAP + "px";
  el.style.height = GRID_SIZE * hU - GAP + "px";
  el.dataset.w = wU;
  el.dataset.h = hU;
  el.dataset.type = type;
  return el;
}

function addClock(savedData = null) {
  const clock = createWidgetBase(2, 2, "clock");
  clock.innerHTML = `<div class="clock-time"></div><div class="clock-date"></div>`;

  const timeEl = clock.querySelector(".clock-time");
  const dateEl = clock.querySelector(".clock-date");

  function update() {
    const now = new Date();
    timeEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    dateEl.textContent = now.toLocaleDateString();
  }
  setInterval(update, 1000);
  update();

  widgetArea.appendChild(clock);
  autoPlaceOrLoad(clock, savedData);
}

function addSearchBar(savedData = null) {
  const search = createWidgetBase(4, 1, "search-bar");
  search.classList.add("search-widget");
  search.innerHTML = `
    <form class="search-form" action="https://www.google.com/search" method="GET" target="_blank">
      <input type="text" name="q" class="search-input" placeholder="Search Google..." autocomplete="off">
    </form>
  `;

  widgetArea.appendChild(search);
  autoPlaceOrLoad(search, savedData);
}

function addLink(size, savedData = null) {
  let name;
  let url;

  if (savedData) {
    name = savedData.name;
    url = savedData.url;
  } else {
    const input = prompt("Enter Name and Link (e.g. Google, google.com):");
    if (!input) return;

    if (input.includes(",")) {
      [name, url] = input.split(",").map((s) => s.trim());
    } else {
      url = input.trim();
      name = url.replace(/^(https?:\/\/)?(www\.)?/, "").split(".")[0];
      name = name.charAt(0).toUpperCase() + name.slice(1);
    }
    if (!url.startsWith("http")) url = "https://" + url;
  }

  const isLarge = size === "large";
  const link = createWidgetBase(isLarge ? 2 : 1, 1, isLarge ? "link-large" : "link-small");
  link.dataset.name = name;
  link.dataset.url = url;

  if (isLarge) {
    link.innerHTML = `<a href="${url}" target="_blank" class="link-content">${name}</a>`;
  } else {
    const favicon = `https://www.google.com/s2/favicons?domain=${url}&sz=64`;
    link.innerHTML = `
      <a href="${url}" target="_blank" class="link-content">
        <img src="${favicon}" class="small-icon">
        <div class="small-text">${name}</div>
      </a>
    `;
  }

  widgetArea.appendChild(link);
  autoPlaceOrLoad(link, savedData);
}

/** Places a widget at its saved position, or the first free spot on the top row. */
function autoPlaceOrLoad(el, savedData) {
  if (savedData) {
    el.style.left = savedData.x * GRID_SIZE + "px";
    el.style.top = savedData.y * GRID_SIZE + "px";
  } else {
    let sx = 0;
    const sy = 0;
    while (isOccupied(sx, sy, parseInt(el.dataset.w), parseInt(el.dataset.h))) sx++;
    el.style.left = sx * GRID_SIZE + "px";
    el.style.top = sy * GRID_SIZE + "px";
  }

  snapToGrid(el);
  setWidgetState(el);
  addPanel.style.display = "none";
}

// ---------- Persistence ----------

function saveLayout() {
  const data = [...document.querySelectorAll(".widget")].map((w) => ({
    type: w.dataset.type,
    x: parseInt(w.dataset.lastX),
    y: parseInt(w.dataset.lastY),
    w: parseInt(w.dataset.w),
    h: parseInt(w.dataset.h),
    name: w.dataset.name,
    url: w.dataset.url,
  }));
  localStorage.setItem(STORAGE_KEYS.layout, JSON.stringify(data));
}

function loadLayout() {
  const saved = localStorage.getItem(STORAGE_KEYS.layout);
  if (!saved) {
    addClock();
    return;
  }

  JSON.parse(saved).forEach((item) => {
    if (item.type === "clock") addClock(item);
    else if (item.type === "search-bar") addSearchBar(item);
    else if (item.type === "link-large") addLink("large", item);
    else if (item.type === "link-small") addLink("small", item);
  });
}

function clearStorage() {
  if (confirm("Clear all widgets and links?")) {
    localStorage.clear();
    location.reload();
  }
}

// ---------- Init ----------

loadWallpaper();
loadLayout();
