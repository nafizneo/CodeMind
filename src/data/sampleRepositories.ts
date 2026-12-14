import type { RepositoryRecord } from '../types/codemind';

const EDGE_MATCHER_CODE = `import { RouteDefinition, MatchResult, RequestContext } from './types';
import { normalizePathname, decodeParamSafe } from './normalize';

export interface CompiledRoute {
  id: string;
  segments: string[];
  hasCatchAll: boolean;
  priority: number;
  definition: RouteDefinition;
}

export class EdgeRouteMatcher {
  private readonly routes: CompiledRoute[];

  constructor(definitions: RouteDefinition[]) {
    this.routes = definitions
      .map((def, idx) => this.compile(def, idx))
      .sort((a, b) => b.priority - a.priority);
  }

  private compile(definition: RouteDefinition, index: number): CompiledRoute {
    const cleaned = normalizePathname(definition.pattern);
    const segments = cleaned === '/' ? [] : cleaned.slice(1).split('/');
    const hasCatchAll = segments.some((seg) => seg.startsWith('[...'));

    let priority = 1000 - index;
    for (const seg of segments) {
      if (!seg.startsWith('[')) priority += 50;
      else if (seg.startsWith('[...')) priority -= 40;
      else priority += 10;
    }

    return {
      id: definition.id,
      segments,
      hasCatchAll,
      priority,
      definition,
    };
  }

  public match(ctx: RequestContext): MatchResult | null {
    const incomingPath = normalizePathname(ctx.pathname);
    const incomingSegments = incomingPath === '/' ? [] : incomingPath.slice(1).split('/');

    for (const route of this.routes) {
      if (route.definition.methods && !route.definition.methods.includes(ctx.method)) {
        continue;
      }

      const params = this.extractParams(route, incomingSegments);
      if (params !== null) {
        return {
          routeId: route.id,
          handler: route.definition.handler,
          params,
          cachePolicy: route.definition.cachePolicy ?? 'bypass',
        };
      }
    }

    return null;
  }

  private extractParams(
    route: CompiledRoute,
    incoming: string[]
  ): Record<string, string> | null {
    if (!route.hasCatchAll && route.segments.length !== incoming.length) {
      return null;
    }

    const params: Record<string, string> = {};
    for (let i = 0; i < route.segments.length; i += 1) {
      const patternSeg = route.segments[i];
      const valueSeg = incoming[i];

      if (patternSeg.startsWith('[...') && patternSeg.endsWith(']')) {
        const key = patternSeg.slice(4, -1);
        params[key] = incoming.slice(i).map(decodeParamSafe).join('/');
        return params;
      }

      if (valueSeg === undefined) return null;

      if (patternSeg.startsWith('[') && patternSeg.endsWith(']')) {
        const key = patternSeg.slice(1, -1);
        params[key] = decodeParamSafe(valueSeg);
        continue;
      }

      if (patternSeg !== valueSeg) return null;
    }

    return params;
  }
}`;

const EDGE_NORMALIZE_CODE = `const DOUBLE_SLASH_RE = /\\/{2,}/g;

export function normalizePathname(rawPath: string): string {
  if (!rawPath || rawPath === '/') return '/';
  const collapsed = rawPath.replace(DOUBLE_SLASH_RE, '/');
  const withLeading = collapsed.startsWith('/') ? collapsed : '/' + collapsed;
  return withLeading.length > 1 && withLeading.endsWith('/')
    ? withLeading.slice(0, -1)
    : withLeading;
}

export function decodeParamSafe(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    // Preserve raw segment when malformed percent-encoding arrives at the edge
    return segment;
  }
}

export function buildCacheKey(method: string, pathname: string, region: string): string {
  const normalized = normalizePathname(pathname);
  return method.toUpperCase() + ':' + region + ':' + normalized;
}`;

const EDGE_CACHE_CODE = `import { CachePolicy, RequestContext } from './types';
import { buildCacheKey } from './normalize';

export interface CacheEntry {
  body: string;
  headers: Record<string, string>;
  expiresAt: number;
  staleUntil: number;
}

export class EdgeMemoryCache {
  private readonly store = new Map<string, CacheEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries = 2000) {
    this.maxEntries = maxEntries;
  }

  public get(ctx: RequestContext): { hit: boolean; stale: boolean; entry?: CacheEntry } {
    const key = buildCacheKey(ctx.method, ctx.pathname, ctx.region);
    const entry = this.store.get(key);
    if (!entry) return { hit: false, stale: false };

    const now = Date.now();
    if (now <= entry.expiresAt) {
      return { hit: true, stale: false, entry };
    }

    if (now <= entry.staleUntil) {
      return { hit: true, stale: true, entry };
    }

    this.store.delete(key);
    return { hit: false, stale: false };
  }

  public set(ctx: RequestContext, policy: CachePolicy, body: string, headers: Record<string, string>): void {
    if (policy === 'bypass') return;
    const key = buildCacheKey(ctx.method, ctx.pathname, ctx.region);
    const ttlMs = policy === 'immutable' ? 3600_000 : 60_000;
    const now = Date.now();

    // Evict oldest entry when capacity is reached
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }

    this.store.set(key, {
      body,
      headers,
      expiresAt: now + ttlMs,
      staleUntil: now + ttlMs + 300_000,
    });
  }
}`;

