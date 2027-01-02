# mozaical Stay/Spotify Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle mozaical's frontend into a dark Spotify/Stay shell without changing backend or search/convert behavior.

**Architecture:** Rewrite `index.html` into a single `form#music-form.app-shell` with sidebar, main results column, and fixed action bar. Add `style.css` (design tokens, desktop layout, responsive rules) and `js/shell.js` (mobile drawer). Add minimal action-bar sync hooks in `js/search.js`; leave `js/image-zones.js` and `js/convert.js` untouched.

**Tech Stack:** Static HTML, CSS custom properties, vanilla JS, PHP dev server for browser smoke test.

**Spec:** `docs/superpowers/specs/2027-01-02-mozaical-stay-shell-design.md`

## Global Constraints

- Do not modify `convert.php`, `php/*.php`, `js/image-zones.js`, or `js/convert.js`.
- Preserve every existing element ID and form field `name` used by `js/search.js`, `js/image-zones.js`, `js/convert.js`, and `convert.php`.
- Visual tokens: `--bg #000`, `--panel #121212`, `--surface #1f1f1f`, `--hover #2a2a2a`, `--ink #fff`, `--ink-2 #b3b3b3`, `--ink-3 #a7a7a7`, `--accent #1ed760`, radius `8px`, font Inter/system.
- Flat UI only: no gradients, glass, glow, or decorative shadows. Accent `#1ed760` only for primary action and selected state. Keyboard focus must be visibly styled.
- No fake data, no dead buttons, no Spotify assets/logos.
- `prefers-reduced-motion` must be respected.
- Script load order stays `js/image-zones.js`, `js/search.js`, `js/convert.js` (plus new `js/shell.js`).

## Review Focus

- Long track/artist text in the action bar or result rows must not break layout; expected: ellipsis truncation without overlapping controls.
- Keyboard-only use of search, result selection, sidebar toggle, format radios, and convert must keep visible focus and working activation.
- Selecting a result with a broken/missing thumbnail must not leave a broken image icon in the action bar.
- On mobile, opening the sidebar drawer must not trap the user: toggle, Escape, backdrop click, and selecting a result should close it while keeping the form usable.
- Custom cover URL/file must update the action-bar cover, and clearing it must fall back to the selected thumbnail or placeholder.

---

### Task 1: Shell markup and static contract tests

**Files:**
- Modify: `index.html`
- Create: `tests/shell.test.mjs`

**Interfaces:**
- Consumes: existing IDs/names listed in Global Constraints and `js/search.js`, `js/image-zones.js`, `js/convert.js`.
- Produces: structural classes `.app-shell`, `.sidebar`, `.topbar`, `.results-area`, `.action-bar`, `.empty-state`, `.bar-track`; new IDs `#sidebar-toggle`, `#bar-cover`, `#bar-title`, `#bar-artist`, `#search-empty`; `js/shell.js` script tag.

- [ ] **Step 1: Write failing contract tests in `tests/shell.test.mjs`** using `node:test` + `node:assert/strict` + `fs.readFileSync` on `index.html`.

