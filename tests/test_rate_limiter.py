"""RateLimiter (PR2 Task 1): bounded state, exact Retry-After, no eviction, thread safety; client_key.

The limiter keeps one global queue of ``(timestamp, client_key)`` for every accepted hit and one queue per
client; expiring a global event removes the same timestamp from its client's queue, and a client entry
disappears only when its queue is empty. ``check_invariants`` reads those internals so every test can prove
the two views agree.
"""

from __future__ import annotations

import random
import threading
from collections import Counter, deque
from types import SimpleNamespace

import pytest

from energy_brain.api.deps import client_key
from energy_brain.api.service import RateLimited, RateLimiter

W = 60.0


class Clock:
    def __init__(self, t: float = 0.0) -> None:
        self.t = t

    def __call__(self) -> float:
        return self.t


def check_invariants(rl: RateLimiter, now: float) -> None:
    """I1-I5 of the plan, checked against the limiter's internal structures."""
    events = list(rl._all)
    # I1: the global queue and the per-client queues hold exactly the same events.
    per_client = Counter((t, k) for k, q in rl._by_key.items() for t in q)
    assert Counter(events) == per_client
    # I2: no empty client entries are kept.
    assert all(len(q) > 0 for q in rl._by_key.values())
    # I3: nothing expired is stored (expiry boundary t <= now - window is expired).
    assert all(t > now - rl.window_s for t, _ in events)
    # I4: bounded memory.
    assert len(rl._by_key) <= len(events) <= rl.total
    assert len(rl._by_key) <= rl.max_keys
    # I5: clients are ordered by their newest timestamp, oldest first; global queue is time-ordered.
    newest = [q[-1] for q in rl._by_key.values()]
    assert newest == sorted(newest)
    assert [t for t, _ in events] == sorted(t for t, _ in events)
    for q in rl._by_key.values():
        assert list(q) == sorted(q)
    assert rl.active_keys == len(rl._by_key)
    assert rl.events_in_window == len(events)


def rejected(rl: RateLimiter, key: str) -> RateLimited:
    with pytest.raises(RateLimited) as e:
        rl.hit(key)
    return e.value


# ---------------------------------------------------------------------------------------------- limits


def test_limits_unchanged():
    clock = Clock()
    rl = RateLimiter(per_key=2, total=3, window_s=W, clock=clock)
    rl.hit("a")
    rl.hit("a")
    e = rejected(rl, "a")
    assert e.scope == "client" and e.retry_after_s == pytest.approx(60)
    rl.hit("b")
    assert rejected(rl, "c").scope == "total"
    clock.t = 61.0
    rl.hit("a")
    rl.hit("c")
    check_invariants(rl, clock.t)


def test_sliding_window_per_client_and_global():
    clock = Clock()
    rl = RateLimiter(per_key=2, total=4, window_s=W, clock=clock)
    rl.hit("a")  # t=0
    clock.t = 30.0
    rl.hit("a")  # t=30
    assert rejected(rl, "a").scope == "client"
    clock.t = 60.0  # the t=0 event expires exactly at the boundary (t <= now - window)
    rl.hit("a")
    assert rejected(rl, "a").scope == "client"
    rl.hit("b")
    rl.hit("c")
    assert rl.events_in_window == 4
    assert rejected(rl, "d").scope == "total"
    check_invariants(rl, clock.t)


def test_idle_keys_expire():
    clock = Clock()
    rl = RateLimiter(per_key=5, total=30, window_s=W, clock=clock)
    for i in range(30):
        rl.hit(f"10.0.0.{i}")
    assert rl.active_keys == 30
    clock.t = 1000.0
    rl.hit("10.9.9.9")
    assert rl.active_keys == 1 and rl.events_in_window == 1
    check_invariants(rl, clock.t)


def test_global_expiry_drains_client_queues():
    clock = Clock()
    rl = RateLimiter(per_key=5, total=10, window_s=W, clock=clock)
    for t in (0.0, 10.0, 20.0):
        clock.t = t
        rl.hit("a")
    clock.t = 65.0  # only the t=0 event has expired
    rl.hit("b")
    assert list(rl._by_key["a"]) == [10.0, 20.0]
    assert rl.events_in_window == 3  # a@10, a@20, b@65
    check_invariants(rl, clock.t)
    clock.t = 81.0  # a's remaining events have expired; its entry must go
    rl.hit("b")
    assert "a" not in rl._by_key
    check_invariants(rl, clock.t)


