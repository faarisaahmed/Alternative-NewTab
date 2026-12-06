# Alternative New Tab

A minimal, customizable replacement for Chrome's new tab page. You arrange frosted-glass widgets (a clock, a search bar and shortcuts) on a snapping grid, over a wallpaper you choose yourself.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)
![No dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-F7DF1E?logo=javascript&logoColor=black)

## Features

- **Custom wallpaper**: use any image from your computer. It's saved locally and stays in place across sessions.
- **Widgets**
  | Widget | Size | Description |
  | --- | --- | --- |
  | Clock | 2×2 | Live time and date |
  | Search Bar | 4×1 | Google search, opens results in a new tab |
  | Custom Link | 2×1 | Text shortcut with a name you choose |
  | Small Shortcut | 1×1 | Compact shortcut with the site's favicon |
- **Edit mode**: drag widgets around a snapping grid, right-click a widget to delete it, and double-click a link to rename it.
- **Persistent layout**: widget positions, links and the wallpaper are saved in `localStorage`, so your setup is the same every time you open a tab.
- **Private and lightweight**: no build step, no dependencies, no tracking.

## Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/faarisaahmed/Alternative-NewTab.git
   ```
2. In Chrome, go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the cloned folder.
5. Open a new tab.

## Usage

| Action | How |
| --- | --- |
| Change wallpaper | Click **⧉** (bottom-right) and choose an image |
| Enter / exit edit mode | Click **✎** / **✓** (bottom-right) |
| Add a widget | In edit mode, click **+ Add** (bottom-left) and pick a widget |
| Move a widget | In edit mode, drag it; it snaps to the nearest free grid cell |
| Rename a link | In edit mode, double-click it |
| Delete a widget | In edit mode, right-click it |
| Reset everything | **+ Add** → **Clear All** |

When you add a link, type a name and a URL separated by a comma (for example `GitHub, github.com`). You can also enter just a URL and the name is filled in from it.

## Project structure

```
.
├── manifest.json   # Chrome extension manifest (Manifest V3)
├── newtab.html     # New tab page markup
├── newtab.css      # Styles
└── newtab.js       # Widgets, grid, drag-and-drop, persistence
```

## Privacy and permissions

The extension asks for **no permissions**. It only overrides the new tab page (`chrome_url_overrides`), and it never reads your history, your tabs or any other browser data.

- Everything (layout, links, wallpaper) is stored in the browser's `localStorage`. Nothing is uploaded.
- Favicons come from Google's public favicon service, and the `Playfair Display` font comes from Google Fonts.

## Known limitations

- The wallpaper is stored as a base64 data URL. `localStorage` is usually limited to about 5–10 MB, so very large images may not be saved permanently. They still show until the tab is reloaded.

## License

Free to use, modify and distribute for personal use.
