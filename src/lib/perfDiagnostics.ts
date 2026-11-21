/**
 * TonyGists Performance Diagnostics & Monitoring System
 * Tracks TTFB, FCP, LCP, API response times, Firestore query latency,
 * cache hit ratios, and network failures.
 */

interface PerfMetric {
  name: string;
  durationMs: number;
  type: 'fcp' | 'lcp' | 'api' | 'firestore' | 'cache_hit' | 'cache_miss' | 'error';
  timestamp: string;
  details?: Record<string, any>;
}

class PerformanceDiagnosticsManager {
  private metrics: PerfMetric[] = [];
  private maxStored = 100;
  private isEnabled = true;

  constructor() {
    if (typeof window !== 'undefined') {
      this.initCoreWebVitals();
    }
  }

  private initCoreWebVitals() {
    // 1. Navigation Timing (TTFB & DomContentLoaded)
    window.addEventListener('load', () => {
      setTimeout(() => {
        try {
          const navEntries = performance.getEntriesByType('navigation');
          if (navEntries.length > 0) {
            const nav = navEntries[0] as PerformanceNavigationTiming;
            const ttfb = Math.round(nav.responseStart - nav.requestStart);
            const domReady = Math.round(nav.domContentLoadedEventEnd - nav.startTime);
            const fullLoad = Math.round(nav.loadEventEnd - nav.startTime);

            this.logMetric('TTFB (Time to First Byte)', ttfb, 'api');
            this.logMetric('DOM Ready', domReady, 'fcp');
            this.logMetric('Full Page Load', fullLoad, 'fcp');
          }
        } catch (e) {}
      }, 0);
    });

    // 2. First Contentful Paint (FCP)
    try {
      const observer = new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          if (entry.name === 'first-contentful-paint') {
            this.logMetric('First Contentful Paint (FCP)', Math.round(entry.startTime), 'fcp');
          }
        }
      });
      observer.observe({ type: 'paint', buffered: true });
    } catch (e) {}

    // 3. Largest Contentful Paint (LCP)
    try {
      const lcpObserver = new PerformanceObserver((entryList) => {
        const entries = entryList.getEntries();
        const lastEntry = entries[entries.length - 1];
        if (lastEntry) {
          this.logMetric('Largest Contentful Paint (LCP)', Math.round(lastEntry.startTime), 'lcp');
        }
      });
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch (e) {}
  }

  public logMetric(name: string, durationMs: number, type: PerfMetric['type'], details?: Record<string, any>) {
    if (!this.isEnabled) return;
    const metric: PerfMetric = {
      name,
      durationMs: Math.max(0, Math.round(durationMs)),
      type,
      timestamp: new Date().toISOString(),
      details
    };
    this.metrics.push(metric);
    if (this.metrics.length > this.maxStored) {
      this.metrics.shift();
    }

    if (process.env.NODE_ENV !== 'production' || window.location.search.includes('debug=perf')) {
      const style = type === 'cache_hit' 
        ? 'color: #10b981; font-weight: bold;' 
        : type === 'error' 
        ? 'color: #ef4444; font-weight: bold;' 
        : 'color: #6366f1; font-weight: bold;';
      console.log(`%c[TonyGists Perf] ${name}: ${metric.durationMs}ms`, style, details || '');
    }
  }

  public recordApiCall(endpoint: string, durationMs: number, success: boolean) {
    this.logMetric(
      `API: ${endpoint}`, 
      durationMs, 
      success ? 'api' : 'error', 
      { success }
    );
  }

  public recordFirestoreQuery(collectionName: string, durationMs: number, docCount: number) {
    this.logMetric(
      `Firestore: ${collectionName}`, 
      durationMs, 
      'firestore', 
      { docCount }
    );
  }

  public recordCacheAccess(key: string, hit: boolean) {
    this.logMetric(
      `Cache ${hit ? 'HIT' : 'MISS'}: ${key}`, 
      0, 
      hit ? 'cache_hit' : 'cache_miss'
    );
  }

  public getSummary() {
    const hits = this.metrics.filter(m => m.type === 'cache_hit').length;
    const misses = this.metrics.filter(m => m.type === 'cache_miss').length;
    const totalCache = hits + misses;
    const hitRatio = totalCache > 0 ? Math.round((hits / totalCache) * 100) : 0;

    const firestoreQueries = this.metrics.filter(m => m.type === 'firestore');
    const avgFirestoreLatency = firestoreQueries.length > 0 
      ? Math.round(firestoreQueries.reduce((acc, q) => acc + q.durationMs, 0) / firestoreQueries.length) 
      : 0;

    const apiCalls = this.metrics.filter(m => m.type === 'api');
    const avgApiLatency = apiCalls.length > 0 
      ? Math.round(apiCalls.reduce((acc, q) => acc + q.durationMs, 0) / apiCalls.length) 
      : 0;

    return {
      totalMetrics: this.metrics.length,
      cacheHitRatioPercent: hitRatio,
      avgFirestoreLatencyMs: avgFirestoreLatency,
      avgApiLatencyMs: avgApiLatency,
      recentMetrics: this.metrics.slice(-20)
    };
  }
}

export const perfDiagnostics = new PerformanceDiagnosticsManager();