const EDGE_MIDDLEWARE_CODE = `import { EdgeRouteMatcher } from '../router/matcher';
import { EdgeMemoryCache } from '../cache/memoryCache';
import { RequestContext, EdgeResponse } from '../router/types';

export interface EdgeRuntimeConfig {
  matcher: EdgeRouteMatcher;
  cache: EdgeMemoryCache;
  trustedOrigins: string[];
}

export async function handleEdgeRequest(
  ctx: RequestContext,
  config: EdgeRuntimeConfig
): Promise<EdgeResponse> {
  const matched = config.matcher.match(ctx);
  if (!matched) {
    return {
      status: 404,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'Route not found', path: ctx.pathname }),
    };
  }

  if (ctx.method === 'GET' && matched.cachePolicy !== 'bypass') {
    const cached = config.cache.get(ctx);
    if (cached.hit && cached.entry && !cached.stale) {
      return {
        status: 200,
        headers: { ...cached.entry.headers, 'x-edge-cache': 'HIT' },
        body: cached.entry.body,
      };
    }
  }

  const response = await matched.handler(ctx, matched.params);

  // Reflect origin header for CORS validation
  const reqOrigin = ctx.headers['origin'];
  if (reqOrigin && config.trustedOrigins.includes(reqOrigin)) {
    response.headers['access-control-allow-origin'] = reqOrigin;
  }

  if (ctx.method === 'GET' && response.status === 200) {
    config.cache.set(ctx, matched.cachePolicy, response.body, response.headers);
  }

  return response;
}`;

const EDGE_TYPES_CODE = `export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type CachePolicy = 'bypass' | 'swr' | 'immutable';

export interface RequestContext {
  method: HttpMethod;
  pathname: string;
  region: string;
  headers: Record<string, string>;
}

export interface EdgeResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export type RouteHandler = (
  ctx: RequestContext,
  params: Record<string, string>
) => Promise<EdgeResponse>;

export interface RouteDefinition {
  id: string;
  pattern: string;
  methods?: HttpMethod[];
  cachePolicy?: CachePolicy;
  handler: RouteHandler;
}

export interface MatchResult {
  routeId: string;
  handler: RouteHandler;
  params: Record<string, string>;
  cachePolicy: CachePolicy;
}`;

const EDGE_PACKAGE_JSON = `{
  "name": "@acme/edge-route-engine",
  "version": "2.4.1",
  "type": "module",
  "exports": {
    ".": "./dist/index.js"
  },
  "dependencies": {
    "lru-cache": "^10.4.3",
    "undici": "^6.19.8",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "typescript": "^5.7.2",
    "vitest": "^2.1.5"
  }
}`;

const PY_DISPATCHER_CODE = `from __future__ import annotations
import asyncio
import time
from dataclasses import dataclass
from typing import Awaitable, Callable, Dict, Optional

from .retry import ExponentialBackoff, RetryPolicy


@dataclass(slots=True)
class TaskEnvelope:
    task_id: str
    queue: str
    payload: Dict[str, object]
    attempt: int = 0
    enqueued_at: float = 0.0


class AsyncWorkerDispatcher:
    def __init__(
        self,
        concurrency: int = 16,
        retry_policy: Optional[RetryPolicy] = None,
    ) -> None:
        self._semaphore = asyncio.Semaphore(concurrency)
        self._handlers: Dict[str, Callable[[TaskEnvelope], Awaitable[None]]] = {}
        self._backoff = ExponentialBackoff(retry_policy or RetryPolicy())
        self._dead_letter: list[TaskEnvelope] = []

    def register(
        self,
        queue: str,
        handler: Callable[[TaskEnvelope], Awaitable[None]],
    ) -> None:
        self._handlers[queue] = handler

    async def dispatch(self, envelope: TaskEnvelope) -> bool:
        handler = self._handlers.get(envelope.queue)
        if handler is None:
            raise KeyError(f"No registered handler for queue '{envelope.queue}'")

        async with self._semaphore:
            while True:
                envelope.attempt += 1
                try:
                    await handler(envelope)
                    return True
                except Exception:
                    if not self._backoff.should_retry(envelope.attempt):
                        self._dead_letter.append(envelope)
                        return False
                    delay = self._backoff.compute_delay(envelope.attempt)
                    await asyncio.sleep(delay)

    def dead_letter_count(self) -> int:
        return len(self._dead_letter)
`;

const PY_RETRY_CODE = `from dataclasses import dataclass
import random


@dataclass(frozen=True)
class RetryPolicy:
    max_attempts: int = 4
    base_delay_seconds: float = 0.25
    max_delay_seconds: float = 15.0
    jitter_ratio: float = 0.2


class ExponentialBackoff:
    def __init__(self, policy: RetryPolicy) -> None:
        self._policy = policy

    def should_retry(self, attempt: int) -> bool:
        return attempt < self._policy.max_attempts

    def compute_delay(self, attempt: int) -> float:
        raw = self._policy.base_delay_seconds * (2 ** max(0, attempt - 1))
        capped = min(raw, self._policy.max_delay_seconds)
        spread = capped * self._policy.jitter_ratio
        return max(0.0, capped + random.uniform(-spread, spread))
`;

const PY_API_CODE = `from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .dispatcher import AsyncWorkerDispatcher, TaskEnvelope

app = FastAPI(title="Async Task Mesh", version="1.3.0")
dispatcher = AsyncWorkerDispatcher(concurrency=32)


class EnqueueRequest(BaseModel):
    task_id: str = Field(..., min_length=3)
    queue: str = Field(..., min_length=2)
    payload: dict[str, object]


@app.get("/health")
async def health_check() -> dict[str, object]:
    return {
        "status": "ok",
        "dead_letter_depth": dispatcher.dead_letter_count(),
    }


@app.post("/v1/tasks/enqueue")
async def enqueue_task(req: EnqueueRequest) -> dict[str, object]:
    envelope = TaskEnvelope(
        task_id=req.task_id,
        queue=req.queue,
        payload=req.payload,
    )
    try:
        completed = await dispatcher.dispatch(envelope)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    return {
        "task_id": envelope.task_id,
        "completed": completed,
        "attempts": envelope.attempt,
    }
`;

