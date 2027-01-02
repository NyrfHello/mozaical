export type SearchSource = "youtube" | "itunes";
export type AudioFormat = "wav" | "flac" | "m4a";
export type ToastType = "info" | "success" | "error";

export interface SearchItem {
  source?: SearchSource;
  id?: string;
  url: string;
  raw_title?: string;
  title?: string;
  artist?: string;
  album?: string;
  year?: string;
  genre?: string;
  channel?: string;
  duration?: string;
  thumbnail?: string;
  preview_url?: string;
}

export interface SearchResponse {
  results?: SearchItem[];
  page?: number;
  has_more?: boolean;
  detail?: string;
}

export interface HistoryEntry {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: string;
  genre: string;
  format: string;
  filename: string;
  source: string;
  thumbnail: string;
  timestamp: string;
}

export interface SelectedTrack {
  url: string;
  title: string;
  artist: string;
  album: string;
  year: string;
  genre: string;
  thumbnail: string;
  source: string;
}
