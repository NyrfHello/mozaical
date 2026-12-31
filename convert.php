<?php
set_time_limit(300);
header('Access-Control-Allow-Origin: *');

function logTerm($msg) {
    file_put_contents('php://stderr', "[LinkToMusic] $msg\n");
}

function sendError($msg, $code = 400) {
    logTerm("ERROR: $msg");
    http_response_code($code);
    header('Content-Type: application/json');
    echo json_encode(['detail' => $msg]);
    exit;
}

function isHttpUrl($url) {
    if (!is_string($url) || !filter_var($url, FILTER_VALIDATE_URL)) {
        return false;
    }
    $scheme = strtolower(parse_url($url, PHP_URL_SCHEME) ?? '');
    return in_array($scheme, ['http', 'https'], true);
}

function cleanChannelName($channel) {
    $channel = trim((string)$channel);
    $channel = preg_replace('/\s+[-–—]\s+Topic$/iu', '', $channel);
    return trim($channel);
}

function parseTrackMetadata($rawTitle, $channel = '', $metaTrack = '', $metaArtist = '') {
    $cleanChannel = cleanChannelName($channel);
    $trackVal  = trim((string)$metaTrack);
    $artistVal = trim((string)$metaArtist);

    if ($trackVal !== '') {
        return [
            'title'  => $trackVal,
            'artist' => $artistVal !== '' ? $artistVal : $cleanChannel,
        ];
    }

    $title = trim((string)$rawTitle);
    $noise = '(?:official(?:\s+(?:music|lyric|hd|4k|audio))?(?:\s+(?:video|audio|visualizer|mv|m\/v|track|release|clip|version))?|music\s+video|lyric(?:s)?(?:\s+video)?|visualizer|audio(?:\s+only)?|video|mv|m\/v|4k(?:\s+remaster(?:ed)?)?|hd|hq|remaster(?:ed)?|explicit|clean|full(?:\s+(?:song|audio|video))?|color\s+coded|sub\s+esp|eng\s+sub|cc|out\s+now)';

    $stripped = preg_replace('/\s*(?:\((?:' . $noise . ')\)|\[(?:' . $noise . ')\]|【(?:' . $noise . ')】)/iu', '', $title);
    $stripped = preg_replace('/\s*[|｜]\s*' . $noise . '\s*$/iu', '', $stripped);
    $stripped = preg_replace('/\s+[-–—]\s+' . $noise . '\s*$/iu', '', $stripped);
    $stripped = trim(preg_replace('/\s{2,}/u', ' ', $stripped), " \t\n\r\0\x0B|｜");

    $working = ($stripped !== '' && !preg_match('/\s+[-–—]$/u', $stripped)) ? $stripped : $title;
    $artist  = $artistVal;

    if (preg_match('/^(.+?)\s+[-–—]\s+(.+)$/u', $working, $m)) {
        $left  = trim($m[1]);
        $right = trim($m[2]);
        if ($left !== '' && $right !== '') {
            if ($artist === '') {
                $artist = $left;
            }
            $working = $right;
        }
    }

    if ($artist === '') {
        $artist = $cleanChannel;
    }

    return [
        'title'  => $working !== '' ? $working : $title,
        'artist' => $artist,
    ];
}

function pickBestThumbnail($item) {
    $bestUrl = '';
    $bestWidth = -1;
    if (!empty($item['thumbnails']) && is_array($item['thumbnails'])) {
        foreach ($item['thumbnails'] as $thumb) {
            if (!is_array($thumb)) continue;
            $url = $thumb['url'] ?? '';
            $w   = (int)($thumb['width'] ?? 0);
            if (isHttpUrl($url) && $w >= $bestWidth) {
                $bestUrl = $url;
                $bestWidth = $w;
            }
        }
    }
    if ($bestUrl === '' && !empty($item['id']) && preg_match('/^[A-Za-z0-9_-]{6,20}$/', $item['id'])) {
        $bestUrl = 'https://i.ytimg.com/vi/' . $item['id'] . '/hqdefault.jpg';
    }
    return $bestUrl;
}

