<?php

function resolveRedirectUrl($baseUrl, $location) {
    $location = trim($location);
    if ($location === '') {
        return '';
    }
    if (preg_match('#^https?://#i', $location)) {
        return $location;
    }
    if (preg_match('/^[a-z][a-z0-9+.-]*:/i', $location)) {
        return $location;
    }

    $parsed = parse_url($baseUrl);
    $scheme = $parsed['scheme'] ?? '';
    $host   = $parsed['host'] ?? '';
    if ($scheme === '' || $host === '') {
        return '';
    }
    $authority = $host . (isset($parsed['port']) ? ':' . $parsed['port'] : '');
    if (str_starts_with($location, '//')) {
        return "$scheme:$location";
    }
    if (str_starts_with($location, '/')) {
        return "$scheme://$authority$location";
    }
    $path = $parsed['path'] ?? '/';
    if (str_starts_with($location, '?')) {
        return "$scheme://$authority$path$location";
    }
    $dir = preg_replace('#/[^/]*$#', '/', $path);
    return "$scheme://$authority$dir$location";
}

function fetchUrlBytes($url) {
    $currentUrl = $url;
    for ($hop = 0; $hop <= 5; $hop++) {
        if (!isHttpUrl($currentUrl)) {
            return false;
        }
        $parsed = parse_url($currentUrl);
        $scheme = strtolower($parsed['scheme'] ?? '');
        $host   = trim((string)($parsed['host'] ?? ''), '[]');
        $port   = (int)($parsed['port'] ?? ($scheme === 'https' ? 443 : 80));
        $ips    = resolvePublicHostIps($host);
        if ($host === '' || empty($ips)) {
            logTerm("WARN: Blocked non-public or unresolvable URL: $currentUrl");
            return false;
        }

        $referer  = "$scheme://" . ($parsed['host'] ?? $host) . '/';
        $location = '';
        $maxBytes = 15 * 1024 * 1024;
        $data     = '';
        $tooLarge = false;

        $opts = [
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS      => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_TIMEOUT        => 15,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_USERAGENT      => 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
            CURLOPT_REFERER        => $referer,
            CURLOPT_HTTPHEADER     => [
                'Accept: image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
                'Accept-Language: en-US,en;q=0.9',
            ],
            CURLOPT_HEADERFUNCTION => function ($ch, $header) use (&$location) {
                if (stripos($header, 'Location:') === 0) {
                    $location = trim(substr($header, 9));
                }
                return strlen($header);
            },
            CURLOPT_WRITEFUNCTION  => function ($ch, $chunk) use (&$data, &$tooLarge, $maxBytes) {
                $len = strlen($chunk);
                if (strlen($data) + $len > $maxBytes) {
                    $tooLarge = true;
                    return 0;
                }
                $data .= $chunk;
                return $len;
            },
        ];
        if (filter_var($host, FILTER_VALIDATE_IP) === false) {
            $resolveAddrs = array_map(
                fn($ip) => str_contains($ip, ':') ? "[$ip]" : $ip,
                $ips
            );
            $opts[CURLOPT_RESOLVE] = [sprintf('%s:%d:%s', $host, $port, implode(',', $resolveAddrs))];
        }

        $ch = curl_init($currentUrl);
        curl_setopt_array($ch, $opts);
        $ok   = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err  = curl_error($ch);

        if ($tooLarge) {
            logTerm("WARN: Fetch exceeded {$maxBytes}-byte limit for $currentUrl");
            return false;
        }
        if ($ok === false) {
            logTerm("WARN: Fetch failed for $currentUrl: $err");
            return false;
        }

        if (in_array($code, [301, 302, 303, 307, 308], true) && $location !== '') {
            $nextUrl = resolveRedirectUrl($currentUrl, $location);
            if ($nextUrl === '') {
                return false;
            }
            $currentUrl = $nextUrl;
            continue;
        }

        if ($code === 200 && strlen($data) > 100) {
            return $data;
        }
        return false;
    }
    return false;
}

function isAllowedAudioContainer($path) {
    $cmd = sprintf(
        'ffprobe -v error -protocol_whitelist file,pipe -show_entries format=format_name -of default=nw=1:nk=1 -- %s 2>/dev/null',
        escapeshellarg($path)
    );
    $format = strtolower(trim((string)shell_exec($cmd)));
    if ($format === '') {
        return false;
    }
    $allowed = [
        'wav', 'flac', 'mp3', 'ogg', 'aac', 'aiff', 'asf', 'wma',
        'mov,mp4,m4a,3gp,3g2,mj2', 'matroska,webm', 'opus',
        'caf', 'ape', 'mpc', 'wv', 'tta',
    ];
    return in_array($format, $allowed, true);
}

