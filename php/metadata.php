<?php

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
