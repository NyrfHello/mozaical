<?php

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

function formatDurationMs($ms) {
    $sec = (int)floor(((int)$ms) / 1000);
    if ($sec <= 0) return '';
    $m = intdiv($sec, 60);
    $s = $sec % 60;
    return sprintf('%d:%02d', $m, $s);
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
