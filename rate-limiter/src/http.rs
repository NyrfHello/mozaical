use std::io::{self, Read, Write};
use std::net::{IpAddr, TcpStream};
use std::time::{Duration, Instant};

use crate::config::{HEADER_TIMEOUT, MAX_HEADER_BYTES};

pub struct ParsedRequest {
    pub request_line: String,
    pub method: String,
    pub target: String,
    pub headers: Vec<(String, String)>,
    pub content_length: Option<u64>,
    pub expect_continue: bool,
    pub extra_body: Vec<u8>,
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n").map(|i| i + 4)
}

fn remaining_timeout(deadline: Instant) -> io::Result<Duration> {
    deadline
        .checked_duration_since(Instant::now())
        .filter(|d| !d.is_zero())
        .ok_or_else(|| io::Error::new(io::ErrorKind::TimedOut, "deadline_exceeded"))
}

pub fn read_request_head(stream: &mut TcpStream) -> io::Result<Option<ParsedRequest>> {
    let deadline = Instant::now() + HEADER_TIMEOUT;
    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 4096];
    let header_end = loop {
        if let Some(pos) = find_header_end(&buf) {
            break pos;
        }
        if buf.len() >= MAX_HEADER_BYTES {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "headers_too_large",
            ));
        }
        stream.set_read_timeout(Some(remaining_timeout(deadline)?))?;
        let n = stream.read(&mut chunk)?;
        if n == 0 {
            return Ok(None);
        }
        buf.extend_from_slice(&chunk[..n]);
    };

    let head = std::str::from_utf8(&buf[..header_end - 4])
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "invalid_utf8"))?;
    let mut lines = head.split("\r\n");
    let request_line = lines.next().unwrap_or("").to_string();
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("").to_ascii_uppercase();
    let target = parts.next().unwrap_or("").to_string();
    if method.is_empty() || target.is_empty() || !target.starts_with('/') || target.starts_with("//") {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "bad_request"));
    }

    let mut headers = Vec::new();
    let mut content_length: Option<u64> = None;
    let mut expect_continue = false;
    for line in lines {
        if let Some((name, val)) = line.split_once(':') {
            let name = name.trim().to_string();
            let val = val.trim().to_string();
            if name.eq_ignore_ascii_case("transfer-encoding") {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "transfer_encoding_unsupported",
                ));
            }
            if name.eq_ignore_ascii_case("content-length") {
                let parsed = val.parse::<u64>().map_err(|_| {
                    io::Error::new(io::ErrorKind::InvalidData, "invalid_content_length")
                })?;
                if content_length.is_some() {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        "duplicate_content_length",
                    ));
                }
                content_length = Some(parsed);
            } else if name.eq_ignore_ascii_case("expect")
                && val.eq_ignore_ascii_case("100-continue")
            {
                expect_continue = true;
            }
            headers.push((name, val));
        }
    }

    Ok(Some(ParsedRequest {
        request_line,
        method,
        target,
        headers,
        content_length,
        expect_continue,
        extra_body: buf[header_end..].to_vec(),
    }))
}

pub fn extract_client_ip(req: &ParsedRequest, peer: IpAddr, trust_proxy: bool) -> IpAddr {
    if !trust_proxy {
        return peer;
    }
    for (k, v) in &req.headers {
        if k.eq_ignore_ascii_case("x-real-ip") {
            if let Ok(ip) = v.trim().parse::<IpAddr>() {
                return ip;
            }
        }
    }
    for (k, v) in &req.headers {
        if k.eq_ignore_ascii_case("x-forwarded-for") {
            if let Some(first) = v.split(',').next() {
                if let Ok(ip) = first.trim().parse::<IpAddr>() {
                    return ip;
                }
            }
        }
    }
    peer
}

pub fn write_json_error(
    stream: &mut TcpStream,
    status: &str,
    retry_after: Option<u64>,
    detail: &str,
) {
    let body = format!("{{\"detail\":\"{}\"}}", detail);
    let retry_hdr = retry_after
        .map(|s| format!("Retry-After: {}\r\n", s))
        .unwrap_or_default();
    let resp = format!(
        "HTTP/1.1 {}\r\nContent-Type: application/json\r\n{}Content-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        retry_hdr,
        body.len(),
        body
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
}

pub fn is_readonly_action(req: &ParsedRequest) -> bool {
    if req.method != "GET" {
        return false;
    }
    let query = req.target.split_once('?').map(|(_, q)| q).unwrap_or("");
    query
        .split('&')
        .any(|kv| kv == "action=search" || kv == "action=stats")
}

pub fn copy_exact(
    src: &mut TcpStream,
    dst: &mut TcpStream,
    mut remaining: u64,
    deadline: Instant,
) -> io::Result<()> {
    let mut buf = [0u8; 16 * 1024];
    while remaining > 0 {
        src.set_read_timeout(Some(remaining_timeout(deadline)?))?;
        let to_read = remaining.min(buf.len() as u64) as usize;
        let n = src.read(&mut buf[..to_read])?;
        if n == 0 {
            return Err(io::Error::new(
                io::ErrorKind::UnexpectedEof,
                "truncated_body",
            ));
        }
        dst.write_all(&buf[..n])?;
        remaining -= n as u64;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn client_ip_respects_trust_proxy_flag() {
        let peer: IpAddr = "127.0.0.1".parse().unwrap();
        let req = ParsedRequest {
            request_line: "POST /convert.php HTTP/1.1".into(),
            method: "POST".into(),
            target: "/convert.php".into(),
            headers: vec![("X-Real-IP".into(), "198.51.100.7".into())],
            content_length: Some(0),
            expect_continue: false,
            extra_body: vec![],
        };
        assert_eq!(extract_client_ip(&req, peer, false), peer);
        assert_eq!(
            extract_client_ip(&req, peer, true),
            "198.51.100.7".parse::<IpAddr>().unwrap()
        );
    }
}
