<p align="left">
  <img src="icon.png" width="56" alt="Cadence icon" />
</p>

# Cadence

![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows-555555?style=flat-square)
![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=141414)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-Local--First-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Offline](https://img.shields.io/badge/Network-Offline%20%26%20Private-28C840?style=flat-square)

Cadence is a local macOS and Windows year planner. January through December share one continuous, 31-column wall grid that fits the window without scrolling. The database starts empty. The desktop app uses the system WebView (WebKit on macOS, WebView2 on Windows), bundled Inter, and SQLite; it does not call any external service or require an account.

## Screenshots

### Year Wall
![Cadence year wall view](docs/screenshots/home.jpg)

### Settings & Categories
![Cadence settings dialog](docs/screenshots/settings.jpg)

## Planning

- **Create & edit events**: Click any valid day, type a title, and press Enter. Drag across cells (including across month boundaries) to create a date range.
- **Move & resize**: Drag an event band from its middle to move it, or drag either end handle to resize it. Click a band to edit or delete it. Multi-year ranges are supported via the date fields.
- **Crowded days**: Click a **+count** badge on a day to view and edit all events on that date.
- **Categories**: Add, rename, recolor, or delete categories in **Settings** or directly inside the **New/Edit event** dialog. Deleting a category keeps its events and reassigns them to the first remaining category (at least one category is always kept). Individual event colors override category colors.
- **Appearance & window controls**: Toggle **System / Light / Dark** appearance from the top bar or **Settings**, click the clock button (or press `F`) for distraction-free **Focus mode**, and drag the top bar or use the integrated window controls to minimize, maximize/restore, or close.

| Key | Action |
| --- | --- |
| `N` / `T` | New event / jump to today |
| `←` / `→` | Previous / next year |
| `F` / `Escape` | Focus mode / exit or dismiss |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Delete` | Delete the selected event |
| `Tab`, then `Alt+←` / `Alt+→` | Focus calendar, move by one day |
| `↑` / `↓` on a day | Move to the preceding / following month |
| `Enter` on a day or band | Create or edit |

## Run from source

Install Node.js 22.18 or newer, npm, and stable Rust. On Windows, also install the Windows MSVC target, Visual Studio Build Tools with **Desktop development with C++** and the Windows SDK, and Microsoft Edge WebView2 Runtime. On macOS, install Xcode Command Line Tools (`xcode-select --install`). From the project directory:

```powershell
npm ci
npm run tauri dev
```

The desktop command starts Vite and the native application together. Opening the Vite URL in a browser alone does not provide the SQLite backend.

## macOS release

Build on a Mac with:

```sh
npm run tauri:mac
```

The app bundle and disk image are written under `src-tauri/target/release/bundle/macos/` and `src-tauri/target/release/bundle/dmg/`. Local builds are unsigned; macOS may require opening the app from Finder and approving it in **Privacy & Security**.

## Windows release and installation

```powershell
npm run tauri build -- --bundles nsis
```

On Windows, run the resulting setup executable under `src-tauri/target/release/bundle/nsis/`. The standalone desktop executable is `src-tauri/target/release/cadence.exe`. Install WebView2 first on a machine that lacks it. Dependency and installer-tool downloads are needed for the first build, not for normal use. Local builds are unsigned.

## Storage and backups

All-day boundaries are inclusive ISO calendar dates, not timestamps. SQLite storage uses the operating system's app data directory (on Windows, `%LOCALAPPDATA%\studio.cadence.yearplanner\cadence.sqlite3`; on macOS, `~/Library/Application Support/studio.cadence.yearplanner/cadence.sqlite3`). Events, categories, and appearance persist locally. **Settings → Export JSON** saves a versioned snapshot (`cadence-backup.json`). **Restore JSON** validates it and asks before replacing the calendar. Restoration is transactional and undoable. Undo/redo keeps the last 32 edits during the current application session.

## Structure and verification

- [Application shell & window controls](src/main.tsx)
- [Annual grid](src/YearWall.tsx) and [civil date arithmetic](src/calendar.ts)
- [Floating editor and settings](src/Dialogs.tsx)
- [Styling and light/dark themes](src/style.css)
- [SQLite persistence and history](src-tauri/src/db.rs), [schema migration](src-tauri/migrations/001_initial.sql), [native commands](src-tauri/src/main.rs)

```powershell
npm test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```