def test_equal_timestamps_expire_together():
    clock = Clock(5.0)
    rl = RateLimiter(per_key=3, total=6, window_s=W, clock=clock)
    for key in ("a", "a", "b", "a", "b"):
        rl.hit(key)
    assert rejected(rl, "a").scope == "client"
    clock.t = 65.0  # every event has t == 5 <= 65 - 60: all expire at once
    rl.hit("c")
    assert set(rl._by_key) == {"c"} and rl.events_in_window == 1
    check_invariants(rl, clock.t)


# ---------------------------------------------------------------------------------------------- retry-after


def test_retry_after_client_total_and_key_cap():
    clock = Clock()
    rl = RateLimiter(per_key=2, total=4, window_s=W, clock=clock, max_keys=2)
    rl.hit("a")  # t=0
    clock.t = 10.0
    rl.hit("a")  # t=10
    clock.t = 15.0
    e = rejected(rl, "a")  # client: oldest of a (0) + 60 - 15
    assert e.scope == "client" and e.retry_after_s == pytest.approx(45.0)

    clock.t = 20.0
    rl.hit("b")  # t=20; table now full (max_keys=2)
    clock.t = 25.0
    e = rejected(rl, "c")  # key cap: front key a's newest (10) + 60 - 25
    assert e.scope == "total" and e.retry_after_s == pytest.approx(45.0)

    clock.t = 30.0
    rl.hit("b")  # t=30; total now full (4 events)
    clock.t = 35.0
    e = rejected(rl, "b")  # b is at per_key too: client check comes first, oldest of b (20) + 60 - 35
    assert e.scope == "client" and e.retry_after_s == pytest.approx(45.0)
    e = rejected(rl, "c")  # total: oldest global (0) + 60 - 35
    assert e.scope == "total" and e.retry_after_s == pytest.approx(25.0)
    check_invariants(rl, clock.t)


def test_retry_after_is_exact_moment_request_succeeds():
    clock = Clock()
    rl = RateLimiter(per_key=1, total=10, window_s=W, clock=clock)
    rl.hit("a")
    clock.t = 12.5
    e = rejected(rl, "a")
    clock.t += e.retry_after_s - 1e-6
    rejected(rl, "a")  # just before the computed instant it is still refused
    clock.t = 12.5 + e.retry_after_s
    rl.hit("a")  # at the computed instant it succeeds


def test_default_max_keys_never_tighter_than_total():
    rl = RateLimiter(per_key=1, total=5, window_s=W, clock=Clock())
    assert rl.max_keys == 5
    for i in range(5):
        rl.hit(f"k{i}")
    assert rejected(rl, "new").scope == "total"


def test_invalid_configuration_rejected():
    bad = [
        {"per_key": 0, "total": 1},  # 0 used to crash with IndexError on the first request; now refused early
        {"per_key": 1, "total": 0},
        {"per_key": -1, "total": 1},
        {"per_key": 1, "total": 1, "window_s": 0},
        {"per_key": 1, "total": 1, "max_keys": 0},
    ]
    for kwargs in bad:
        with pytest.raises(ValueError):
            RateLimiter(**kwargs)


def test_clock_stepping_back_keeps_queues_consistent():
    clock = Clock(100.0)
    rl = RateLimiter(per_key=2, total=5, window_s=W, clock=clock)
    rl.hit("a")
    clock.t = 130.0
    rl.hit("b")
    clock.t = 10.0  # an injected clock goes backwards: treated as "no time passed"
    rl.hit("a")
    check_invariants(rl, 130.0)
    e = rejected(rl, "a")
    assert e.scope == "client" and 0 < e.retry_after_s <= W
    clock.t = 160.0  # a@100 expires; the clamped a@130 and b@130 stay
    rl.hit("c")
    check_invariants(rl, clock.t)


# ------------------------------------------------------------------------------------- memory, eviction


def test_rejected_hits_create_no_keys():
    clock = Clock()
    rl = RateLimiter(per_key=5, total=30, window_s=W, clock=clock)
    for i in range(30):
        rl.hit(f"real-{i}")
    for i in range(5000):
        rejected(rl, f"spoof-{i}")
    assert rl.active_keys == 30 and rl.events_in_window == 30
    check_invariants(rl, clock.t)


