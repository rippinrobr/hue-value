package auth

import (
	"math"
	"sync"
	"time"
)

// Limiter is a set of token buckets, one per key (an IP address, an email address). Each
// bucket holds up to Burst tries and gains one back every Every. Buckets live in memory, which
// suits the single machine the API runs on; they reset when it restarts.
type Limiter struct {
	Burst int
	Every time.Duration

	mu      sync.Mutex
	buckets map[string]*bucket
	swept   time.Time
	now     func() time.Time
}

type bucket struct {
	tokens float64
	at     time.Time
}

// NewLimiter returns a Limiter allowing burst tries at once, then one more every every.
func NewLimiter(burst int, every time.Duration) *Limiter {
	return &Limiter{Burst: burst, Every: every, buckets: map[string]*bucket{}, now: time.Now}
}

// Allow takes one try from key's bucket. When the bucket is empty it returns false and how
// long until the next try is allowed.
func (l *Limiter) Allow(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	l.sweep(now)
	b := l.fill(key, now)
	if b.tokens >= 1 {
		b.tokens--
		return true, 0
	}
	wait := time.Duration((1 - b.tokens) * float64(l.Every))
	return false, wait
}

// Reset fills key's bucket again, such as after a successful sign-in.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.buckets, key)
}

func (l *Limiter) fill(key string, now time.Time) *bucket {
	b, ok := l.buckets[key]
	if !ok {
		b = &bucket{tokens: float64(l.Burst), at: now}
		l.buckets[key] = b
		return b
	}
	gained := float64(now.Sub(b.at)) / float64(l.Every)
	b.tokens = math.Min(float64(l.Burst), b.tokens+gained)
	b.at = now
	return b
}

// sweep drops full buckets now and then, so the map doesn't grow without end.
func (l *Limiter) sweep(now time.Time) {
	full := time.Duration(l.Burst) * l.Every
	if now.Sub(l.swept) < full {
		return
	}
	l.swept = now
	for k, b := range l.buckets {
		if now.Sub(b.at) >= full {
			delete(l.buckets, k)
		}
	}
}
