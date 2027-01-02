<?php

function logTerm($msg) {
    file_put_contents('php://stderr', "[mozaical] $msg\n");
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

function isPublicIp($ip) {
    if (!is_string($ip) || !filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
        return false;
    }
    $packed = @inet_pton($ip);
    if ($packed === false) {
        return false;
    }
    if (strlen($packed) === 4) {
        $b0 = ord($packed[0]);
        $b1 = ord($packed[1]);
        $b2 = ord($packed[2]);
        // Reject CGNAT (100.64.0.0/10), IETF protocol assignments (192.0.0.0/24), TEST-NETs (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24), benchmarking (198.18.0.0/15), multicast/reserved (224.0.0.0/3)
        if (($b0 === 100 && ($b1 & 0xc0) === 64)
            || ($b0 === 192 && $b1 === 0 && ($b2 === 0 || $b2 === 2))
            || ($b0 === 198 && (($b1 & 0xfe) === 18 || ($b1 === 51 && $b2 === 100)))
            || ($b0 === 203 && $b1 === 0 && $b2 === 113)
            || $b0 >= 224) {
            return false;
        }
        return true;
    }
    if (strlen($packed) === 16) {
        $first  = ord($packed[0]);
        $second = ord($packed[1]);
        $prefix2  = substr($packed, 0, 2);
        $prefix4  = substr($packed, 0, 4);
        $prefix6  = substr($packed, 0, 6);
        $prefix12 = substr($packed, 0, 12);
        // Reject ULA (fc00::/7), link-local (fe80::/10), multicast (ff00::/8), transition prefixes (NAT64, 6to4, Teredo), and IPv4-mapped/compatible IPv6
        if (($first & 0xfe) === 0xfc
            || ($first === 0xfe && ($second & 0xc0) === 0x80)
            || $first === 0xff
            || $prefix12 === "\x00\x64\xff\x9b\x00\x00\x00\x00\x00\x00\x00\x00"
            || $prefix6 === "\x00\x64\xff\x9b\x00\x01"
            || $prefix2 === "\x20\x02"
            || $prefix4 === "\x20\x01\x00\x00"
            || $prefix12 === "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\xff\xff"
            || $prefix12 === "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00") {
            return false;
        }
        return true;
    }
    return false;
}

function resolvePublicHostIps($host) {
    $host = trim(strtolower((string)$host), "[] \t\n\r\0\x0B.");
    if ($host === '' || $host === 'localhost' || str_ends_with($host, '.localhost')) {
        return [];
    }
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        return isPublicIp($host) ? [$host] : [];
    }
    // Reject non-canonical numeric IPv4 literals (e.g. 2130706433, 0x7f000001, 127.1)
    if (preg_match('/^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+))*$/i', $host)) {
        return [];
    }

    $ips = [];
    $v4 = @gethostbynamel($host);
    if (is_array($v4)) {
        $ips = array_merge($ips, $v4);
    }
    $aaaa = @dns_get_record($host, DNS_AAAA);
    if (is_array($aaaa)) {
        foreach ($aaaa as $rec) {
            if (!empty($rec['ipv6'])) {
                $ips[] = $rec['ipv6'];
            }
        }
    }
    $ips = array_values(array_unique($ips));
    if (empty($ips)) {
        return [];
    }
    foreach ($ips as $ip) {
        if (!isPublicIp($ip)) {
            return [];
        }
    }
    return $ips;
}

function isPublicHttpUrl($url) {
    if (!isHttpUrl($url)) {
        return false;
    }
    $host = parse_url($url, PHP_URL_HOST);
    if (!is_string($host) || $host === '') {
        return false;
    }
    return !empty(resolvePublicHostIps($host));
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

function runCommandCapture(array $cmd) {
    $descriptors = [
        0 => ['file', '/dev/null', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w'],
    ];
    $proc = proc_open($cmd, $descriptors, $pipes);
    if (!is_resource($proc)) {
        return ['code' => -1, 'stdout' => '', 'stderr' => 'Failed to start subprocess.'];
    }
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $code = proc_close($proc);
    return [
        'code'   => $code,
        'stdout' => $stdout === false ? '' : $stdout,
        'stderr' => $stderr === false ? '' : $stderr,
    ];
}
