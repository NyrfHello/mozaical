<?php

function itunesApiGet($url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 3,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_USERAGENT      => 'mozaical/1.0',
    ]);
    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err  = curl_error($ch);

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
    $genre  = trim((string)($item['primaryGenreName'] ?? ''));
    $year   = '';
    if (preg_match('/^(\d{4})/', (string)($item['releaseDate'] ?? ''), $ym)) {
        $year = $ym[1];
    }
    $previewUrl = (string)($item['previewUrl'] ?? '');
    if (!isHttpUrl($previewUrl)) {
        $previewUrl = '';
    }
    $thumb  = (string)($item['artworkUrl100'] ?? '');
    if (isHttpUrl($thumb)) {
        $thumb = preg_replace('#/\d+x\d+bb\.(jpg|jpeg|png|webp)$#i', '/1000x1000bb.$1', $thumb);
    } else {
        $thumb = '';
    }

    return [
        'source'      => 'itunes',
        'id'          => $id,
        'url'         => $url,
        'raw_title'   => $artist !== '' ? "$artist - $title" : $title,
        'title'       => $title,
        'artist'      => $artist,
        'album'       => $album,
        'year'        => $year,
        'genre'       => $genre,
        'channel'     => '',
        'duration'    => formatDurationMs($item['trackTimeMillis'] ?? 0),
        'thumbnail'   => $thumb,
        'preview_url' => $previewUrl,
    ];
}

function handleSearchRequest() {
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

    $ytHelper = dirname(__DIR__) . '/scripts/yt_helper.py';
    $res = runCommandCapture([
        'python3',
        $ytHelper,
        'search',
        '--query=' . $query,
        '--start=' . $startIdx,
        '--end=' . $endIdx,
    ]);
    $payload = json_decode($res['stdout'], true);

    if ($res['code'] !== 0 || !is_array($payload) || !isset($payload['results']) || !is_array($payload['results'])) {
        $errJson = json_decode($res['stderr'], true);
        $errMsg = is_array($errJson) && is_string($errJson['error'] ?? null)
            ? $errJson['error']
            : trim($res['stderr'] ?: $res['stdout']);
        sendError('YouTube search failed: ' . ($errMsg ?: 'Unknown error.'), 500);
    }

    $results  = [];
    $rawCount = (int)($payload['raw_count'] ?? count($payload['results']));
    foreach ($payload['results'] as $item) {
        if (!is_array($item)) continue;
        $id  = (string)($item['id'] ?? '');
        $url = (string)($item['url'] ?? '');
        if (!isHttpUrl($url) && $id !== '' && preg_match('/^[A-Za-z0-9_-]{6,20}$/', $id)) {
            $url = 'https://www.youtube.com/watch?v=' . $id;
        }
        if (!isHttpUrl($url)) continue;

        $rawTitle = (string)($item['title'] ?? '');
        $channel  = (string)($item['channel'] ?? '');
        $parsed   = parseTrackMetadata($rawTitle, $channel);

        $results[] = [
            'source'      => 'youtube',
            'id'          => $id,
            'url'         => $url,
            'raw_title'   => $rawTitle,
            'title'       => $parsed['title'],
            'artist'      => $parsed['artist'],
            'album'       => '',
            'year'        => '',
            'genre'       => '',
            'channel'     => cleanChannelName($channel),
            'duration'    => (string)($item['duration_string'] ?? ''),
            'thumbnail'   => pickBestThumbnail($item),
            'preview_url' => '',
        ];
    }

    $hasMore = $page < $maxPage && $rawCount > $pageSize;
    $results = array_slice($results, 0, $pageSize);

    header('Content-Type: application/json');
    echo json_encode(['results' => $results, 'page' => $page, 'has_more' => $hasMore]);
    exit;
}