Assert:
- All legacy IDs exist: `music-form`, `yt-search-input`, `search-btn`, `src-youtube`, `src-itunes`, `search-status`, `search-results`, `search-pagination`, `search-prev-btn`, `search-page-info`, `search-next-btn`, `album-name`, `music-link`, `song-title`, `artist-name`, `cover-url`, `cover-file`, `cover-drop`, `cover-preview`, `cover-status`, `album-url`, `album-file`, `album-drop`, `album-preview`, `fmt-wav`, `fmt-flac`, `fmt-m4a`, `audio-file`, `audio-filename`, `process-btn`.
- New IDs exist: `sidebar-toggle`, `bar-cover`, `bar-title`, `bar-artist`, `search-empty`.
- `form#music-form` contains all inputs (search, metadata, artwork, format, audio file) and has class `app-shell`.
- Existing `name` attributes remain: `search_source`, `song_title`, `artist_name`, `cover_url`, `cover_file`, `album_url`, `album_file`, `format`, `audio_file`, `link`, `album_name`.
- Scripts include `js/shell.js` and keep `image-zones.js` before `search.js` before `convert.js`.
- No placeholder text from old page (`yo please i need frontend help`).

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/shell.test.mjs`
Expected: FAIL because shell IDs/classes/script do not exist yet.

- [ ] **Step 3: Rewrite `index.html` into the shell**

Structure:
```
body
  form#music-form.app-shell
    aside.sidebar#metadata-sidebar
      brand: h1 "mozaical" + small tagline
      details.optional-options[open]
        summary "Custom metadata & artwork"
        #song-title input, #artist-name input
        cover section: #cover-url, #cover-drop (with #cover-file + #cover-preview), #cover-status
        album section: #album-url, #album-drop (with #album-file + #album-preview)
    div.main-column
      header.topbar
        button#sidebar-toggle[type=button][aria-controls=metadata-sidebar][aria-expanded=false] (hamburger SVG, accessible label)
        div.search-row: #yt-search-input, button#search-btn.secondary-btn
        div.segmented-control[role=radiogroup][aria-label=search source]: #src-youtube, #src-itunes
      section.results-area
        #search-status
        #search-empty.empty-state (honest guidance text, no fake results)
        ul#search-results
        nav#search-pagination: #search-prev-btn, #search-page-info, #search-next-btn
    input#album-name[type=hidden][name=album_name]
    input#music-link[type=hidden][name=link]
    footer.action-bar
      .bar-track: img#bar-cover (placeholder/empty state), strong#bar-title, span#bar-artist
      .segmented-control[role=radiogroup][aria-label=audio format]: #fmt-wav, #fmt-flac, #fmt-m4a
      .audio-upload-bar: label[for=audio-file], #audio-file[hidden], #audio-filename
      button#process-btn.primary-btn[type=submit] "Convert & download"
  scripts: image-zones.js?v=1, search.js?v=3, convert.js?v=1, shell.js?v=1
```
Keep all `name` attributes and option `value`s exactly (`search_source` values `youtube`/`itunes`, format values `wav`/`flac`/`m4a`). Drop old `.ambient-bg`/`.glass-container`/`.app-header` copy. Do not add dead buttons.

- [ ] **Step 4: Run contract tests**

Run: `node --test tests/shell.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add index.html tests/shell.test.mjs docs/superpowers/specs/2027-01-02-mozaical-stay-shell-design.md docs/superpowers/plans/2027-01-02-mozaical-stay-shell.md
git commit -m "feat(ui): restructure index.html into Stay/Spotify shell"
```

---

### Task 2: Core `style.css` (tokens, desktop shell, components)

**Files:**
- Create: `style.css`
- Modify: `tests/shell.test.mjs`

**Interfaces:**
- Consumes: classes/IDs from Task 1.
- Produces: CSS custom properties `--bg`, `--panel`, `--surface`, `--hover`, `--ink`, `--ink-2`, `--ink-3`, `--accent`, `--radius`, `--sidebar-w`, `--action-h`; component classes for buttons, segmented control, search row, result rows, drop zones, action bar.

- [ ] **Step 1: Add failing CSS contract tests**

Assert `style.css` defines each token with exact values from Global Constraints, includes `:focus-visible`, `prefers-reduced-motion`, and no `linear-gradient`/`radial-gradient`/`backdrop-filter` usage.

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/shell.test.mjs`
Expected: FAIL (missing `style.css`).

- [ ] **Step 3: Write `style.css`**