function formatDurationMs($ms) {
    $sec = (int)floor(((int)$ms) / 1000);
    if ($sec <= 0) return '';
    $m = intdiv($sec, 60);
    $s = $sec % 60;
    return sprintf('%d:%02d', $m, $s);
}

function itunesApiGet($url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 3,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_USERAGENT      => 'LinkToMusic/1.0',
    ]);
    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err  = curl_error($ch);
    curl_close($ch);

    if ($body === false) {
        return ['ok' => false, 'code' => 502, 'error' => "iTunes request failed: $err"];
    }
    $data = json_decode($body, true);
    if ($code !== 200 || !is_array($data)) {
        return ['ok' => false, 'code' => $code >= 400 && $code < 600 ? $code : 502, 'error' => "iTunes API error (HTTP $code)."];
    }
    return ['ok' => true, 'data' => $data];
}

function mapItunesTrack($item) {
    if (!is_array($item)) return null;
    $id    = (string)($item['trackId'] ?? '');
    $title = trim((string)($item['trackName'] ?? ''));
    $url   = (string)($item['trackViewUrl'] ?? '');
    if (!isHttpUrl($url) || $title === '') return null;

    $artist = trim((string)($item['artistName'] ?? ''));
    $album  = trim((string)($item['collectionName'] ?? ''));
    $thumb  = (string)($item['artworkUrl100'] ?? '');
    if (isHttpUrl($thumb)) {
        $thumb = preg_replace('#/\d+x\d+bb\.(jpg|jpeg|png|webp)$#i', '/1000x1000bb.$1', $thumb);
    } else {
        $thumb = '';
    }

    return [
        'source'    => 'itunes',
        'id'        => $id,
        'url'       => $url,
        'raw_title' => $artist !== '' ? "$artist - $title" : $title,
        'title'     => $title,
        'artist'    => $artist,
        'album'     => $album,
        'channel'   => '',
        'duration'  => formatDurationMs($item['trackTimeMillis'] ?? 0),
        'thumbnail' => $thumb,
    ];
}

