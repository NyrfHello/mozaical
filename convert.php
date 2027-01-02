<?php
set_time_limit(300);

require_once __DIR__ . '/php/common.php';
require_once __DIR__ . '/php/metadata.php';
require_once __DIR__ . '/php/search.php';
require_once __DIR__ . '/php/media.php';

// 0. YouTube / iTunes Search (GET ?action=search&source=youtube|itunes&q=...&page=1)
if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($_GET['action'] ?? '') === 'search') {
    handleSearchRequest();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    header('Content-Type: application/json');
    echo json_encode(['detail' => 'Method not allowed']);
    exit;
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
    $origName      = $_FILES['audio_file']['name'];
    $detectedTitle = pathinfo($origName, PATHINFO_FILENAME);
    $ext           = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    $allowedExts   = ['wav', 'flac', 'm4a', 'mp3', 'ogg', 'opus', 'aac', 'webm', 'mp4', 'aiff', 'aif', 'wma'];
    $safeExt       = in_array($ext, $allowedExts, true) ? $ext : 'audio';
    $rawAudioPath  = "$jobDir/source.$safeExt";
    if (!move_uploaded_file($_FILES['audio_file']['tmp_name'], $rawAudioPath)) {
        cleanupDir($jobDir);
        sendError('Failed to save uploaded audio file.', 500);
    }
    if (!isAllowedAudioContainer($rawAudioPath)) {
        cleanupDir($jobDir);
        sendError('Unsupported or invalid audio file.');
    }
    logTerm("Loaded local audio: $origName");
} elseif ($link !== '') {
    $linkHost = strtolower(trim((string)(parse_url($link, PHP_URL_HOST) ?? ''), '[] .'));
    $allowedLinkHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'music.apple.com'];
    if (!isPublicHttpUrl($link) || !in_array($linkHost, $allowedLinkHosts, true)) {
        cleanupDir($jobDir);
        sendError('Invalid or disallowed input link. Provide a YouTube or Apple Music URL.');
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
    $skipThumb = $hasCustomArt || ($fallbackCoverUrl !== '' && isPublicHttpUrl($fallbackCoverUrl));
    $thumbFlag = $skipThumb ? '' : '--write-thumbnail ';

    $dlCmd = sprintf(
        'yt-dlp --ignore-config --no-playlist --no-warnings --use-extractors "youtube,youtube:search,YoutubeYtBe" --write-info-json %s-f "bestaudio/best" -o %s -- %s 2>&1',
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
$artistFinal = ($customArt !== '') ? $customArt : ($detectedArtist !== '' ? $detectedArtist : 'mozaical');
$albumFinal  = ($customAlbum !== '') ? $customAlbum : ($detectedAlbum !== '' ? $detectedAlbum : $titleFinal);

// 2. Prepare Cover / Album / Fallback Artwork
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
if (!$primaryArt && $fallbackCoverUrl !== '' && isPublicHttpUrl($fallbackCoverUrl)) {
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

$ffmpegCmd = buildFfmpegCommand($rawAudioPath, $primaryArt, $format, $titleFinal, $artistFinal, $albumFinal, $outputPath);
exec($ffmpegCmd, $ffOutput, $ffReturn);

if ($ffReturn !== 0 || !file_exists($outputPath)) {
    cleanupDir($jobDir);
    sendError("FFmpeg error: " . implode("\n", array_slice($ffOutput, -5)), 500);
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
