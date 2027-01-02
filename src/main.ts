import { initConvert } from "./convert.js";
import { initHistory } from "./history.js";
import { initImageZones } from "./image-zones.js";
import { initPreview } from "./preview.js";
import { initSearchHistory } from "./search-history.js";
import { initSearch } from "./search.js";
import { initShell } from "./shell.js";

let handleCustomArtChange = (): void => {};
let handleLocalAudioChange = (_file: File | null): void => {};
let addSearchHistory = (_query: string): void => {};
let hideSearchHistory = (): void => {};
let syncSearchClear = (): void => {};

const imageZones = initImageZones({
  onCustomArtChange: () => handleCustomArtChange(),
  onLocalAudioChange: (file) => handleLocalAudioChange(file),
});

initPreview();

const search = initSearch({
  clearAudioInput: () => imageZones.clearAudioInput(),
  onAddSearchHistory: (query) => addSearchHistory(query),
  onHideSearchHistory: () => hideSearchHistory(),
  onSyncSearchClear: () => syncSearchClear(),
});

handleCustomArtChange = search.handleCustomArtChange;
handleLocalAudioChange = search.handleLocalAudioChange;

const searchHistory = initSearchHistory(search.searchInput, search.runSearch);
addSearchHistory = searchHistory.addSearchHistory;
hideSearchHistory = searchHistory.hideSearchHistory;
syncSearchClear = searchHistory.syncSearchClear;

initConvert(search.getSelectedTrack);
initHistory();
initShell();
