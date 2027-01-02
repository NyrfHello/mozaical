mod config;
mod http;
mod limiter;

use std::io::{self, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::AtomicUsize;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use config::{Config, BODY_TIMEOUT, HEADER_TIMEOUT};
use http::{
    copy_exact, extract_client_ip, is_readonly_action, read_request_head, write_json_error,
};
use limiter::{try_acquire, try_acquire_arc, RateBucket};

struct State {
    cfg: Config,
    search: Mutex<RateBucket>,
    convert: Mutex<RateBucket>,
    active_converts: AtomicUsize,
    active_conns: Arc<AtomicUsize>,
}

fn handle_client(mut client: TcpStream, state: Arc<State>) {
    let _ = client.set_read_timeout(Some(HEADER_TIMEOUT));
    let _ = client.set_write_timeout(Some(Duration::from_secs(310)));
    let peer = match client.peer_addr() {
        Ok(addr) => addr.ip(),
        Err(_) => return,
    };

    let req = match read_request_head(&mut client) {
        Ok(Some(r)) => r,
        Ok(None) => return,
        Err(e) if e.kind() == io::ErrorKind::TimedOut => {
            write_json_error(&mut client, "408 Request Timeout", None, "Request timed out.");
            return;
        }
        Err(e) if e.to_string() == "headers_too_large" => {
            write_json_error(
                &mut client,
                "431 Request Header Fields Too Large",
                None,
                "Request headers are too large.",
            );
            return;
        }
        Err(e) if e.to_string() == "transfer_encoding_unsupported" => {
            write_json_error(
                &mut client,
                "400 Bad Request",
                None,
                "Transfer-Encoding is not supported; send Content-Length.",
            );
            return;
        }
        Err(_) => {
            write_json_error(&mut client, "400 Bad Request", None, "Malformed request.");
            return;
        }
    };

    let path = req.target.split('?').next().unwrap_or("");
    if req.method == "GET" && path == "/healthz" {
        let _ = client.write_all(
            b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 3\r\nConnection: close\r\n\r\nok\n",
        );
        return;
    }

    let body_len = req.content_length.unwrap_or(0);
    if body_len > state.cfg.max_body_bytes {
        write_json_error(
            &mut client,
            "413 Payload Too Large",
            None,
            "Upload exceeds server limit.",
        );
        return;
    }

    let client_ip = extract_client_ip(&req, peer, state.cfg.trust_proxy_headers);
    let now = Instant::now();
    let is_convert_php = path.eq_ignore_ascii_case("/convert.php");
    let _convert_guard = if is_convert_php && is_readonly_action(&req) {
        if let Err(wait) = state.search.lock().unwrap().check(client_ip, now) {
            write_json_error(
                &mut client,
                "429 Too Many Requests",
                Some(wait),
                "Too many search requests. Please wait and try again.",
            );
            return;
        }
        None
    } else if is_convert_php {
        if let Err(wait) = state.convert.lock().unwrap().check(client_ip, now) {
            write_json_error(
                &mut client,
                "429 Too Many Requests",
                Some(wait),
                "Too many conversion requests. Please wait and try again.",
            );
            return;
        }
        match try_acquire(&state.active_converts, state.cfg.max_concurrent_converts) {
            Some(g) => Some(g),
            None => {
                write_json_error(
                    &mut client,
                    "429 Too Many Requests",
                    Some(5),
                    "Server is busy converting other tracks. Please try again shortly.",
                );
                return;
            }
        }
    } else {
        None
    };

    let mut upstream = match TcpStream::connect(&state.cfg.upstream_addr) {
        Ok(s) => s,
        Err(_) => {
            write_json_error(
                &mut client,
                "502 Bad Gateway",
                None,
                "Upstream application server unavailable.",
            );
            return;
        }
    };
    let _ = upstream.set_read_timeout(Some(Duration::from_secs(310)));
    let _ = upstream.set_write_timeout(Some(Duration::from_secs(30)));

    let mut out = format!("{}\r\n", req.request_line);
    for (k, v) in &req.headers {
        if k.eq_ignore_ascii_case("connection")
            || k.eq_ignore_ascii_case("proxy-connection")
            || k.eq_ignore_ascii_case("expect")
            || k.eq_ignore_ascii_case("x-real-ip")
        {
            continue;
        }
        out.push_str(&format!("{}: {}\r\n", k, v));
    }
    out.push_str(&format!("X-Real-IP: {}\r\nConnection: close\r\n\r\n", client_ip));
    if upstream.write_all(out.as_bytes()).is_err() {
        write_json_error(&mut client, "502 Bad Gateway", None, "Upstream write failed.");
        return;
    }

    if req.expect_continue && client.write_all(b"HTTP/1.1 100 Continue\r\n\r\n").is_err() {
        return;
    }

    let extra_to_send = (req.extra_body.len() as u64).min(body_len) as usize;
    if extra_to_send > 0 && upstream.write_all(&req.extra_body[..extra_to_send]).is_err() {
        return;
    }
    let remaining = body_len.saturating_sub(extra_to_send as u64);
    if remaining > 0
        && copy_exact(&mut client, &mut upstream, remaining, Instant::now() + BODY_TIMEOUT)
            .is_err()
    {
        return;
    }
    let _ = upstream.flush();

    let _ = io::copy(&mut upstream, &mut client);
    let _ = client.flush();
}

fn main() {
    let cfg = Config::from_env();
    let listener = TcpListener::bind(&cfg.listen_addr).unwrap_or_else(|e| {
        eprintln!(
            "[mozaical-rate-limiter] failed to bind {}: {}",
            cfg.listen_addr, e
        );
        std::process::exit(1);
    });
    eprintln!(
        "[mozaical-rate-limiter] listening on {} -> {} (search={}/m, convert={}/m, concurrent={})",
        cfg.listen_addr,
        cfg.upstream_addr,
        cfg.max_search_per_min,
        cfg.max_convert_per_min,
        cfg.max_concurrent_converts
    );

    let max_conns = cfg.max_connections;
    let state = Arc::new(State {
        search: Mutex::new(RateBucket::new(cfg.max_search_per_min)),
        convert: Mutex::new(RateBucket::new(cfg.max_convert_per_min)),
        active_converts: AtomicUsize::new(0),
        active_conns: Arc::new(AtomicUsize::new(0)),
        cfg,
    });

    for incoming in listener.incoming() {
        let mut stream = match incoming {
            Ok(s) => s,
            Err(_) => continue,
        };
        let state = Arc::clone(&state);
        let conn_guard = match try_acquire_arc(&state.active_conns, max_conns) {
            Some(g) => g,
            None => {
                write_json_error(
                    &mut stream,
                    "503 Service Unavailable",
                    Some(2),
                    "Server is busy. Please retry shortly.",
                );
                continue;
            }
        };
        thread::spawn(move || {
            let _conn_guard = conn_guard;
            handle_client(stream, state);
        });
    }
}
