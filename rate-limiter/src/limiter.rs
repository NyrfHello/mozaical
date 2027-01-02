use std::collections::{HashMap, VecDeque};
use std::net::IpAddr;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Instant;

use crate::config::WINDOW;

pub struct RateBucket {
    hits: HashMap<IpAddr, VecDeque<Instant>>,
    limit: usize,
}

impl RateBucket {
    pub fn new(limit: usize) -> Self {
        Self {
            hits: HashMap::new(),
            limit,
        }
    }

    pub fn check(&mut self, ip: IpAddr, now: Instant) -> Result<(), u64> {
        if self.hits.len() > 1024 {
            self.hits.retain(|_, q| {
                while q.front().is_some_and(|&t| now.duration_since(t) >= WINDOW) {
                    q.pop_front();
                }
                !q.is_empty()
            });
        }
        let queue = self.hits.entry(ip).or_default();
        while queue
            .front()
            .is_some_and(|&t| now.duration_since(t) >= WINDOW)
        {
            queue.pop_front();
        }
        if queue.len() >= self.limit {
            let oldest = *queue.front().unwrap();
            let wait = WINDOW
                .saturating_sub(now.duration_since(oldest))
                .as_secs()
                .max(1);
            return Err(wait);
        }
        queue.push_back(now);
        Ok(())
    }
}

pub struct SlotGuard<'a>(&'a AtomicUsize);

impl Drop for SlotGuard<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
    }
}

pub struct ArcSlotGuard(Arc<AtomicUsize>);

impl Drop for ArcSlotGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
    }
}

pub fn try_acquire(counter: &AtomicUsize, max: usize) -> Option<SlotGuard<'_>> {
    let mut cur = counter.load(Ordering::Acquire);
    loop {
        if cur >= max {
            return None;
        }
        match counter.compare_exchange_weak(cur, cur + 1, Ordering::AcqRel, Ordering::Acquire) {
            Ok(_) => return Some(SlotGuard(counter)),
            Err(next) => cur = next,
        }
    }
}

pub fn try_acquire_arc(counter: &Arc<AtomicUsize>, max: usize) -> Option<ArcSlotGuard> {
    let mut cur = counter.load(Ordering::Acquire);
    loop {
        if cur >= max {
            return None;
        }
        match counter.compare_exchange_weak(cur, cur + 1, Ordering::AcqRel, Ordering::Acquire) {
            Ok(_) => return Some(ArcSlotGuard(Arc::clone(counter))),
            Err(next) => cur = next,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn rate_bucket_enforces_limit_and_resets() {
        let mut bucket = RateBucket::new(2);
        let ip: IpAddr = "203.0.113.10".parse().unwrap();
        let t0 = Instant::now();
        assert!(bucket.check(ip, t0).is_ok());
        assert!(bucket.check(ip, t0 + Duration::from_secs(10)).is_ok());
        assert!(bucket.check(ip, t0 + Duration::from_secs(20)).is_err());
        assert!(bucket.check(ip, t0 + Duration::from_secs(61)).is_ok());
    }

    #[test]
    fn slot_guard_releases_on_drop() {
        let counter = AtomicUsize::new(0);
        {
            let _g1 = try_acquire(&counter, 2).unwrap();
            let _g2 = try_acquire(&counter, 2).unwrap();
            assert!(try_acquire(&counter, 2).is_none());
        }
        assert_eq!(counter.load(Ordering::Acquire), 0);
        assert!(try_acquire(&counter, 2).is_some());
    }
}