const GO_LEDGER_CODE = `package settlement

import (
	"context"
	"errors"
	"fmt"
	"sync"
)

var (
	ErrUnbalancedEntry = errors.New("ledger entry debits and credits must balance")
	ErrDuplicateKey    = errors.New("idempotency key already committed")
)

type Posting struct {
	AccountID string
	Amount    int64 // Positive for debit, negative for credit (minor currency units)
	Currency  string
}

type JournalEntry struct {
	IdempotencyKey string
	Reference      string
	Postings       []Posting
}

type LedgerService struct {
	mu        sync.Mutex
	committed map[string]JournalEntry
	balances  map[string]int64
}

func NewLedgerService() *LedgerService {
	return &LedgerService{
		committed: make(map[string]JournalEntry),
		balances:  make(map[string]int64),
	}
}

func ValidateEntry(entry JournalEntry) error {
	if len(entry.Postings) < 2 {
		return fmt.Errorf("%w: at least two postings required", ErrUnbalancedEntry)
	}
	var sum int64
	currency := entry.Postings[0].Currency
	for _, p := range entry.Postings {
		if p.Currency != currency {
			return fmt.Errorf("mixed currency posting: %s vs %s", p.Currency, currency)
		}
		sum += p.Amount
	}
	if sum != 0 {
		return fmt.Errorf("%w: net delta %d", ErrUnbalancedEntry, sum)
	}
	return nil
}

func (s *LedgerService) Commit(ctx context.Context, entry JournalEntry) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if err := ValidateEntry(entry); err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.committed[entry.IdempotencyKey]; exists {
		return ErrDuplicateKey
	}

	for _, p := range entry.Postings {
		s.balances[p.AccountID] += p.Amount
	}
	s.committed[entry.IdempotencyKey] = entry
	return nil
}
`;

const GO_SQL_CODE = `-- Double-entry immutable journal schema
CREATE TABLE journal_entries (
  id UUID PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  reference TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ledger_postings (
  id BIGSERIAL PRIMARY KEY,
  entry_id UUID NOT NULL REFERENCES journal_entries(id),
  account_id TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  amount_minor BIGINT NOT NULL,
  CONSTRAINT non_zero_posting CHECK (amount_minor <> 0)
);

CREATE INDEX idx_postings_account_id ON ledger_postings(account_id);
`;