function normalizeImageToPng($rawPath, $cleanPath, $name, $cropSquare = false) {
    $imgInfo = @getimagesize($rawPath);
    if (!file_exists($rawPath) || filesize($rawPath) === 0 || $imgInfo === false) {
        return [
            'ok'    => false,
            'error' => "The site hosting your $name image blocked direct server downloads. Right-click the image in your browser, click 'Copy Image', and press Ctrl+V inside the image link box!"
        ];
    }

    if ($cropSquare) {
        $dims = "{$imgInfo[0]}x{$imgInfo[1]}";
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
        'ffmpeg -y -protocol_whitelist file,pipe -i %s -vf "%s,format=rgb24" -frames:v 1 -c:v png %s 2>&1',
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
        if (!move_uploaded_file($_FILES[$fileKey]['tmp_name'], $rawPath)) {
            return ['ok' => false, 'error' => "Failed to save uploaded $name image."];
        }
    } elseif ($url !== '') {
        $hasInput = true;
        if (!isPublicHttpUrl($url)) {
            return ['ok' => false, 'error' => "Invalid or disallowed $name image URL."];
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
                    if (isPublicHttpUrl($ogUrl)) {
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

function buildFfmpegCommand($rawAudioPath, $primaryArt, $format, $titleFinal, $artistFinal, $albumFinal, $outputPath, $yearFinal = '', $genreFinal = '') {
    $extraMeta = '';
    if ($yearFinal !== '') {
        $extraMeta .= ' -metadata date=' . escapeshellarg($yearFinal);
    }
    if ($genreFinal !== '') {
        $extraMeta .= ' -metadata genre=' . escapeshellarg($genreFinal);
    }

    if ($primaryArt) {
        logTerm("Converting to .$format WITH custom metadata & cover art...");
        if ($format === 'flac') {
            return sprintf(
                'ffmpeg -y -protocol_whitelist file,pipe -i %s -protocol_whitelist file,pipe -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a flac -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s%s %s 2>&1',
                escapeshellarg($rawAudioPath),
                escapeshellarg($primaryArt),
                escapeshellarg($titleFinal),
                escapeshellarg($artistFinal),
                escapeshellarg($albumFinal),
                $extraMeta,
                escapeshellarg($outputPath)
            );
        } elseif ($format === 'm4a') {
            return sprintf(
                'ffmpeg -y -protocol_whitelist file,pipe -i %s -protocol_whitelist file,pipe -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a aac -b:a 256k -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s%s -movflags +faststart %s 2>&1',
                escapeshellarg($rawAudioPath),
                escapeshellarg($primaryArt),
                escapeshellarg($titleFinal),
                escapeshellarg($artistFinal),
                escapeshellarg($albumFinal),
                $extraMeta,
                escapeshellarg($outputPath)
            );
        }
        return sprintf(
            'ffmpeg -y -protocol_whitelist file,pipe -i %s -protocol_whitelist file,pipe -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a pcm_s16le -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s%s -id3v2_version 3 -write_id3v2 1 %s 2>&1',
            escapeshellarg($rawAudioPath),
            escapeshellarg($primaryArt),
            escapeshellarg($titleFinal),
            escapeshellarg($artistFinal),
            escapeshellarg($albumFinal),
            $extraMeta,
            escapeshellarg($outputPath)
        );
    }

    logTerm("Converting to .$format (audio + metadata only)...");
    if ($format === 'wav') {
        $audioCodec = '-vn -c:a pcm_s16le';
    } elseif ($format === 'flac') {
        $audioCodec = '-vn -c:a flac';
    } else {
        $audioCodec = '-vn -c:a aac -b:a 256k -movflags +faststart';
    }
    return sprintf(
        'ffmpeg -y -protocol_whitelist file,pipe -i %s -map_metadata -1 %s -metadata title=%s -metadata artist=%s -metadata album=%s%s %s 2>&1',
        escapeshellarg($rawAudioPath),
        $audioCodec,
        escapeshellarg($titleFinal),
        escapeshellarg($artistFinal),
        escapeshellarg($albumFinal),
        $extraMeta,
        escapeshellarg($outputPath)
    );
}