// 0. YouTube / iTunes Search (GET ?action=search&source=youtube|itunes&q=...&page=1)
if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($_GET['action'] ?? '') === 'search') {
    $source = strtolower(trim((string)($_GET['source'] ?? 'youtube')));
    if (!in_array($source, ['youtube', 'itunes'], true)) {
        sendError('Unsupported search source.', 400);
    }

    $query = trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', (string)($_GET['q'] ?? '')));
    if ($query === '') {
        sendError('Enter a search query.', 400);
    }
    $query    = mb_substr($query, 0, 200);
    $pageSize = 8;
    $maxPage  = $source === 'itunes' ? 25 : 10;
    $page     = max(1, min($maxPage, (int)($_GET['page'] ?? 1)));
    $offset   = ($page - 1) * $pageSize;

    if ($source === 'itunes') {
        $fetchLimit = 200;
        logTerm("Searching iTunes (page $page): $query");
        $apiRes = itunesApiGet('https://itunes.apple.com/search?entity=song&limit=' . $fetchLimit . '&term=' . urlencode($query));
        if (!$apiRes['ok']) {
            sendError($apiRes['error'], $apiRes['code']);
        }
        $all = [];
        foreach ($apiRes['data']['results'] ?? [] as $item) {
            $mapped = mapItunesTrack($item);
            if ($mapped !== null) {
                $all[] = $mapped;
            }
        }
        $hasMore = $page < $maxPage && count($all) > $offset + $pageSize;
        $results = array_slice($all, $offset, $pageSize);
        header('Content-Type: application/json');
        echo json_encode(['results' => $results, 'page' => $page, 'has_more' => $hasMore]);
        exit;
    }

    $startIdx = $offset + 1;
    $endIdx   = $offset + $pageSize + 1;
    logTerm("Searching YouTube (page $page): $query");

    $searchCmd = sprintf(
        'yt-dlp --ignore-config --no-warnings --flat-playlist --playlist-start %d --playlist-end %d --dump-json -- %s 2>&1',
        $startIdx,
        $endIdx,
        escapeshellarg('ytsearch' . $endIdx . ':' . $query)
    );
    exec($searchCmd, $searchOut, $searchRet);

    $results  = [];
    $rawCount = 0;
    foreach ($searchOut as $line) {
        $item = json_decode($line, true);
        if (!is_array($item)) continue;
        $rawCount++;

        $id  = (string)($item['id'] ?? '');
        $url = (string)($item['webpage_url'] ?? $item['url'] ?? '');
        if (!isHttpUrl($url) && $id !== '' && preg_match('/^[A-Za-z0-9_-]{6,20}$/', $id)) {
            $url = 'https://www.youtube.com/watch?v=' . $id;
        }
        if (!isHttpUrl($url)) continue;

        $rawTitle = (string)($item['title'] ?? '');
        $channel  = (string)($item['channel'] ?? $item['uploader'] ?? '');
        $parsed   = parseTrackMetadata($rawTitle, $channel);

        $results[] = [
            'source'    => 'youtube',
            'id'        => $id,
            'url'       => $url,
            'raw_title' => $rawTitle,
            'title'     => $parsed['title'],
            'artist'    => $parsed['artist'],
            'album'     => '',
            'channel'   => cleanChannelName($channel),
            'duration'  => (string)($item['duration_string'] ?? ''),
            'thumbnail' => pickBestThumbnail($item),
        ];
    }

    if ($searchRet !== 0 && empty($results)) {
        sendError('YouTube search failed: ' . implode(' | ', array_slice($searchOut, -3)), 500);
    }

    $hasMore = $page < $maxPage && $rawCount > $pageSize;
    $results = array_slice($results, 0, $pageSize);

    header('Content-Type: application/json');
    echo json_encode(['results' => $results, 'page' => $page, 'has_more' => $hasMore]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    header('Content-Type: application/json');
    echo json_encode(['detail' => 'Method not allowed']);
    exit;
}

function cleanupDir($dir) {
    if (!is_dir($dir)) return;
    foreach (scandir($dir) as $item) {
        if ($item === '.' || $item === '..') continue;
        $path = "$dir/$item";
        is_dir($path) ? cleanupDir($path) : @unlink($path);
    }
    @rmdir($dir);
}

$link             = trim($_POST['link'] ?? '');
$customSong       = trim($_POST['song_title'] ?? '');
$customArt        = trim($_POST['artist_name'] ?? '');
$customAlbum      = trim($_POST['album_name'] ?? '');
$format           = $_POST['audio_format'] ?? 'flac';
$coverUrl         = trim($_POST['cover_url'] ?? '');
$albumUrl         = trim($_POST['album_url'] ?? '');
$fallbackCoverUrl = trim($_POST['fallback_cover_url'] ?? '');

if (!in_array($format, ['wav', 'flac', 'm4a'], true)) {
    sendError('Unsupported audio format.');
}

$jobId  = uniqid('job_', true);
$jobDir = __DIR__ . '/temp_downloads/' . $jobId;
if (!mkdir($jobDir, 0777, true)) {
    sendError('Failed to create temporary folder.', 500);
}

$rawAudioPath   = '';
$detectedTitle  = 'downloaded_audio';
$detectedArtist = '';
$detectedAlbum  = '';
$fallbackThumb  = '';

$hasCustomArt = (!empty($_FILES['cover_file']['tmp_name']) && $_FILES['cover_file']['error'] === UPLOAD_ERR_OK)
    || $coverUrl !== ''
    || (!empty($_FILES['album_file']['tmp_name']) && $_FILES['album_file']['error'] === UPLOAD_ERR_OK)
    || $albumUrl !== '';

// 1. Get Source Audio (Uploaded File OR Link via single-pass yt-dlp)
if (!empty($_FILES['audio_file']['tmp_name']) && $_FILES['audio_file']['error'] === UPLOAD_ERR_OK) {
    $origName = $_FILES['audio_file']['name'];
    $detectedTitle = pathinfo($origName, PATHINFO_FILENAME);
    $ext   = pathinfo($origName, PATHINFO_EXTENSION);
    $rawAudioPath = "$jobDir/source.$ext";
    move_uploaded_file($_FILES['audio_file']['tmp_name'], $rawAudioPath);
    logTerm("Loaded local audio: $origName");
} elseif ($link !== '') {
    if (!isHttpUrl($link)) {
        cleanupDir($jobDir);
        sendError('Invalid input link. Provide an http:// or https:// URL.');
    }

    $ytTarget = $link;
    $isAppleTrack = preg_match('#^https?://music\.apple\.com/#i', $link) === 1;
    if ($isAppleTrack) {
        if ($customSong === '' || $customArt === '' || $customAlbum === '' || (!$hasCustomArt && $fallbackCoverUrl === '')) {
            $trackId = '';
            $qStr = parse_url($link, PHP_URL_QUERY) ?? '';
            parse_str($qStr, $qParams);
            if (!empty($qParams['i']) && preg_match('/^\d+$/', (string)$qParams['i'])) {
                $trackId = (string)$qParams['i'];
            } elseif (preg_match('#/song/[^/]+/(\d+)#', (string)(parse_url($link, PHP_URL_PATH) ?? ''), $idMatch)) {
                $trackId = $idMatch[1];
            }
            if ($trackId !== '') {
                $lookupRes = itunesApiGet('https://itunes.apple.com/lookup?id=' . $trackId);
                if ($lookupRes['ok'] && !empty($lookupRes['data']['results'][0])) {
                    $itMapped = mapItunesTrack($lookupRes['data']['results'][0]);
                    if ($itMapped !== null) {
                        if ($customSong === '') $customSong = $itMapped['title'];
                        if ($customArt === '') $customArt = $itMapped['artist'];
                        if ($customAlbum === '') $customAlbum = $itMapped['album'];
                        if (!$hasCustomArt && $fallbackCoverUrl === '') $fallbackCoverUrl = $itMapped['thumbnail'];
                    }
                }
            }
        }
        if ($customSong === '') {
            cleanupDir($jobDir);
            sendError('Could not resolve this Apple Music link. Pick it from iTunes search or enter a song title.');
        }
        $ytQuery  = trim(($customArt !== '' ? $customArt . ' - ' : '') . $customSong);
        $ytTarget = 'ytsearch1:' . $ytQuery;
        logTerm("Resolving iTunes track on YouTube: $ytTarget");
    } else {
        logTerm("Downloading audio via yt-dlp: $link");
    }

    $outTmpl   = "$jobDir/source.%(ext)s";
    $skipThumb = $hasCustomArt || ($fallbackCoverUrl !== '' && isHttpUrl($fallbackCoverUrl));
    $thumbFlag = $skipThumb ? '' : '--write-thumbnail ';

    $dlCmd = sprintf(
        'yt-dlp --ignore-config --no-playlist --no-warnings --write-info-json %s-f "bestaudio/best" -o %s -- %s 2>&1',
        $thumbFlag,
        escapeshellarg($outTmpl),
        escapeshellarg($ytTarget)
    );
    exec($dlCmd, $dlOutput, $dlReturn);

    $infoFile = "$jobDir/source.info.json";
    if (file_exists($infoFile)) {
        $info = json_decode(file_get_contents($infoFile), true);
        if (is_array($info)) {
            $metaArtist = is_string($info['artist'] ?? null) ? $info['artist'] : '';
            if ($metaArtist === '' && !empty($info['artists']) && is_array($info['artists']) && is_string($info['artists'][0] ?? null)) {
                $metaArtist = $info['artists'][0];
            }
            $parsed = parseTrackMetadata(
                is_string($info['title'] ?? null) ? $info['title'] : '',
                is_string($info['channel'] ?? null) ? $info['channel'] : (is_string($info['uploader'] ?? null) ? $info['uploader'] : ''),
                is_string($info['track'] ?? null) ? $info['track'] : '',
                $metaArtist
            );
            if ($parsed['title'] !== '') {
                $detectedTitle = $parsed['title'];
            }
            $detectedArtist = $parsed['artist'];
            if (is_string($info['album'] ?? null)) {
                $detectedAlbum = trim($info['album']);
            }
        }
        @unlink($infoFile);
    }

    $nonAudioExts = ['json', 'txt', 'jpg', 'jpeg', 'png', 'webp', 'avif', 'part', 'ytdl'];
    $thumbExts    = ['jpg', 'jpeg', 'png', 'webp', 'avif'];
    $audioMatches = [];
    foreach (glob("$jobDir/source.*") as $file) {
        $fileExt = strtolower(pathinfo($file, PATHINFO_EXTENSION));
        if (!$hasCustomArt && $fallbackThumb === '' && in_array($fileExt, $thumbExts, true)) {
            $fallbackThumb = $file;
        }
        if (!in_array($fileExt, $nonAudioExts, true)) {
            $audioMatches[] = $file;
        }
    }

    if ($dlReturn !== 0 || empty($audioMatches)) {
        cleanupDir($jobDir);
        sendError("Failed to download link: " . implode(" | ", array_slice($dlOutput, -3)), 500);
    }
    $rawAudioPath = $audioMatches[0];
    logTerm("Downloaded audio: $rawAudioPath (Title: $detectedTitle | Artist: $detectedArtist)");
} else {
    cleanupDir($jobDir);
    sendError('Provide an input link or select a local audio file.');
}

// Final metadata decisions (Prioritize user text inputs)
$titleFinal  = ($customSong !== '') ? $customSong : $detectedTitle;
$artistFinal = ($customArt !== '') ? $customArt : ($detectedArtist !== '' ? $detectedArtist : 'LinkToMusic');
$albumFinal  = ($customAlbum !== '') ? $customAlbum : ($detectedAlbum !== '' ? $detectedAlbum : $titleFinal);

// 2. Download/Save & Auto-Resize Image to 1024x1024 minimum
function fetchUrlBytes($url) {
    $parsed  = parse_url($url);
    $referer = isset($parsed['scheme'], $parsed['host'])
        ? $parsed['scheme'] . '://' . $parsed['host'] . '/'
        : $url;

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 5,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
        CURLOPT_REFERER        => $referer,
        CURLOPT_HTTPHEADER     => [
            'Accept: image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            'Accept-Language: en-US,en;q=0.9',
        ],
    ]);
    $data = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($code === 200 && $data !== false && strlen($data) > 100) {
        return $data;
    }
    return false;
}