Requirements:
- `* { box-sizing: border-box; }`, base reset margins, dark background/foreground, Inter/system font stack.
- `.app-shell` desktop grid: sidebar column (`--sidebar-w: 300px`) + main column; action bar fixed to bottom full width (`--action-h: 84px`), main/sidebar padded so content is not obscured. Body/app background `--bg`; sidebar and action bar `--panel`; result rows/inputs `--surface`; hover `--hover`.
- Topbar: single row with `#sidebar-toggle` (hidden on desktop or shown as subtle control; spec requires it for mobile — hide >=901px), search pill (rounded input + search button), source segmented control compact.
- Sidebar: brand, details open with summary styled, stacked labeled inputs, compact two-column metadata grid where space allows, cover drop zone with preview contained (`object-fit: cover`), album drop zone. Drop zone shows drag-over state (`.dragover` outline accent) and clickable cursor.
- Results: `#search-results` list reset; `.search-result-item` row with 48px thumb, title + small meta, hover/`--hover`, `.selected` uses `--accent` border/indicator + pressed styling; text ellipsis on long titles/meta.
- Pagination row centered; disabled buttons visibly dimmed.
- Action bar: horizontal grid/flex with `.bar-track` (cover 48px, title/artist ellipsis, min-width 0), format segmented, upload label, `#process-btn` accent `#1ed760` with black text; hover/focus states. `#bar-cover` placeholder treatment when empty (hide via `[hidden]`).
- Inputs/radios: custom segmented control using `input:checked + label` styling; screen-reader-friendly (keep inputs accessible, use `position:absolute` visually hidden focusable pattern so keyboard focus reaches labels). Focus visible on all interactive elements via `outline: 2px solid var(--accent); outline-offset: 2px`.
- `.empty-state` centered muted text; `[hidden] { display: none !important; }`.

- [ ] **Step 4: Run tests**

Run: `node --test tests/shell.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add style.css tests/shell.test.mjs
git commit -m "feat(ui): add Stay/Spotify shell styles"
```

---

### Task 3: Responsive and accessibility CSS rules

**Files:**
- Modify: `style.css`
- Modify: `tests/shell.test.mjs`

**Interfaces:**
- Consumes: classes/IDs from Tasks 1-2.
- Produces: `@media (max-width: 900px)` drawer behavior driven by `.app-shell.sidebar-open`; `@media (max-width: 720px)` topbar/action-bar reflow.

- [ ] **Step 1: Add failing responsive tests**

Assert `style.css` contains `@media (max-width: 900px)`, `@media (max-width: 720px)`, `.app-shell.sidebar-open`, a backdrop element/selector (e.g. `.sidebar-backdrop`), and `prefers-reduced-motion: reduce` turning off transitions/animations.

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/shell.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Add responsive rules**

- `<= 900px`: sidebar becomes fixed off-canvas drawer (`transform: translateX(-100%)`), `.app-shell.sidebar-open .sidebar` slides in (`translateX(0)`), `.sidebar-backdrop` fixed overlay shown only when open, main column full width, `#sidebar-toggle` visible. Respect reduced motion by disabling transition.
- `<= 720px`: `.topbar` wraps: search row takes full row with toggle; source control compact; action bar shrinks/reflows into two rows or horizontal scroll-free grid keeping `.bar-track` + `#process-btn` visible while format and upload stay accessible (e.g. compact icon-sized segments and upload label on first row). Ensure no horizontal overflow at 390px width.
- `prefers-reduced-motion: reduce`: set transitions/animations to `none` / `0.01ms`.

- [ ] **Step 4: Run tests**

Run: `node --test tests/shell.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add style.css tests/shell.test.mjs
git commit -m "feat(ui): add responsive drawer and mobile action bar"
```

---

### Task 4: Action-bar sync and mobile sidebar JS

**Files:**
- Modify: `index.html` (add `.sidebar-backdrop` button/div if not already in Task 1)
- Modify: `js/search.js`
- Create: `js/shell.js`
- Modify: `tests/shell.test.mjs`

**Interfaces:**
- Consumes: `#bar-cover`, `#bar-title`, `#bar-artist`, `#search-empty`, `#sidebar-toggle`, `#metadata-sidebar`, `.sidebar-backdrop`, `#music-form`, existing `syncFallbackCoverPreview` and `selectSearchResult`.
- Produces: `syncActionBar()` inside `js/search.js`; `js/shell.js` IIFE handling `sidebar-open`, `aria-expanded`, Escape, backdrop, and closing on result selection/convert submit? (at minimum toggle/Escape/backdrop).

- [ ] **Step 1: Add failing JS tests**

