<?php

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

function buildFfmpegCommand($rawAudioPath, $primaryArt, $format, $titleFinal, $artistFinal, $albumFinal, $outputPath) {
    if ($primaryArt) {
        logTerm("Converting to .$format WITH custom metadata & cover art...");
        if ($format === 'flac') {
            return sprintf(
                'ffmpeg -y -i %s -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a flac -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s %s 2>&1',
                escapeshellarg($rawAudioPath),
                escapeshellarg($primaryArt),
                escapeshellarg($titleFinal),
                escapeshellarg($artistFinal),
                escapeshellarg($albumFinal),
                escapeshellarg($outputPath)
            );
        } elseif ($format === 'm4a') {
            return sprintf(
                'ffmpeg -y -i %s -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a aac -b:a 256k -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s -movflags +faststart %s 2>&1',
                escapeshellarg($rawAudioPath),
                escapeshellarg($primaryArt),
                escapeshellarg($titleFinal),
                escapeshellarg($artistFinal),
                escapeshellarg($albumFinal),
                escapeshellarg($outputPath)
            );
        }
        return sprintf(
            'ffmpeg -y -i %s -i %s -map_metadata -1 -map 0:a:0 -map 1:v:0 -c:a pcm_s16le -c:v copy -disposition:v:0 attached_pic -metadata:s:v:0 title="Album cover" -metadata:s:v:0 comment="Cover (front)" -metadata title=%s -metadata artist=%s -metadata album=%s -id3v2_version 3 -write_id3v2 1 %s 2>&1',
            escapeshellarg($rawAudioPath),
            escapeshellarg($primaryArt),
            escapeshellarg($titleFinal),
            escapeshellarg($artistFinal),
            escapeshellarg($albumFinal),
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
        'ffmpeg -y -i %s -map_metadata -1 %s -metadata title=%s -metadata artist=%s -metadata album=%s %s 2>&1',
        escapeshellarg($rawAudioPath),
        $audioCodec,
        escapeshellarg($titleFinal),
        escapeshellarg($artistFinal),
        escapeshellarg($albumFinal),
        escapeshellarg($outputPath)
    );
}