def test_memory_stays_bounded_under_key_churn():
    clock = Clock()
    rl = RateLimiter(per_key=1, total=50, window_s=W, clock=clock)
    accepted = 0
    for i in range(20_000):
        clock.t = i * 0.5
        try:
            rl.hit(f"k{i}")
            accepted += 1
        except RateLimited:
            pass
        assert rl.active_keys <= 50 and rl.events_in_window <= 50
    assert accepted > 50  # keys really did churn through the window
    check_invariants(rl, clock.t)


def test_no_active_key_evicted():
    clock = Clock()
    rl = RateLimiter(per_key=2, total=10, window_s=W, clock=clock, max_keys=3)
    for key in ("a", "b", "c"):
        rl.hit(key)
    for i in range(100):
        clock.t = 1.0 + i * 0.1
        assert rejected(rl, f"new-{i}").scope == "total"
    assert set(rl._by_key) == {"a", "b", "c"}
    for key in ("a", "b", "c"):  # each original keeps its count: one more is allowed, then "client"
        rl.hit(key)
        assert rejected(rl, key).scope == "client"
    check_invariants(rl, clock.t)


# -------------------------------------------------------------------------------------- reference model


class Reference:
    """Brute force: recompute every decision from the full accepted history."""

    def __init__(self, per_key: int, total: int, window_s: float, max_keys: int) -> None:
        self.per_key, self.total, self.window_s, self.max_keys = per_key, total, window_s, max_keys
        self.history: list[tuple[float, str]] = []

    def hit(self, now: float, key: str) -> tuple[str, float | None]:
        live = [(t, k) for t, k in self.history if t > now - self.window_s]
        mine = [t for t, k in live if k == key]
        if len(mine) >= self.per_key:
            return "client", min(mine) + self.window_s - now
        if len(live) >= self.total:
            return "total", min(t for t, _ in live) + self.window_s - now
        keys = {k for _, k in live}
        if key not in keys and len(keys) >= self.max_keys:
            newest = {k: max(t for t, kk in live if kk == k) for k in keys}
            return "total", min(newest.values()) + self.window_s - now
        self.history.append((now, key))
        return "ok", None


@pytest.mark.parametrize("seed", [1, 7, 42, 2024])
@pytest.mark.parametrize("per_key, total, max_keys", [(3, 10, None), (2, 12, 4), (5, 8, 8)])
def test_matches_reference_model(seed, per_key, total, max_keys):
    rnd = random.Random(seed)
    clock = Clock()
    rl = RateLimiter(per_key=per_key, total=total, window_s=W, clock=clock, max_keys=max_keys)
    ref = Reference(per_key, total, W, rl.max_keys)
    keys = [f"k{i}" for i in range(9)]
    for _ in range(2000):
        # Frequent zero steps create runs of equal timestamps; occasional jumps empty the window.
        clock.t += rnd.choice([0.0, 0.0, 0.5, 1.0, 3.0, 7.5, 20.0, 61.0])
        key = rnd.choice(keys)
        want_scope, want_retry = ref.hit(clock.t, key)
        try:
            rl.hit(key)
            got_scope, got_retry = "ok", None
        except RateLimited as e:
            got_scope, got_retry = e.scope, e.retry_after_s
        assert got_scope == want_scope
        if want_retry is not None:
            assert got_retry == pytest.approx(want_retry, abs=1e-9)
        check_invariants(rl, clock.t)


# ---------------------------------------------------------------------------------------------- concurrency


def run_threads(rl: RateLimiter, keys: list[str], threads: int, hits_per_thread: int) -> Counter:
    accepted: Counter = Counter()
    count_lock = threading.Lock()
    barrier = threading.Barrier(threads)

    def worker(n: int) -> None:
        mine: Counter = Counter()
        barrier.wait()
        for i in range(hits_per_thread):
            key = keys[(n * 31 + i) % len(keys)]
            try:
                rl.hit(key)
                mine[key] += 1
            except RateLimited:
                pass
        with count_lock:
            accepted.update(mine)

    pool = [threading.Thread(target=worker, args=(n,)) for n in range(threads)]
    for t in pool:
        t.start()
    for t in pool:
        t.join()
    return accepted