In `tests/shell.test.mjs`, read JS sources and assert:
- `js/search.js` references `bar-title`, `bar-artist`, `bar-cover`, defines `syncActionBar`, calls it from `selectSearchResult`, binds `input` listeners on `songTitleInput` and `artistNameInput`, and toggles `search-empty`.
- `js/shell.js` toggles `sidebar-open`, updates `aria-expanded`, handles `Escape` and backdrop click.
- `js/image-zones.js` and `js/convert.js` are byte-identical to git HEAD (test via `git diff --quiet -- js/image-zones.js js/convert.js` run externally, not in node test).

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/shell.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement JS hooks**

In `js/search.js`:
- Query `barTitle`, `barArtist`, `barCover`, `searchEmpty`.
- `syncActionBar()`: title from `songTitleInput.value.trim()` > selected result title > `"No track selected"`; artist from `artistNameInput.value.trim()` > `"Search a track or upload audio"`; cover src from visible `coverPreview` with non-empty `src`, else `selectedThumbnail`; if none, hide `barCover` and remove `src`; also handle `barCover.onerror` hiding broken image and falling back to placeholder styling (e.g. add `.is-empty` to `.bar-track` or hide img).
- Call `syncActionBar()` from `selectSearchResult` and attach `input` listeners to `songTitleInput` and `artistNameInput`. Wrap `onCustomArtChange` so custom cover/album changes also refresh bar.
- In `renderSearchResults` and empty/error states, toggle `searchEmpty.hidden` (hidden when status/results become active; shown on initial empty state, and re-shown when results list/hidden search returns to idle? At minimum hide when results render or status message shows; keep initial visible).
- Do not rename existing functions/globals used by `convert.js`.

Create `js/shell.js`:
- Select `form`, `toggle`, `sidebar`, `.sidebar-backdrop`. On toggle click: toggle `form.classList.toggle("sidebar-open")`, set `aria-expanded`, toggle backdrop `hidden`. Escape closes. Backdrop click closes. Selecting a search result closes drawer (use `searchResults` click delegation or a custom event) — keep simple.

- [ ] **Step 4: Run syntax and tests**

Run: `node --check js/search.js js/shell.js js/image-zones.js js/convert.js && node --test tests/shell.test.mjs`
Expected: PASS, no syntax errors.

- [ ] **Step 5: Commit**

```bash
git add index.html js/search.js js/shell.js tests/shell.test.mjs
git commit -m "feat(ui): sync action bar with selection and add mobile sidebar drawer"
```

---

### Task 5: Browser verification and docs

**Files:**
- Modify: `README.md` (remove "style.css not included" warning; document shell)

**Interfaces:**
- Consumes: completed shell.
- Produces: verified desktop/mobile render.

- [ ] **Step 1: Run static checks**

Run: `node --check js/search.js js/shell.js js/image-zones.js js/convert.js && node --test tests/shell.test.mjs && git diff --check`
Expected: all pass, no whitespace errors.

- [ ] **Step 2: Run browser smoke test**

Start `php -S 127.0.0.1:8010` from repo root (background). In Chromium (Playwright or available browser tooling), check:
- Desktop 1440x900: no horizontal overflow, sidebar + results + action bar visible, focus ring visible on Tab, search button triggers fetch (`/convert.php?action=search...`) and mock results can be injected via DOM or route interception to verify selected row + action bar title/artist/cover sync, custom title/artist typing updates bar.
- Mobile 390x844: no horizontal overflow, sidebar hidden, `#sidebar-toggle` opens drawer, Escape/backdrop closes, selecting a mock result closes drawer.
- Check `prefers-reduced-motion` not broken.

- [ ] **Step 3: Fix any visual/layout defects found** (within scope of spec), re-run checks in Step 1/2.

- [ ] **Step 4: Update README** to list `style.css`, `js/shell.js`, `tests/shell.test.mjs`, and that the UI has a Stay/Spotify shell. Keep feature descriptions accurate.

- [ ] **Step 5: Commit**

```bash
git add README.md index.html style.css js/ tests/shell.test.mjs
git commit -m "docs: update README for Stay shell UI"
```