function normalizeImageToPng($rawPath, $cleanPath, $name, $cropSquare = false) {
    $imgInfo = @getimagesize($rawPath);
    if (!file_exists($rawPath) || filesize($rawPath) === 0 || (!$cropSquare && $imgInfo === false)) {
        return [
            'ok'    => false,
            'error' => "The site hosting your $name image blocked direct server downloads. Right-click the image in your browser, click 'Copy Image', and press Ctrl+V inside the image link box!"
        ];
    }

    if ($cropSquare) {
        $dims = $imgInfo ? "{$imgInfo[0]}x{$imgInfo[1]}" : 'unknown';
        logTerm("Center-cropping $name ($dims) to 1024x1024 square...");
        $scaleFilter = "crop='min(iw,ih)':'min(iw,ih)',scale=1024:1024:flags=lanczos";
    } else {
        $width  = $imgInfo[0];
        $height = $imgInfo[1];
        if ($width < 1024 || $height < 1024) {
            logTerm("Image is too small ({$width}x{$height}). Auto-resizing to 1024x1024...");
            $scaleFilter = "scale=1024:1024:flags=lanczos";
        } else {
            logTerm("Image size is {$width}x{$height}. Keeping high resolution.");
            $scaleFilter = "scale='min(1200,iw)':'min(1200,ih)':force_original_aspect_ratio=decrease:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2";
        }
    }

    $normCmd = sprintf(
        'ffmpeg -y -i %s -vf "%s,format=rgb24" -frames:v 1 -c:v png %s 2>&1',
        escapeshellarg($rawPath),
        $scaleFilter,
        escapeshellarg($cleanPath)
    );
    exec($normCmd, $normOut, $normRet);

    if ($normRet !== 0 || !file_exists($cleanPath) || filesize($cleanPath) === 0) {
        return [
            'ok'    => false,
            'error' => "Failed to process $name image: " . implode(" | ", array_slice($normOut, -3))
        ];
    }

    logTerm("Prepared artwork for $name.");
    return ['ok' => true, 'path' => $cleanPath];
}

