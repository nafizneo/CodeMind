import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countTreeNodes,
  DEFAULT_SETTINGS,
  filterFileTree,
  filterIssues,
  findFileByPath,
  normalizeSettings,
  parseGitHubUrl,
} from './repository';
import { SAMPLE_REPOSITORIES } from '../data/sampleRepositories';

test('parseGitHubUrl accepts valid full URLs, .git URLs, and owner/repo shorthand', () => {
  const full = parseGitHubUrl('https://github.com/vercel/next.js');
  assert.equal(full.valid, true);
  assert.equal(full.owner, 'vercel');
  assert.equal(full.repo, 'next.js');
  assert.equal(full.normalizedUrl, 'https://github.com/vercel/next.js');

  const withGit = parseGitHubUrl('https://github.com/tiangolo/fastapi.git/');
  assert.equal(withGit.valid, true);
  assert.equal(withGit.normalizedUrl, 'https://github.com/tiangolo/fastapi');

  const shorthand = parseGitHubUrl('acme/edge-route-engine');
  assert.equal(shorthand.valid, true);
  assert.equal(shorthand.normalizedUrl, 'https://github.com/acme/edge-route-engine');
});

test('parseGitHubUrl rejects empty, non-GitHub, or incomplete URLs', () => {
  assert.equal(parseGitHubUrl('').valid, false);
  assert.equal(parseGitHubUrl('   ').valid, false);
  assert.equal(parseGitHubUrl('https://gitlab.com/owner/repo').valid, false);
  assert.equal(parseGitHubUrl('https://github.com/only-owner').valid, false);
  assert.equal(parseGitHubUrl('not a valid url').valid, false);
});

test('file tree helpers find files, filter branches, and count nodes accurately', () => {
  const repo = SAMPLE_REPOSITORIES[0];
  const matcher = findFileByPath(repo.tree, 'src/router/matcher.ts');
  assert.ok(matcher);
  assert.equal(matcher.name, 'matcher.ts');

  const filtered = filterFileTree(repo.tree, 'memoryCache');
  assert.equal(filtered.length, 1);
  assert.ok(findFileByPath(filtered, 'src/cache/memoryCache.ts'));
  assert.equal(findFileByPath(filtered, 'src/router/matcher.ts'), null);

  const counts = countTreeNodes(repo.tree);
  assert.equal(counts.files, 6);
  assert.equal(counts.directories, 4);
  assert.ok(counts.lines > 100);
});

test('filterIssues narrows by severity, category, and search query', () => {
  const issues = SAMPLE_REPOSITORIES[0].report.issues;

  const critical = filterIssues(issues, { severity: 'critical' });
  assert.equal(critical.length, 1);
  assert.equal(critical[0].ruleId, 'CM-SEC-014');

  const perf = filterIssues(issues, { category: 'performance' });
  assert.equal(perf.length, 1);
  assert.equal(perf[0].ruleId, 'CM-PERF-008');

  const search = filterIssues(issues, { query: 'FIFO eviction' });
  assert.equal(search.length, 1);
  assert.equal(search[0].filePath, 'src/cache/memoryCache.ts');

  const broadSearch = filterIssues(issues, { query: 'memoryCache' });
  assert.equal(broadSearch.length, 2);
});

test('normalizeSettings clamps out-of-range inputs and trims trailing slashes', () => {
  const normalized = normalizeSettings({
    preferences: {
      ...DEFAULT_SETTINGS.preferences,
      editorFontSize: 14,
      wordWrap: true,
    },
    aiModel: {
      ...DEFAULT_SETTINGS.aiModel,
      temperature: 2.5,
      maxContextTokens: 500,
    },
    api: {
      ...DEFAULT_SETTINGS.api,
      baseUrl: 'http://127.0.0.1:8000///',
      apiPrefix: 'api/v1/',
      timeoutMs: 999999,
      connectionMode: 'backend',
    },
  });

  assert.equal(normalized.preferences.editorFontSize, 14);
  assert.equal(normalized.preferences.wordWrap, true);
  assert.equal(normalized.aiModel.temperature, 1);
  assert.equal(normalized.aiModel.maxContextTokens, 4000);
  assert.equal(normalized.api.baseUrl, 'http://127.0.0.1:8000');
  assert.equal(normalized.api.apiPrefix, '/api/v1');
  assert.equal(normalized.api.timeoutMs, 120000);
  assert.equal(normalized.api.connectionMode, 'backend');
});

test('all sample repository citations reference valid files and line ranges', () => {
  for (const repo of SAMPLE_REPOSITORIES) {
    for (const msg of repo.sampleConversation) {
      if (!msg.citations) continue;
      for (const citation of msg.citations) {
        const file = findFileByPath(repo.tree, citation.filePath);
        assert.ok(file, `Missing file ${citation.filePath} in ${repo.fullName}`);
        const totalLines = file.content?.split('\n').length ?? 0;
        assert.ok(
          citation.startLine >= 1 && citation.endLine <= totalLines,
          `Invalid line range ${citation.startLine}-${citation.endLine} for ${citation.filePath} (max ${totalLines})`
        );
      }
    }
    for (const issue of repo.report.issues) {
      const file = findFileByPath(repo.tree, issue.filePath);
      assert.ok(file, `Missing issue file ${issue.filePath} in ${repo.fullName}`);
      const totalLines = file.content?.split('\n').length ?? 0;
      assert.ok(
        issue.line >= 1 && issue.line <= totalLines,
        `Invalid issue line ${issue.line} for ${issue.filePath} (max ${totalLines})`
      );
    }
  }
});
