-- Anonymous aggregate daily download counters only.
-- Intentionally stores NO song titles, artists, URLs, filenames, or IP addresses.
CREATE TABLE IF NOT EXISTS download_stats (
    downloaded_on TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('wav', 'flac', 'm4a')),
    source TEXT NOT NULL CHECK (source IN ('youtube', 'itunes', 'local')),
    count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
    PRIMARY KEY (downloaded_on, format, source)
);
