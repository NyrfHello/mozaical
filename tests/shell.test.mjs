import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("legacy element IDs preserved for existing JS", () => {
  const ids = [
    "music-form", "yt-search-input", "search-btn", "src-youtube", "src-itunes",
    "search-status", "search-results", "search-pagination", "search-prev-btn",
    "search-page-info", "search-next-btn", "album-name", "music-link",
    "song-title", "artist-name", "cover-url", "cover-file", "cover-drop",
    "cover-preview", "cover-status", "album-url", "album-file", "album-drop",
    "album-preview", "fmt-wav", "fmt-flac", "fmt-m4a", "audio-file",
    "audio-filename", "process-btn",
  ];
  for (const id of ids) {
    assert.match(html, new RegExp(`id="${id}"`), `missing id="${id}"`);
  }
});

test("new shell element IDs exist", () => {
  for (const id of ["sidebar-toggle", "bar-cover", "bar-title", "bar-artist", "search-empty"]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing id="${id}"`);
  }
});

test("download history lives inside the left metadata sidebar", () => {
  for (const id of ["history-section", "history-list", "history-empty", "history-clear"]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing id="${id}"`);
  }
  const sidebarStart = html.indexOf('id="metadata-sidebar"');
  const sidebarEnd = html.indexOf("</aside>", sidebarStart);
  assert.ok(sidebarStart !== -1 && sidebarEnd > sidebarStart, "metadata sidebar must exist");
  const sidebarHtml = html.slice(sidebarStart, sidebarEnd);
  for (const id of ["history-section", "history-list", "history-empty", "history-clear", "sidebar-collapse", "rail-metadata", "rail-history"]) {
    assert.match(sidebarHtml, new RegExp(`id="${id}"`), `#${id} must be inside the left sidebar`);
  }
  assert.doesNotMatch(html, /id="history-toggle"|id="history-backdrop"|class="history-sidebar"/);
});

test("form wraps the shell and carries structural classes", () => {
  assert.match(html, /<form[^>]*id="music-form"[^>]*class="[^"]*app-shell/);
  for (const cls of ["sidebar", "topbar", "results-area", "action-bar", "empty-state", "bar-track"]) {
    assert.match(html, new RegExp(`class="[^"]*\\b${cls}\\b`), `missing .${cls}`);
  }
  const formStart = html.indexOf('<form');
  const formEnd = html.indexOf("</form>");
  assert.ok(formStart !== -1 && formEnd > formStart, "form must exist and be closed");
  const formHtml = html.slice(formStart, formEnd);
  for (const id of ["yt-search-input", "song-title", "artist-name", "cover-url", "album-url", "fmt-wav", "audio-file", "process-btn"]) {
    assert.match(formHtml, new RegExp(`id="${id}"`), `#${id} must be inside the form`);
  }
});

test("form field names preserved", () => {
  const names = [
    "search_source", "song_title", "artist_name", "cover_url", "cover_file",
    "album_url", "album_file", "format", "audio_file", "link", "album_name",
  ];
  for (const name of names) {
    assert.match(html, new RegExp(`name="${name}"`), `missing name="${name}"`);
  }
});