export const SAMPLE_REPOSITORIES: RepositoryRecord[] = [
  {
    id: 'sample-edge-route-engine',
    origin: 'sample',
    owner: 'acme',
    name: 'edge-route-engine',
    fullName: 'acme/edge-route-engine',
    url: 'https://github.com/acme/edge-route-engine',
    description:
      'Low-latency HTTP route compiler, parameter normalizer, and stale-while-revalidate edge cache middleware written in TypeScript.',
    defaultBranch: 'main',
    commitSha: '9f4c2a1',
    license: 'MIT',
    analyzedAt: 'Sample snapshot · Dec 13, 2026',
    primaryLanguage: 'TypeScript',
    languages: [
      { name: 'TypeScript', percentage: 82.4, files: 24, lines: 3420, color: '#60a5fa' },
      { name: 'JSON', percentage: 10.2, files: 4, lines: 424, color: '#94a3b8' },
      { name: 'YAML', percentage: 4.8, files: 2, lines: 198, color: '#a78bfa' },
      { name: 'Markdown', percentage: 2.6, files: 2, lines: 108, color: '#71717a' },
    ],
    stats: {
      totalFiles: 32,
      totalDirectories: 8,
      totalLines: 4150,
      avgFileLines: 130,
      testFiles: 9,
      largestFile: {
        path: 'src/router/matcher.ts',
        lines: EDGE_MATCHER_CODE.split('\n').length,
      },
    },
    defaultFilePath: 'src/router/matcher.ts',
    tree: [
      {
        id: 'dir-src',
        name: 'src',
        path: 'src',
        type: 'directory',
        children: [
          {
            id: 'dir-router',
            name: 'router',
            path: 'src/router',
            type: 'directory',
            children: [
              {
                id: 'file-matcher',
                name: 'matcher.ts',
                path: 'src/router/matcher.ts',
                type: 'file',
                language: 'typescript',
                sizeBytes: 2740,
                lines: EDGE_MATCHER_CODE.split('\n').length,
                content: EDGE_MATCHER_CODE,
                symbols: [
                  { name: 'CompiledRoute', kind: 'interface', line: 4, signature: 'interface CompiledRoute' },
                  { name: 'EdgeRouteMatcher', kind: 'class', line: 12, signature: 'class EdgeRouteMatcher' },
                  { name: 'compile', kind: 'method', line: 21, signature: 'compile(definition, index): CompiledRoute' },
                  { name: 'match', kind: 'method', line: 42, signature: 'match(ctx: RequestContext): MatchResult | null' },
                  { name: 'extractParams', kind: 'method', line: 64, signature: 'extractParams(route, incoming): Record<string, string> | null' },
                ],
              },
              {
                id: 'file-normalize',
                name: 'normalize.ts',
                path: 'src/router/normalize.ts',
                type: 'file',
                language: 'typescript',
                sizeBytes: 785,
                lines: EDGE_NORMALIZE_CODE.split('\n').length,
                content: EDGE_NORMALIZE_CODE,
                symbols: [
                  { name: 'normalizePathname', kind: 'function', line: 3, signature: 'normalizePathname(rawPath: string): string' },
                  { name: 'decodeParamSafe', kind: 'function', line: 12, signature: 'decodeParamSafe(segment: string): string' },
                  { name: 'buildCacheKey', kind: 'function', line: 21, signature: 'buildCacheKey(method, pathname, region): string' },
                ],
              },
              {
                id: 'file-types',
                name: 'types.ts',
                path: 'src/router/types.ts',
                type: 'file',
                language: 'typescript',
                sizeBytes: 640,
                lines: EDGE_TYPES_CODE.split('\n').length,
                content: EDGE_TYPES_CODE,
                symbols: [
                  { name: 'HttpMethod', kind: 'type', line: 1, signature: "type HttpMethod = 'GET' | 'POST' | ..." },
                  { name: 'CachePolicy', kind: 'type', line: 2, signature: "type CachePolicy = 'bypass' | 'swr' | 'immutable'" },
                  { name: 'RequestContext', kind: 'interface', line: 4, signature: 'interface RequestContext' },
                  { name: 'EdgeResponse', kind: 'interface', line: 11, signature: 'interface EdgeResponse' },
                  { name: 'RouteDefinition', kind: 'interface', line: 22, signature: 'interface RouteDefinition' },
                  { name: 'MatchResult', kind: 'interface', line: 30, signature: 'interface MatchResult' },
                ],
              },
            ],
          },
          {
            id: 'dir-cache',
            name: 'cache',
            path: 'src/cache',
            type: 'directory',
            children: [
              {
                id: 'file-cache',
                name: 'memoryCache.ts',
                path: 'src/cache/memoryCache.ts',
                type: 'file',
                language: 'typescript',
                sizeBytes: 1580,
                lines: EDGE_CACHE_CODE.split('\n').length,
                content: EDGE_CACHE_CODE,
                symbols: [
                  { name: 'CacheEntry', kind: 'interface', line: 4, signature: 'interface CacheEntry' },
                  { name: 'EdgeMemoryCache', kind: 'class', line: 11, signature: 'class EdgeMemoryCache' },
                  { name: 'get', kind: 'method', line: 19, signature: 'get(ctx: RequestContext)' },
                  { name: 'set', kind: 'method', line: 37, signature: 'set(ctx, policy, body, headers): void' },
                ],
              },
            ],
          },
          {
            id: 'dir-runtime',
            name: 'runtime',
            path: 'src/runtime',
            type: 'directory',
            children: [
              {
                id: 'file-middleware',
                name: 'middleware.ts',
                path: 'src/runtime/middleware.ts',
                type: 'file',
                language: 'typescript',
                sizeBytes: 1410,
                lines: EDGE_MIDDLEWARE_CODE.split('\n').length,
                content: EDGE_MIDDLEWARE_CODE,
                symbols: [
                  { name: 'EdgeRuntimeConfig', kind: 'interface', line: 5, signature: 'interface EdgeRuntimeConfig' },
                  { name: 'handleEdgeRequest', kind: 'function', line: 11, signature: 'async handleEdgeRequest(ctx, config): Promise<EdgeResponse>' },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'file-pkg',
        name: 'package.json',
        path: 'package.json',
        type: 'file',
        language: 'json',
        sizeBytes: 340,
        lines: EDGE_PACKAGE_JSON.split('\n').length,
        content: EDGE_PACKAGE_JSON,
        symbols: [],
      },
    ],
    sampleConversation: [
      {
        id: 'msg-edge-1',
        role: 'user',
        content: 'How does route priority resolution work when static and catch-all patterns overlap?',
        timestamp: 'Sample exchange',
        origin: 'sample',
      },
      {
        id: 'msg-edge-2',
        role: 'assistant',
        origin: 'sample',
        timestamp: 'Sample reference',
        content:
          'EdgeRouteMatcher pre-computes a numeric priority during route compilation and sorts all routes in descending priority order inside the constructor. Static segments add +50 points, single dynamic segments ([param]) add +10, and catch-all segments ([...slug]) subtract 40, ensuring exact paths always win over wildcard handlers.',
        citations: [
          {
            filePath: 'src/router/matcher.ts',
            startLine: 21,
            endLine: 40,
            symbol: 'EdgeRouteMatcher.compile',
            excerpt: 'Static segments add +50 priority while catch-all segments apply -40 before sorting.',
          },
          {
            filePath: 'src/router/matcher.ts',
            startLine: 42,
            endLine: 61,
            symbol: 'EdgeRouteMatcher.match',
            excerpt: 'Iterates pre-sorted routes sequentially and returns the first method + parameter match.',
          },
        ],
        snippets: [
          {
            language: 'typescript',
            title: 'Priority weighting in src/router/matcher.ts',
            code: `let priority = 1000 - index;
for (const seg of segments) {
  if (!seg.startsWith('[')) priority += 50;
  else if (seg.startsWith('[...')) priority -= 40;
  else priority += 10;
}`,
          },
        ],
      },
    ],
    sampleReferences: [
      {
        id: 'ref-edge-cache',
        question: 'Where are stale-while-revalidate responses evaluated during request handling?',
        answer:
          'EdgeMemoryCache.get evaluates both expiresAt and staleUntil timestamps and returns a { hit, stale, entry } tuple. However, handleEdgeRequest currently only serves fresh (!cached.stale) entries and bypasses background revalidation for stale entries.',
        citations: [
          {
            filePath: 'src/cache/memoryCache.ts',
            startLine: 19,
            endLine: 35,
            symbol: 'EdgeMemoryCache.get',
            excerpt: 'Checks expiresAt first, then falls back to staleUntil window before evicting.',
          },
          {
            filePath: 'src/runtime/middleware.ts',
            startLine: 24,
            endLine: 33,
            symbol: 'handleEdgeRequest',
            excerpt: 'Checks !cached.stale before returning an edge cache HIT response.',
          },
        ],
      },
      {
        id: 'ref-edge-cors',
        question: 'How does the middleware validate CORS origins?',
        answer:
          'After invoking the matched route handler, handleEdgeRequest checks the incoming origin header against config.trustedOrigins using exact membership lookup before setting access-control-allow-origin.',
        citations: [
          {
            filePath: 'src/runtime/middleware.ts',
            startLine: 37,
            endLine: 41,
            symbol: 'handleEdgeRequest',
            excerpt: 'Verifies origin against trustedOrigins allowlist before attaching the CORS header.',
          },
        ],
      },
    ],
    report: {
      origin: 'sample',
      generatedAt: 'Sample fixture · Not live static analysis',
      qualityMetrics: {
        maintainabilityIndex: 84,
        avgCyclomaticComplexity: 3.8,
        estimatedTestCoverage: 78,
        duplicateBlockPercent: 1.9,
        technicalDebtHours: 6.5,
      },
      issues: [
        {
          id: 'iss-edge-1',
          title: 'Missing Vary: Origin header when dynamically reflecting CORS origin',
          severity: 'critical',
          category: 'security',
          filePath: 'src/runtime/middleware.ts',
          line: 39,
          ruleId: 'CM-SEC-014',
          description:
            'Setting access-control-allow-origin dynamically from request headers without appending Vary: Origin allows shared edge caches to serve one origin’s CORS header to another origin.',
          recommendation:
            'Always include Vary: Origin in response headers whenever CORS reflection runs, or key the cache entry on Origin.',
          language: 'typescript',
          snippet: `if (reqOrigin && config.trustedOrigins.includes(reqOrigin)) {
  response.headers['access-control-allow-origin'] = reqOrigin;
  response.headers['vary'] = 'Origin';
}`,
        },
        {
          id: 'iss-edge-2',
          title: 'Stale cache entries are never served while revalidating',
          severity: 'warning',
          category: 'performance',
          filePath: 'src/runtime/middleware.ts',
          line: 26,
          ruleId: 'CM-PERF-008',
          description:
            'EdgeMemoryCache tracks a 5-minute staleUntil window, but handleEdgeRequest skips returning cached entries when cached.stale is true, negating stale-while-revalidate latency benefits.',
          recommendation:
            'Return stale entries with an x-edge-cache: STALE header and trigger asynchronous revalidation via waitUntil.',
          language: 'typescript',
          snippet: `if (cached.hit && cached.entry) {
  if (cached.stale) {
    queueRevalidation(ctx, matched, config.cache);
  }
  return { status: 200, headers: { ...cached.entry.headers }, body: cached.entry.body };
}`,
        },
        {
          id: 'iss-edge-3',
          title: 'FIFO eviction used instead of true LRU access promotion',
          severity: 'info',
          category: 'maintainability',
          filePath: 'src/cache/memoryCache.ts',
          line: 43,
          ruleId: 'CM-MNT-021',
          description:
            'Map insertion order evicts the oldest written key even if it is the most frequently accessed route. Promote hot entries on read or delegate to the installed lru-cache dependency.',
          recommendation:
            'Re-insert keys on cache hit or use the existing lru-cache package declared in package.json.',
          language: 'typescript',
          snippet: `this.store.delete(key);
this.store.set(key, entry); // Promotes key to most-recently-used`,
        },
      ],
      dependencies: [
        {
          name: 'lru-cache',
          version: '10.4.3',
          latestVersion: '11.0.2',
          ecosystem: 'npm',
          license: 'ISC',
          scope: 'runtime',
          status: 'outdated',
          note: 'Declared in package.json but unused in EdgeMemoryCache.',
        },
        {
          name: 'undici',
          version: '6.19.8',
          latestVersion: '6.21.1',
          ecosystem: 'npm',
          license: 'MIT',
          scope: 'runtime',
          status: 'advisory',
          note: 'Sample note: patch release includes HTTP header parsing hardening.',
        },
        {
          name: 'zod',
          version: '3.23.8',
          latestVersion: '3.23.8',
          ecosystem: 'npm',
          license: 'MIT',
          scope: 'runtime',
          status: 'current',
        },
        {
          name: 'typescript',
          version: '5.7.2',
          latestVersion: '5.7.2',
          ecosystem: 'npm',
          license: 'Apache-2.0',
          scope: 'dev',
          status: 'current',
        },
      ],
      layers: [
        {
          name: 'Runtime Entry',
          directory: 'src/runtime',
          responsibility: 'Orchestrates request lifecycle, cache lookup, handler invocation, and CORS headers.',
          fileCount: 4,
          outboundDependencies: ['src/router', 'src/cache'],
        },
        {
          name: 'Route Compiler & Matcher',
          directory: 'src/router',
          responsibility: 'Compiles path templates, assigns precedence weights, and decodes parameters.',
          fileCount: 11,
          outboundDependencies: [],
        },
        {
          name: 'Edge Cache Store',
          directory: 'src/cache',
          responsibility: 'Stores serialized responses with TTL and stale-while-revalidate metadata.',
          fileCount: 6,
          outboundDependencies: ['src/router/normalize.ts'],
        },
      ],
      insights: [
        {
          id: 'ins-edge-1',
          title: 'Clean unidirectional dependency graph between runtime and router',
          summary:
            'The routing module has zero upward imports from runtime or caching layers, making it straightforward to benchmark and deploy across isolated edge workers.',
          impact: 'high',
          relatedPaths: ['src/router/matcher.ts', 'src/runtime/middleware.ts'],
        },
        {
          id: 'ins-edge-2',
          title: 'Cache key normalization does not partition by Vary headers',
          summary:
            'buildCacheKey encodes HTTP method, pathname, and region, but omits request headers such as Origin or Accept-Encoding that alter serialized payloads.',
          impact: 'medium',
          relatedPaths: ['src/router/normalize.ts', 'src/cache/memoryCache.ts'],
        },
      ],
    },
  },
  {
    id: 'sample-async-task-mesh',
    origin: 'sample',
    owner: 'acme',
    name: 'async-task-mesh',
    fullName: 'acme/async-task-mesh',
    url: 'https://github.com/acme/async-task-mesh',
    description:
      'Concurrency-bounded Python FastAPI task dispatcher with exponential jitter backoff and in-memory dead-letter inspection.',
    defaultBranch: 'main',
    commitSha: '4c81e0b',
    license: 'Apache-2.0',
    analyzedAt: 'Sample snapshot · Dec 12, 2026',
    primaryLanguage: 'Python',
    languages: [
      { name: 'Python', percentage: 86.1, files: 19, lines: 2680, color: '#38bdf8' },
      { name: 'YAML', percentage: 8.4, files: 3, lines: 262, color: '#a78bfa' },
      { name: 'Markdown', percentage: 5.5, files: 2, lines: 171, color: '#71717a' },
    ],
    stats: {
      totalFiles: 24,
      totalDirectories: 6,
      totalLines: 3113,
      avgFileLines: 130,
      testFiles: 7,
      largestFile: {
        path: 'worker/dispatcher.py',
        lines: PY_DISPATCHER_CODE.split('\n').length,
      },
    },
    defaultFilePath: 'worker/dispatcher.py',
    tree: [
      {
        id: 'py-dir-worker',
        name: 'worker',
        path: 'worker',
        type: 'directory',
        children: [
          {
            id: 'py-file-dispatcher',
            name: 'dispatcher.py',
            path: 'worker/dispatcher.py',
            type: 'file',
            language: 'python',
            sizeBytes: 1620,
            lines: PY_DISPATCHER_CODE.split('\n').length,
            content: PY_DISPATCHER_CODE,
            symbols: [
              { name: 'TaskEnvelope', kind: 'class', line: 11, signature: 'class TaskEnvelope' },
              { name: 'AsyncWorkerDispatcher', kind: 'class', line: 19, signature: 'class AsyncWorkerDispatcher' },
              { name: 'register', kind: 'method', line: 30, signature: 'register(self, queue, handler)' },
              { name: 'dispatch', kind: 'method', line: 37, signature: 'async def dispatch(self, envelope) -> bool' },
              { name: 'dead_letter_count', kind: 'method', line: 55, signature: 'dead_letter_count(self) -> int' },
            ],
          },
          {
            id: 'py-file-retry',
            name: 'retry.py',
            path: 'worker/retry.py',
            type: 'file',
            language: 'python',
            sizeBytes: 690,
            lines: PY_RETRY_CODE.split('\n').length,
            content: PY_RETRY_CODE,
            symbols: [
              { name: 'RetryPolicy', kind: 'class', line: 6, signature: 'class RetryPolicy' },
              { name: 'ExponentialBackoff', kind: 'class', line: 13, signature: 'class ExponentialBackoff' },
              { name: 'should_retry', kind: 'method', line: 17, signature: 'should_retry(self, attempt: int) -> bool' },
              { name: 'compute_delay', kind: 'method', line: 20, signature: 'compute_delay(self, attempt: int) -> float' },
            ],
          },
          {
            id: 'py-file-api',
            name: 'api.py',
            path: 'worker/api.py',
            type: 'file',
            language: 'python',
            sizeBytes: 1020,
            lines: PY_API_CODE.split('\n').length,
            content: PY_API_CODE,
            symbols: [
              { name: 'EnqueueRequest', kind: 'class', line: 10, signature: 'class EnqueueRequest(BaseModel)' },
              { name: 'health_check', kind: 'function', line: 17, signature: 'async def health_check()' },
              { name: 'enqueue_task', kind: 'function', line: 25, signature: 'async def enqueue_task(req: EnqueueRequest)' },
            ],
          },
        ],
      },
    ],
    sampleConversation: [
      {
        id: 'msg-py-1',
        role: 'user',
        content: 'How does AsyncWorkerDispatcher limit concurrent jobs and handle failures?',
        timestamp: 'Sample exchange',
        origin: 'sample',
      },
      {
        id: 'msg-py-2',
        role: 'assistant',
        origin: 'sample',
        timestamp: 'Sample reference',
        content:
          'AsyncWorkerDispatcher guards task execution using an asyncio.Semaphore initialized with the concurrency limit. When a handler raises an exception, it consults ExponentialBackoff.should_retry and sleeps with randomized jitter before retrying, or appends the envelope to _dead_letter once max_attempts is reached.',
        citations: [
          {
            filePath: 'worker/dispatcher.py',
            startLine: 37,
            endLine: 53,
            symbol: 'AsyncWorkerDispatcher.dispatch',
            excerpt: 'Acquires _semaphore and runs retry loop until handler succeeds or moves to dead-letter queue.',
          },
          {
            filePath: 'worker/retry.py',
            startLine: 20,
            endLine: 24,
            symbol: 'ExponentialBackoff.compute_delay',
            excerpt: 'Computes capped exponential delay with +/- jitter_ratio spread.',
          },
        ],
      },
    ],
    sampleReferences: [
      {
        id: 'ref-py-semaphore',
        question: 'Does holding the semaphore during retry backoff reduce throughput?',
        answer:
          'Yes. In worker/dispatcher.py, await asyncio.sleep(delay) executes inside the async with self._semaphore block, meaning a failing task occupies a worker slot while sleeping between retries.',
        citations: [
          {
            filePath: 'worker/dispatcher.py',
            startLine: 42,
            endLine: 53,
            symbol: 'AsyncWorkerDispatcher.dispatch',
            excerpt: 'asyncio.sleep(delay) runs while holding the concurrency semaphore.',
          },
        ],
      },
    ],
    report: {
      origin: 'sample',
      generatedAt: 'Sample fixture · Not live static analysis',
      qualityMetrics: {
        maintainabilityIndex: 79,
        avgCyclomaticComplexity: 4.1,
        estimatedTestCoverage: 72,
        duplicateBlockPercent: 1.2,
        technicalDebtHours: 8.0,
      },
      issues: [
        {
          id: 'iss-py-1',
          title: 'Concurrency semaphore held during retry sleep intervals',
          severity: 'critical',
          category: 'performance',
          filePath: 'worker/dispatcher.py',
          line: 53,
          ruleId: 'CM-PERF-104',
          description:
            'Sleeping inside the semaphore context starves healthy tasks whenever downstream dependencies experience transient latency or outage spikes.',
          recommendation:
            'Acquire the semaphore strictly around the handler invocation and release it prior to awaiting retry backoff.',
          language: 'python',
          snippet: `async with self._semaphore:
    await handler(envelope)`,
        },
        {
          id: 'iss-py-2',
          title: 'Unbounded in-memory dead-letter list can leak memory',
          severity: 'warning',
          category: 'reliability',
          filePath: 'worker/dispatcher.py',
          line: 50,
          ruleId: 'CM-REL-019',
          description:
            'self._dead_letter grows without bound during prolonged outages and loses failed envelopes on process restart.',
          recommendation:
            'Persist dead-letter envelopes to durable storage or bound memory with collections.deque(maxlen=...).',
          language: 'python',
          snippet: `from collections import deque
self._dead_letter: deque[TaskEnvelope] = deque(maxlen=1000)`,
        },
      ],
      dependencies: [
        {
          name: 'fastapi',
          version: '0.115.4',
          latestVersion: '0.115.6',
          ecosystem: 'PyPI',
          license: 'MIT',
          scope: 'runtime',
          status: 'outdated',
        },
        {
          name: 'pydantic',
          version: '2.9.2',
          latestVersion: '2.9.2',
          ecosystem: 'PyPI',
          license: 'MIT',
          scope: 'runtime',
          status: 'current',
        },
        {
          name: 'uvicorn',
          version: '0.32.0',
          latestVersion: '0.32.0',
          ecosystem: 'PyPI',
          license: 'BSD-3-Clause',
          scope: 'runtime',
          status: 'current',
        },
      ],
      layers: [
        {
          name: 'HTTP Ingress',
          directory: 'worker/api.py',
          responsibility: 'Validates task enqueue payloads with Pydantic and exposes health telemetry.',
          fileCount: 2,
          outboundDependencies: ['worker/dispatcher.py'],
        },
        {
          name: 'Dispatch & Retry Core',
          directory: 'worker/',
          responsibility: 'Coordinates bounded concurrency and jittered exponential retries.',
          fileCount: 7,
          outboundDependencies: [],
        },
      ],
      insights: [
        {
          id: 'ins-py-1',
          title: 'HTTP request lifecycle blocks on full task completion',
          summary:
            'enqueue_task awaits dispatcher.dispatch inline, coupling HTTP client timeouts to multi-attempt retry durations.',
          impact: 'high',
          relatedPaths: ['worker/api.py', 'worker/dispatcher.py'],
        },
      ],
    },
  },
  {
    id: 'sample-ledger-settlement-core',
    origin: 'sample',
    owner: 'acme',
    name: 'ledger-settlement-core',
    fullName: 'acme/ledger-settlement-core',
    url: 'https://github.com/acme/ledger-settlement-core',
    description:
      'Idempotent double-entry accounting engine and immutable PostgreSQL posting schema built in Go.',
    defaultBranch: 'main',
    commitSha: 'e17d94a',
    license: 'BSD-3-Clause',
    analyzedAt: 'Sample snapshot · Dec 10, 2026',
    primaryLanguage: 'Go',
    languages: [
      { name: 'Go', percentage: 79.5, files: 16, lines: 2490, color: '#22d3ee' },
      { name: 'SQL', percentage: 15.8, files: 5, lines: 495, color: '#f59e0b' },
      { name: 'Markdown', percentage: 4.7, files: 2, lines: 147, color: '#71717a' },
    ],
    stats: {
      totalFiles: 23,
      totalDirectories: 5,
      totalLines: 3132,
      avgFileLines: 136,
      testFiles: 8,
      largestFile: {
        path: 'internal/settlement/ledger.go',
        lines: GO_LEDGER_CODE.split('\n').length,
      },
    },
    defaultFilePath: 'internal/settlement/ledger.go',
    tree: [
      {
        id: 'go-dir-internal',
        name: 'internal',
        path: 'internal',
        type: 'directory',
        children: [
          {
            id: 'go-dir-settlement',
            name: 'settlement',
            path: 'internal/settlement',
            type: 'directory',
            children: [
              {
                id: 'go-file-ledger',
                name: 'ledger.go',
                path: 'internal/settlement/ledger.go',
                type: 'file',
                language: 'go',
                sizeBytes: 1740,
                lines: GO_LEDGER_CODE.split('\n').length,
                content: GO_LEDGER_CODE,
                symbols: [
                  { name: 'Posting', kind: 'type', line: 15, signature: 'type Posting struct' },
                  { name: 'JournalEntry', kind: 'type', line: 21, signature: 'type JournalEntry struct' },
                  { name: 'LedgerService', kind: 'type', line: 27, signature: 'type LedgerService struct' },
                  { name: 'NewLedgerService', kind: 'function', line: 33, signature: 'func NewLedgerService() *LedgerService' },
                  { name: 'ValidateEntry', kind: 'function', line: 40, signature: 'func ValidateEntry(entry JournalEntry) error' },
                  { name: 'Commit', kind: 'method', line: 58, signature: 'func (s *LedgerService) Commit(ctx, entry) error' },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'go-dir-migrations',
        name: 'migrations',
        path: 'migrations',
        type: 'directory',
        children: [
          {
            id: 'go-file-sql',
            name: '001_journal_schema.sql',
            path: 'migrations/001_journal_schema.sql',
            type: 'file',
            language: 'sql',
            sizeBytes: 510,
            lines: GO_SQL_CODE.split('\n').length,
            content: GO_SQL_CODE,
            symbols: [],
          },
        ],
      },
    ],
    sampleConversation: [
      {
        id: 'msg-go-1',
        role: 'user',
        content: 'How does LedgerService enforce zero-sum balance invariants and idempotency?',
        timestamp: 'Sample exchange',
        origin: 'sample',
      },
      {
        id: 'msg-go-2',
        role: 'assistant',
        origin: 'sample',
        timestamp: 'Sample reference',
        content:
          'ValidateEntry verifies that every JournalEntry contains at least two postings in a single currency whose minor-unit amounts sum strictly to zero. Commit then acquires a mutex lock, rejects duplicate idempotency keys via s.committed, and applies balance updates atomically.',
        citations: [
          {
            filePath: 'internal/settlement/ledger.go',
            startLine: 40,
            endLine: 56,
            symbol: 'ValidateEntry',
            excerpt: 'Ensures single currency across postings and checks sum == 0.',
          },
          {
            filePath: 'internal/settlement/ledger.go',
            startLine: 58,
            endLine: 77,
            symbol: 'LedgerService.Commit',
            excerpt: 'Guards idempotency key lookup and balance mutation with sync.Mutex.',
          },
        ],
      },
    ],
    sampleReferences: [
      {
        id: 'ref-go-schema',
        question: 'What constraints exist in the SQL posting schema?',
        answer:
          'journal_entries enforces a UNIQUE constraint on idempotency_key, and ledger_postings enforces a CHECK constraint rejecting zero-value postings while referencing journal_entries(id).',
        citations: [
          {
            filePath: 'migrations/001_journal_schema.sql',
            startLine: 2,
            endLine: 16,
            excerpt: 'Defines UNIQUE idempotency_key and non_zero_posting CHECK constraint.',
          },
        ],
      },
    ],
    report: {
      origin: 'sample',
      generatedAt: 'Sample fixture · Not live static analysis',
      qualityMetrics: {
        maintainabilityIndex: 88,
        avgCyclomaticComplexity: 3.1,
        estimatedTestCoverage: 86,
        duplicateBlockPercent: 0.8,
        technicalDebtHours: 3.5,
      },
      issues: [
        {
          id: 'iss-go-1',
          title: 'Global mutex serializes unrelated account settlements',
          severity: 'warning',
          category: 'performance',
          filePath: 'internal/settlement/ledger.go',
          line: 66,
          ruleId: 'CM-PERF-201',
          description:
            'A single service-wide sync.Mutex locks all commits regardless of whether entries touch disjoint accounts.',
          recommendation:
            'Delegate concurrency control to database row-level locking ordered by account_id when backing with PostgreSQL.',
          language: 'go',
          snippet: `// Order account locks deterministically to prevent deadlocks
SELECT account_id FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE;`,
        },
        {
          id: 'iss-go-2',
          title: 'Empty IdempotencyKey is accepted by Commit',
          severity: 'critical',
          category: 'reliability',
          filePath: 'internal/settlement/ledger.go',
          line: 69,
          ruleId: 'CM-REL-042',
          description:
            'ValidateEntry does not reject blank IdempotencyKey values, causing the first blank commit to block all subsequent callers that omit a key.',
          recommendation:
            'Require a non-empty IdempotencyKey inside ValidateEntry prior to acquiring locks.',
          language: 'go',
          snippet: `if strings.TrimSpace(entry.IdempotencyKey) == "" {
  return errors.New("idempotency key is required")
}`,
        },
      ],
      dependencies: [
        {
          name: 'github.com/jackc/pgx/v5',
          version: '5.7.1',
          latestVersion: '5.7.1',
          ecosystem: 'Go',
          license: 'MIT',
          scope: 'runtime',
          status: 'current',
        },
        {
          name: 'github.com/google/uuid',
          version: '1.6.0',
          latestVersion: '1.6.0',
          ecosystem: 'Go',
          license: 'BSD-3-Clause',
          scope: 'runtime',
          status: 'current',
        },
      ],
      layers: [
        {
          name: 'Settlement Domain',
          directory: 'internal/settlement',
          responsibility: 'Enforces double-entry invariants, currency checks, and idempotent commits.',
          fileCount: 10,
          outboundDependencies: [],
        },
        {
          name: 'Schema Migrations',
          directory: 'migrations',
          responsibility: 'Immutable journal and posting DDL with relational integrity checks.',
          fileCount: 5,
          outboundDependencies: [],
        },
      ],
      insights: [
        {
          id: 'ins-go-1',
          title: 'Integer minor-unit representation avoids floating-point drift',
          summary:
            'All posting amounts use int64 in Go and BIGINT in SQL, keeping monetary arithmetic deterministic across serialization boundaries.',
          impact: 'high',
          relatedPaths: ['internal/settlement/ledger.go', 'migrations/001_journal_schema.sql'],
        },
      ],
    },
  },
];
