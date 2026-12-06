# Alternative New Tab

A minimal, customizable replacement for Chrome's new tab page. You arrange frosted-glass widgets (a clock, a search bar and shortcuts) on a snapping grid, over a wallpaper you choose yourself.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)
![No dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-F7DF1E?logo=javascript&logoColor=black)

**[Try it live →](https://faarisaahmed.github.io/Alternative-NewTab/)**

## Features

- **Widgets**
  | Widget | Size | Description |
  | --- | --- | --- |
  | Shortcut | 1×1 | Icon tile with the site's favicon |
  | Link | 2×1 | Wide button with favicon and name |
  | Search bar | 4×1 | Google search (press <kbd>/</kbd> to jump to it) |
  | Clock | 2×2 | Live time and date |
  | Greeting | 4×1 | "Good morning / afternoon / evening" |
  | Notes | 2×2 | A quick scratchpad that saves as you type |
- **Easy shortcuts**: add a link in a small form with a live preview, or just drag a link (from the address bar, bookmarks bar or any page) onto the new tab.
- **Accurate icons**: each app gets its own icon, so Google Docs, Sheets, Slides, Forms, Drive and Gmail don't all show the generic Google logo. Sites without an icon get a letter tile, and you can paste your own icon for any shortcut.
- **Fonts**: pick the font for the clock, greeting, search bar and links (Playfair Display by default).
- **Your wallpaper**: pick an image, or drop one onto the page. Large images are fine because they're stored in IndexedDB.
- **Adapts to your wallpaper**: the accent color and the edit-mode glow are taken from the wallpaper's colors, and the glass gets darker on bright images so text stays readable.
- **Easy editing**: right-click any shortcut to open it in a new tab, edit it or remove it. In edit mode, drag widgets on a snapping grid (a preview shows where each one will land) and click a link to edit it. Removing something can be undone.
- **Private and lightweight**: no build step, no dependencies, no tracking, no extension permissions.

## Installation

### Use it on the web

Open **https://faarisaahmed.github.io/Alternative-NewTab/** and set it as your homepage or start page. Everything works on the web, including drag-and-drop and wallpapers.

### Install as a Chrome extension (replaces the new tab page)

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
| Add a widget or shortcut | Click **+** (bottom-right) and pick one |
| Add a shortcut quickly | Drag any link onto the page |
| Change wallpaper | **+** → **Change wallpaper**, or drop an image onto the page |
| Rearrange | Click **✎** to enter edit mode, then drag widgets |
| Edit a shortcut | Right-click it → **Edit shortcut**, or click it in edit mode |
| Remove a widget | Right-click it → **Remove**, or click its **×** in edit mode |
| Finish editing | Click **✓** or press <kbd>Esc</kbd> |
| Search | Press <kbd>/</kbd> to focus the search bar |
| Change the font | **+** → **Font** |
| Use a custom icon | Edit the shortcut and paste an image address under **Icon** |
| Start over | **+** → **Reset layout** (keeps your wallpaper, can be undone) |

## Project structure

```
.
├── index.html      # Page markup (served by GitHub Pages and the extension)
├── manifest.json   # Chrome extension manifest (Manifest V3)
├── newtab.css      # Styles
└── newtab.js       # Widgets, grid, drag-and-drop, persistence
```

## Privacy and permissions

The extension asks for **no permissions**. It only overrides the new tab page (`chrome_url_overrides`), and it never reads your history, your tabs or any other browser data.

- Everything stays in your browser: the layout and notes in `localStorage`, and the wallpaper in IndexedDB. Nothing is uploaded.
- Favicons come from Google's public favicon service, which receives each shortcut's site and the first part of its path (never document IDs or query strings). Fonts come from Google Fonts.

## License

Free to use, modify and distribute for personal use.
