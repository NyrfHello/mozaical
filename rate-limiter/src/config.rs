use std::env;
use std::time::Duration;

pub const WINDOW: Duration = Duration::from_secs(60);
pub const MAX_HEADER_BYTES: usize = 64 * 1024;
pub const HEADER_TIMEOUT: Duration = Duration::from_secs(15);
pub const BODY_TIMEOUT: Duration = Duration::from_secs(120);
pub const DEFAULT_MAX_BODY_BYTES: u64 = 220 * 1024 * 1024;
pub const DEFAULT_MAX_CONNECTIONS: usize = 64;

#[derive(Clone)]
pub struct Config {
    pub listen_addr: String,
    pub upstream_addr: String,
    pub max_search_per_min: usize,
    pub max_convert_per_min: usize,
    pub max_concurrent_converts: usize,
    pub max_body_bytes: u64,
    pub max_connections: usize,
    pub trust_proxy_headers: bool,
}

impl Config {
    pub fn from_env() -> Self {
        let parse_usize = |k: &str, d: usize| {
            env::var(k)
                .ok()
                .and_then(|v| v.parse::<usize>().ok())
                .filter(|&v| v > 0)
                .unwrap_or(d)
        };
        let parse_u64 = |k: &str, d: u64| {
            env::var(k)
                .ok()
                .and_then(|v| v.parse::<u64>().ok())
                .filter(|&v| v > 0)
                .unwrap_or(d)
        };
        let trust = env::var("TRUST_PROXY_HEADERS")
            .map(|v| matches!(v.to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
            .unwrap_or(false);
        Self {
            listen_addr: env::var("LISTEN_ADDR").unwrap_or_else(|_| "127.0.0.1:8081".into()),
            upstream_addr: env::var("UPSTREAM_ADDR").unwrap_or_else(|_| "127.0.0.1:8000".into()),
            max_search_per_min: parse_usize("MAX_SEARCH_PER_MIN", 30),
            max_convert_per_min: parse_usize("MAX_CONVERT_PER_MIN", 6),
            max_concurrent_converts: parse_usize("MAX_CONCURRENT_CONVERTS", 2),
            max_body_bytes: parse_u64("MAX_BODY_BYTES", DEFAULT_MAX_BODY_BYTES),
            max_connections: parse_usize("MAX_CONNECTIONS", DEFAULT_MAX_CONNECTIONS),
            trust_proxy_headers: trust,
        }
    }
}