function prepareArtwork($jobDir, $name, $fileKey, $url) {
    $rawPath   = "$jobDir/{$name}_raw";
    $cleanPath = "$jobDir/{$name}_clean.png";
    $hasInput  = false;

    if (!empty($_FILES[$fileKey]['tmp_name']) && $_FILES[$fileKey]['error'] === UPLOAD_ERR_OK) {
        $hasInput = true;
        move_uploaded_file($_FILES[$fileKey]['tmp_name'], $rawPath);
    } elseif ($url !== '') {
        $hasInput = true;
        if (!isHttpUrl($url)) {
            return ['ok' => false, 'error' => "Invalid $name image URL."];
        }
        logTerm("Downloading $name image: $url");
        $data = fetchUrlBytes($url);
        if ($data !== false) {
            file_put_contents($rawPath, $data);

            if (@getimagesize($rawPath) === false) {
                $html = file_get_contents($rawPath);
                if (preg_match('/<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\']([^"\']+)["\']/i', $html, $m) ||
                    preg_match('/<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\']/i', $html, $m)) {
                    $ogUrl = html_entity_decode($m[1]);
                    if (isHttpUrl($ogUrl)) {
                        logTerm("Extracted direct image from webpage: $ogUrl");
                        $ogData = fetchUrlBytes($ogUrl);
                        if ($ogData !== false) {
                            file_put_contents($rawPath, $ogData);
                        }
                    }
                }
            }
        }
    }

    if (!$hasInput) {
        return ['ok' => true, 'path' => null];
    }

    return normalizeImageToPng($rawPath, $cleanPath, $name, false);
}