test("scripts are wired via ES module entrypoint", () => {
  assert.match(html, /<script\s+type="module"\s+src="js\/main\.js/);
  const mainJs = readFileSync(new URL("../js/main.js", import.meta.url), "utf8");
  for (const mod of ["./image-zones.js", "./preview.js", "./search.js", "./search-history.js", "./convert.js", "./history.js", "./shell.js"]) {
    assert.ok(mainJs.includes(mod), `js/main.js must import ${mod}`);
  }
});

test("old placeholder copy removed", () => {
  assert.doesNotMatch(html, /yo please i need frontend help/);
  assert.doesNotMatch(html, /ambient-bg|glass-container/);
});

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

test("style.css defines the Stay design tokens", () => {
  const tokens = {
    "--bg": "#000",
    "--panel": "#121212",
    "--surface": "#1f1f1f",
    "--hover": "#2a2a2a",
    "--ink": "#fff",
    "--ink-2": "#b3b3b3",
    "--ink-3": "#a7a7a7",
    "--accent": "#ff4d2e",
    "--radius": "8px",
    "--sidebar-w": "300px",
    "--sidebar-collapsed-w": "72px",
    "--action-h": "84px",
  };
  for (const [name, value] of Object.entries(tokens)) {
    assert.match(css, new RegExp(`${name}:\\s*${value}\\b`, "i"), `missing ${name}: ${value}`);
  }
});

test("style.css keeps focus visible and flat surfaces", () => {
  assert.match(css, /:focus-visible/);
  assert.match(css, /outline:\s*2px solid var\(--accent\)/);
  assert.doesNotMatch(css, /linear-gradient|radial-gradient|backdrop-filter/);
});

test("style.css respects reduced motion", () => {
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("style.css adds mobile drawer and compact breakpoints", () => {
  assert.match(css, /@media\s*\(max-width:\s*900px\)/);
  assert.match(css, /@media\s*\(max-width:\s*720px\)/);
  assert.match(css, /\.app-shell\.sidebar-open/);
  assert.match(css, /\.sidebar-backdrop/);
  assert.match(css, /translateX\(-100%\)/);
  assert.match(css, /translateX\(0/);
});

test("style.css puts history in the left sidebar and adds a collapsed rail", () => {
  assert.match(css, /\.download-history/);
  assert.match(css, /grid-template-columns:\s*var\(--sidebar-w\)\s+minmax\(0,\s*1fr\)/);
  assert.match(css, /@media\s*\(min-width:\s*901px\)/);
  assert.match(css, /\.app-shell\.sidebar-collapsed/);
  assert.match(css, /grid-template-columns:\s*var\(--sidebar-collapsed-w\)\s+minmax\(0,\s*1fr\)/);
  assert.match(css, /\.sidebar-rail/);
  assert.doesNotMatch(css, /\.history-sidebar|\.history-backdrop|\.history-open/);
  assert.match(css, /\.history-meta\s+strong[\s\S]*text-overflow:\s*ellipsis/);
});

const previewJs = readFileSync(new URL("../js/preview.js", import.meta.url), "utf8");
const searchJs = readFileSync(new URL("../js/search.js", import.meta.url), "utf8");
const searchHistoryJs = readFileSync(new URL("../js/search-history.js", import.meta.url), "utf8");
const shellJs = readFileSync(new URL("../js/shell.js", import.meta.url), "utf8");
const historyJs = readFileSync(new URL("../js/history.js", import.meta.url), "utf8");
const convertJs = readFileSync(new URL("../js/convert.js", import.meta.url), "utf8");

test("search.js syncs the action bar with selection and typed metadata", () => {
  for (const id of ["bar-title", "bar-artist", "bar-cover", "search-empty"]) {
    assert.ok(searchJs.includes(id), `search.js must reference #${id}`);
  }
  assert.match(searchJs, /syncActionBar\s*=\s*\(\)\s*=>/);
  const selectBody = searchJs.slice(searchJs.indexOf("selectSearchResult ="), searchJs.indexOf("renderSearchResults ="));
  assert.match(selectBody, /syncActionBar\s*\(\)/);
  assert.match(searchJs, /songTitleInput\.addEventListener\(\s*["']input["']/);
  assert.match(searchJs, /artistNameInput\.addEventListener\(\s*["']input["']/);
  assert.match(searchJs, /searchEmpty\.hidden\s*=/);
  assert.match(searchJs, /failedCoverSrc/);
});

test("shell.js wires the mobile sidebar drawer", () => {
  assert.match(shellJs, /sidebar-open/);
  assert.match(shellJs, /aria-expanded/);
  assert.match(shellJs, /Escape/);
  assert.match(shellJs, /sidebar-backdrop/);
  assert.match(shellJs, /sidebar-toggle/);
  assert.match(shellJs, /metadata-sidebar/);
  assert.match(shellJs, /\.focus\s*\(/);
});

test("shell.js wires the collapsible sidebar rail", () => {
  for (const token of ["sidebar-collapsed", "sidebar-collapse", "rail-metadata", "rail-history", "sidebarCollapsed", "metadata-options", "history-section"]) {
    assert.ok(shellJs.includes(token), `shell.js must reference ${token}`);
  }
  assert.match(shellJs, /localStorage/);
  assert.match(shellJs, /scrollIntoView/);
});

test("convert.js announces successful downloads for history", () => {
  assert.match(convertJs, /mozaical:download/);
  assert.match(convertJs, /CustomEvent/);
  const dispatchIndex = convertJs.indexOf("mozaical:download");
  const successIndex = convertJs.indexOf("Downloaded!");
  assert.ok(dispatchIndex !== -1 && dispatchIndex < successIndex, "download event must fire before success state");
});

test("history.js persists and renders download history safely", () => {
  assert.match(historyJs, /mozaical\.downloadHistory\.v1/);
  assert.match(historyJs, /localStorage/);
  assert.match(historyJs, /mozaical:download/);
  assert.match(historyJs, /history-section/);
  assert.match(historyJs, /history-list/);
  assert.match(historyJs, /history-empty/);
  assert.match(historyJs, /history-clear/);
  assert.match(historyJs, /MAX_ENTRIES/);
  assert.match(historyJs, /DEFAULT_VISIBLE/);
  assert.match(historyJs, /history-more/);
  assert.match(historyJs, /history-remove-btn/);
  assert.match(historyJs, /textContent/);
  assert.doesNotMatch(historyJs, /innerHTML/);
});

const imageZonesJs = readFileSync(new URL("../js/image-zones.js", import.meta.url), "utf8");

test("local audio upload clears stale search selection", () => {
  assert.match(imageZonesJs, /clearAudioInput/);
  assert.match(imageZonesJs, /callbacks\.onLocalAudioChange\s*\(/);
  assert.match(searchJs, /clearSearchSelection\s*=\s*\(\)\s*=>/);
  assert.match(searchJs, /handleLocalAudioChange\s*=/);
  assert.match(convertJs, /formData\.append\(\s*["']link["']\s*,\s*audioFile\s*\?\s*["']["']\s*:\s*link\s*\)/);
  assert.match(convertJs, /if\s*\(\s*albumName\s*\)/);
  assert.match(convertJs, /if\s*\(\s*!audioFile\s*&&\s*selected\.source\s*===\s*["']itunes["']/);
  const selectBody = searchJs.slice(searchJs.indexOf("selectSearchResult ="), searchJs.indexOf("renderSearchResults ="));
  assert.match(selectBody, /callbacks\.clearAudioInput\s*\(\)/);
});

test("search history dropdown is wired safely under the search bar", () => {
  assert.match(html, /id="search-history-list"/);
  assert.match(html, /class="search-input-wrap"/);
  assert.match(css, /\.search-history-dropdown/);
  assert.match(css, /\.search-history-remove/);
  assert.match(searchHistoryJs, /mozaical\.searchHistory\.v1/);
  assert.match(searchHistoryJs, /localStorage/);
  assert.match(searchHistoryJs, /addSearchHistory/);
  assert.match(searchHistoryJs, /removeSearchHistory/);
  assert.match(searchHistoryJs, /textContent/);
  assert.doesNotMatch(searchHistoryJs, /innerHTML/);
});

const lightCss = readFileSync(new URL("../style-light.css", import.meta.url), "utf8");

test("style-light.css defines light theme overrides without gradients", () => {
  assert.match(lightCss, /color-scheme:\s*light/);
  assert.match(lightCss, /--accent:\s*#d9381e\b/i);
  for (const token of ["--bg", "--panel", "--surface", "--hover", "--ink", "--ink-2", "--ink-3", "--accent", "--accent-ink", "--accent-hover", "--backdrop"]) {
    assert.match(lightCss, new RegExp(`${token}:`), `missing ${token} in style-light.css`);
  }
  assert.doesNotMatch(lightCss, /linear-gradient|radial-gradient|backdrop-filter/);
});

test("dark/light theme toggle is wired to style-light.css and localStorage", () => {
  assert.match(html, /id="theme-light"[^>]*href="style-light\.css/);
  assert.match(html, /id="theme-toggle"/);
  assert.match(html, /mozaical\.theme/);
  assert.match(css, /\.icon-btn\.theme-toggle/);
  assert.match(shellJs, /mozaical\.theme/);
  assert.match(shellJs, /theme-toggle/);
  assert.match(shellJs, /theme-light/);
  assert.match(shellJs, /aria-pressed/);
});

test("mozaical logo and favicon SVGs are wired", () => {
  assert.match(html, /rel="icon"[^>]*href="favicon\.svg/);
  assert.match(html, /class="brand-logo"/);
  const favicon = readFileSync(new URL("../favicon.svg", import.meta.url), "utf8");
  const logo = readFileSync(new URL("../logo.svg", import.meta.url), "utf8");
  assert.match(favicon, /<svg[^>]*viewBox="0 0 32 32"/);
  assert.match(logo, /<svg[^>]*viewBox="0 0 32 32"/);
});

const convertPhp = readFileSync(new URL("../convert.php", import.meta.url), "utf8");
const searchPhp = readFileSync(new URL("../php/search.php", import.meta.url), "utf8");

test("QoL controls, metadata fields, toasts, cancel, prefs, preview, and shortcuts are wired", () => {
  for (const id of ["track-year", "track-genre", "cover-clear", "album-clear", "audio-clear", "search-clear", "cancel-btn", "output-filename-preview", "toast-region"]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing id="${id}"`);
  }
  assert.match(html, /name="year"/);
  assert.match(html, /name="genre"/);
  assert.match(convertPhp, /register_shutdown_function/);
  assert.match(searchPhp, /preview_url/);
  assert.match(searchPhp, /'year'/);
  assert.match(searchPhp, /'genre'/);
  assert.match(convertJs, /AbortController/);
  assert.match(convertJs, /showToast/);
  assert.doesNotMatch(convertJs, /\balert\s*\(/);
  assert.match(convertJs, /mozaical\.format/);
  assert.match(searchJs, /mozaical\.searchSource/);
  assert.match(searchJs, /preview-play-btn/);
  assert.match(previewJs, /stopPreviewAudio/);
  assert.match(previewJs, /togglePreviewAudio/);
  assert.doesNotMatch(previewJs, /innerHTML/);
  assert.match(searchHistoryJs, /ArrowDown/);
  assert.match(searchJs, /mozaical:history-select/);
  assert.match(historyJs, /mozaical:history-select/);
  assert.match(historyJs, /history-load-btn/);
  for (const name of ["types.ts", "toast.ts", "image-zones.ts", "preview.ts", "search.ts", "search-history.ts", "convert.ts", "history.ts", "shell.ts", "main.ts"]) {
    const tsSrc = readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
    assert.doesNotMatch(tsSrc, /@ts-ignore|@ts-expect-error|:\s*any\b/, `unsafe TS escape in src/${name}`);
  }
});
