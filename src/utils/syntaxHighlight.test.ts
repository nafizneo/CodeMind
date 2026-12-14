import test from 'node:test';
import assert from 'node:assert/strict';
import { isLineInRange, tokenizeLine } from './syntaxHighlight';

test('tokenizeLine highlights TypeScript keywords, types, strings, and comments', () => {
  const tokens = tokenizeLine('export const count: number = 42; // total', 'typescript');
  assert.ok(tokens.some((t) => t.type === 'keyword' && t.value === 'export'));
  assert.ok(tokens.some((t) => t.type === 'keyword' && t.value === 'const'));
  assert.ok(tokens.some((t) => t.type === 'number' && t.value === '42'));
  assert.ok(tokens.some((t) => t.type === 'comment' && t.value === '// total'));
});

test('tokenizeLine highlights Python keywords, decorators, and hash comments', () => {
  const tokens = tokenizeLine('async def dispatch(self): # worker', 'python');
  assert.ok(tokens.some((t) => t.type === 'keyword' && t.value === 'async'));
  assert.ok(tokens.some((t) => t.type === 'keyword' && t.value === 'def'));
  assert.ok(tokens.some((t) => t.type === 'function' && t.value === 'dispatch'));
  assert.ok(tokens.some((t) => t.type === 'comment' && t.value === '# worker'));
});

test('tokenizeLine distinguishes JSON property keys from string values', () => {
  const tokens = tokenizeLine('  "name": "@acme/edge-route-engine",', 'json');
  assert.ok(tokens.some((t) => t.type === 'property' && t.value === '"name"'));
  assert.ok(tokens.some((t) => t.type === 'string' && t.value === '"@acme/edge-route-engine"'));
});

test('isLineInRange handles single lines and inclusive ranges', () => {
  assert.equal(isLineInRange(10, undefined, undefined), false);
  assert.equal(isLineInRange(10, 10), true);
  assert.equal(isLineInRange(11, 10), false);
  assert.equal(isLineInRange(15, 10, 20), true);
  assert.equal(isLineInRange(21, 10, 20), false);
});