$coverRes = prepareArtwork($jobDir, 'cover', 'cover_file', $coverUrl);
if (!$coverRes['ok']) {
    cleanupDir($jobDir);
    sendError($coverRes['error'], 400);
}

$albumRes = prepareArtwork($jobDir, 'album', 'album_file', $albumUrl);
if (!$albumRes['ok']) {
    cleanupDir($jobDir);
    sendError($albumRes['error'], 400);
}

$primaryArt = $coverRes['path'] ?: $albumRes['path'];
if (!$primaryArt && $fallbackCoverUrl !== '' && isHttpUrl($fallbackCoverUrl)) {
    logTerm("Downloading fallback cover image: $fallbackCoverUrl");
    $fbData = fetchUrlBytes($fallbackCoverUrl);
    if ($fbData !== false) {
        $fbRaw = "$jobDir/fallback_cover_raw";
        file_put_contents($fbRaw, $fbData);
        $fbRes = normalizeImageToPng($fbRaw, "$jobDir/fallback_cover_clean.png", 'iTunes cover', true);
        if ($fbRes['ok']) {
            $primaryArt = $fbRes['path'];
        } else {
            logTerm("WARN: " . $fbRes['error']);
        }
    } else {
        logTerm("WARN: Failed to download fallback cover image.");
    }
}
if (!$primaryArt && $fallbackThumb !== '') {
    $thumbRes = normalizeImageToPng($fallbackThumb, "$jobDir/thumb_clean.png", 'thumbnail', true);
    if ($thumbRes['ok']) {
        $primaryArt = $thumbRes['path'];
    } else {
        logTerm("WARN: " . $thumbRes['error']);
    }
}