def test_concurrent_global_limit_is_exact():
    clock = Clock(100.0)
    rl = RateLimiter(per_key=10, total=200, window_s=W, clock=clock)
    keys = [f"10.1.0.{i}" for i in range(64)]  # capacity over all keys 640 > total 200
    accepted = run_threads(rl, keys, threads=32, hits_per_thread=200)
    assert sum(accepted.values()) == 200
    assert all(n <= 10 for n in accepted.values())
    check_invariants(rl, clock.t)


class LoggingDeque(deque):
    """The limiter's global queue, also logging every accepted event (append runs under the limiter lock)."""

    def __init__(self) -> None:
        super().__init__()
        self.log: list[tuple[float, str]] = []

    def append(self, item) -> None:
        self.log.append(item)
        super().append(item)


def test_concurrent_hits_with_advancing_clock_respect_the_sliding_window():
    clock_lock = threading.Lock()
    ticks = [0.0]

    def clock() -> float:  # called once per hit, under the limiter lock; advances so expiry interleaves
        with clock_lock:
            ticks[0] += 0.05
            return ticks[0]

    rl = RateLimiter(per_key=4, total=25, window_s=3.0, clock=clock)
    rl._all = LoggingDeque()
    keys = [f"10.3.0.{i}" for i in range(12)]
    accepted = run_threads(rl, keys, threads=16, hits_per_thread=150)
    history = rl._all.log
    assert sum(accepted.values()) == len(history) > 25  # the window really slid
    for i, (t, key) in enumerate(history):  # brute-force check of every accepted event
        live = [(u, k) for u, k in history[: i + 1] if u > t - 3.0]
        assert len(live) <= 25
        assert sum(1 for _, k in live if k == key) <= 4
    check_invariants(rl, ticks[0])


def test_concurrent_per_client_limit_is_exact():
    clock = Clock(100.0)
    rl = RateLimiter(per_key=3, total=1000, window_s=W, clock=clock)
    keys = [f"10.2.0.{i}" for i in range(64)]  # capacity over all keys 192 < total 1000
    accepted = run_threads(rl, keys, threads=32, hits_per_thread=200)
    assert sum(accepted.values()) == 64 * 3
    assert all(n == 3 for n in accepted.values())
    check_invariants(rl, clock.t)


# ---------------------------------------------------------------------------------------------- client_key


def request_from(host: str | None) -> SimpleNamespace:
    return SimpleNamespace(client=None if host is None else SimpleNamespace(host=host))


@pytest.mark.parametrize(
    "host, expected",
    [
        ("1.2.3.4", "1.2.3.4"),
        ("  1.2.3.4 ", "unknown"),  # not a bare address
        ("::ffff:1.2.3.4", "1.2.3.4"),  # IPv4-mapped IPv6 shares the IPv4 quota
        ("::FFFF:203.0.113.9", "203.0.113.9"),
        ("2001:db8:1:2::5", "2001:db8:1:2::/64"),
        ("2001:DB8:1:2:ffff:eeee:dddd:cccc", "2001:db8:1:2::/64"),
        ("::1", "::/64"),
        ("not-an-ip", "unknown"),
        ("1.2.3.4, 5.6.7.8", "unknown"),
        ("fe80::1%eth0", "fe80::/64"),  # scoped IPv6: the scope is ignored for grouping
        ("1.2.3.4%eth0", "unknown"),
        ("testclient", "unknown"),
        ("", "unknown"),
    ],
)
def test_client_key_normalises_and_rejects_junk(host, expected):
    assert client_key(request_from(host)) == expected


def test_client_key_without_client_is_unknown():
    assert client_key(request_from(None)) == "unknown"


@pytest.mark.parametrize("host", [None, 16909060, b"1.2.3.4", ("1.2.3.4", 80)])
def test_client_key_non_string_host_is_unknown(host):
    assert client_key(SimpleNamespace(client=SimpleNamespace(host=host))) == "unknown"


def test_ipv6_addresses_in_one_slash64_share_a_quota():
    rl = RateLimiter(per_key=2, total=100, window_s=W, clock=Clock())
    rl.hit(client_key(request_from("2001:db8:aa:bb::1")))
    rl.hit(client_key(request_from("2001:db8:aa:bb:1234::9")))
    e = rejected(rl, client_key(request_from("2001:db8:aa:bb:ffff::ffff")))
    assert e.scope == "client"
    rl.hit(client_key(request_from("2001:db8:aa:bc::1")))  # a different /64 has its own quota