// 3. Convert to WAV / FLAC / M4A & Embed Custom Metadata
$safeTitleFilename = preg_replace('/[^\w\s\-\.\(\)\[\]]/u', '', $titleFinal);
$safeTitleFilename = trim($safeTitleFilename) ?: 'audio';
$outputFilename    = "$safeTitleFilename.$format";
$outputPath        = "$jobDir/$outputFilename";

if ($primaryArt) {
    logTerm("Converting to .$format WITH custom metadata & cover art...");
    if ($format === 'flac') {
        $ffmpegCmd = sprintf(
            'ffmpeg -y -i %s -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a flac -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s %s 2>&1',
            escapeshellarg($rawAudioPath),
            escapeshellarg($primaryArt),
            escapeshellarg($titleFinal),
            escapeshellarg($artistFinal),
            escapeshellarg($albumFinal),
            escapeshellarg($outputPath)
        );
    } elseif ($format === 'm4a') {
        $ffmpegCmd = sprintf(
            'ffmpeg -y -i %s -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a aac -b:a 256k -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s -movflags +faststart %s 2>&1',
            escapeshellarg($rawAudioPath),
            escapeshellarg($primaryArt),
            escapeshellarg($titleFinal),
            escapeshellarg($artistFinal),
            escapeshellarg($albumFinal),
            escapeshellarg($outputPath)
        );
    } else {
        $ffmpegCmd = sprintf(
            'ffmpeg -y -i %s -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a pcm_s16le -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s -id3v2_version 3 -write_id3v2 1 %s 2>&1',
            escapeshellarg($rawAudioPath),
            escapeshellarg($primaryArt),
            escapeshellarg($titleFinal),
            escapeshellarg($artistFinal),
            escapeshellarg($albumFinal),
            escapeshellarg($outputPath)
        );
    }
} else {
    logTerm("Converting to .$format (audio + metadata only)...");
    if ($format === 'wav') {
        $audioCodec = '-vn -c:a pcm_s16le';
    } elseif ($format === 'flac') {
        $audioCodec = '-vn -c:a flac';
    } else {
        $audioCodec = '-vn -c:a aac -b:a 256k -movflags +faststart';
    }
    $ffmpegCmd = sprintf(
        'ffmpeg -y -i %s -map_metadata -1 %s -metadata title=%s -metadata artist=%s -metadata album=%s %s 2>&1',
        escapeshellarg($rawAudioPath),
        $audioCodec,
        escapeshellarg($titleFinal),
        escapeshellarg($artistFinal),
        escapeshellarg($albumFinal),
        escapeshellarg($outputPath)
    );
}

exec($ffmpegCmd, $ffOutput, $ffReturn);

if ($ffReturn !== 0 || !file_exists($outputPath)) {
    cleanupDir($jobDir);
    sendError("FFmpeg error: " . implode("\n", array_slice($ffOutput, -5)), 500);
}

// Automatically clear local VLC art cache on Linux
$homeDir = getenv('HOME') ?: (posix_getpwuid(posix_geteuid())['dir'] ?? '');
if ($homeDir && is_dir("$homeDir/.cache/vlc/art")) {
    cleanupDir("$homeDir/.cache/vlc/art");
    logTerm("Cleared local VLC art cache.");
}

logTerm("Success! Streaming $outputFilename to browser.");

// 4. Send File to Browser
$safeAscii = preg_replace('/[^\x20-\x7E]/', '_', $outputFilename);
$utf8Name  = rawurlencode($outputFilename);

header('Content-Description: File Transfer');
header('Content-Type: application/octet-stream');
header('Content-Disposition: attachment; filename="' . addslashes($safeAscii) . '"; filename*=UTF-8\'\'' . $utf8Name);
header('Content-Length: ' . filesize($outputPath));
header('Cache-Control: no-cache');
flush();

readfile($outputPath);
cleanupDir($jobDir);
exit;
