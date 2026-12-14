export type TokenType =
  | 'keyword'
  | 'type'
  | 'string'
  | 'number'
  | 'comment'
  | 'function'
  | 'operator'
  | 'property'
  | 'plain';

export interface HighlightToken {
  type: TokenType;
  value: string;
}

const TS_KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'async', 'await', 'function', 'return',
  'const', 'let', 'var', 'if', 'else', 'for', 'of', 'in', 'while', 'switch',
  'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new',
  'class', 'extends', 'implements', 'interface', 'type', 'enum', 'readonly',
  'private', 'public', 'protected', 'static', 'as', 'typeof', 'keyof', 'void',
  'null', 'undefined', 'true', 'false',
]);

const PY_KEYWORDS = new Set([
  'def', 'class', 'return', 'import', 'from', 'as', 'async', 'await', 'if',
  'elif', 'else', 'for', 'in', 'while', 'try', 'except', 'finally', 'raise',
  'with', 'yield', 'lambda', 'pass', 'break', 'continue', 'and', 'or', 'not',
  'is', 'None', 'True', 'False', 'self',
]);

const GO_KEYWORDS = new Set([
  'package', 'import', 'func', 'return', 'type', 'struct', 'interface', 'map',
  'chan', 'go', 'defer', 'select', 'case', 'default', 'if', 'else', 'for',
  'range', 'switch', 'break', 'continue', 'var', 'const', 'nil', 'true',
  'false', 'error', 'context',
]);

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE', 'CREATE', 'TABLE', 'INDEX', 'ON', 'JOIN', 'LEFT', 'INNER',
  'GROUP', 'BY', 'ORDER', 'LIMIT', 'AS', 'AND', 'OR', 'NOT', 'NULL',
  'PRIMARY', 'KEY', 'REFERENCES', 'CONSTRAINT', 'CHECK', 'UNIQUE', 'BEGIN',
  'COMMIT', 'ROLLBACK', 'WITH', 'RETURNING',
]);

function getKeywordSet(language: string): Set<string> {
  const normalized = language.toLowerCase();
  if (normalized === 'python' || normalized === 'py') return PY_KEYWORDS;
  if (normalized === 'go' || normalized === 'golang') return GO_KEYWORDS;
  if (normalized === 'sql') return SQL_KEYWORDS;
  return TS_KEYWORDS;
}

function getCommentPrefix(language: string): string {
  const normalized = language.toLowerCase();
  if (normalized === 'python' || normalized === 'py' || normalized === 'yaml' || normalized === 'yml') {
    return '#';
  }
  if (normalized === 'sql') return '--';
  return '//';
}

export function tokenizeLine(line: string, language: string): HighlightToken[] {
  if (!line) return [{ type: 'plain', value: '' }];

  const normalizedLang = language.toLowerCase();
  const keywords = getKeywordSet(normalizedLang);
  const commentPrefix = getCommentPrefix(normalizedLang);
  const tokens: HighlightToken[] = [];

  let i = 0;
  const len = line.length;

  while (i < len) {
    // Line comment
    if (line.startsWith(commentPrefix, i)) {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }

    // Block comment fragment on single line
    if (line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        tokens.push({ type: 'comment', value: line.slice(i) });
        break;
      }
      tokens.push({ type: 'comment', value: line.slice(i, end + 2) });
      i = end + 2;
      continue;
    }

    const ch = line[i];

    // String literals
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      const raw = line.slice(i, j);
      // JSON property keys
      if (normalizedLang === 'json' && line.slice(j).trimStart().startsWith(':')) {
        tokens.push({ type: 'property', value: raw });
      } else {
        tokens.push({ type: 'string', value: raw });
      }
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < len && /[0-9._a-fA-Fx]/.test(line[j])) j += 1;
      tokens.push({ type: 'number', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers, keywords, types, functions
    if (/[A-Za-z_$@]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[A-Za-z0-9_$]/.test(line[j])) j += 1;
      const word = line.slice(i, j);

      if (word.startsWith('@')) {
        tokens.push({ type: 'function', value: word });
      } else if (
        keywords.has(word) ||
        (normalizedLang === 'sql' && keywords.has(word.toUpperCase()))
      ) {
        tokens.push({ type: 'keyword', value: word });
      } else if (line[j] === '(') {
        tokens.push({ type: 'function', value: word });
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && word.length > 1) {
        tokens.push({ type: 'type', value: word });
      } else if (
        (normalizedLang === 'yaml' || normalizedLang === 'yml') &&
        line[j] === ':'
      ) {
        tokens.push({ type: 'property', value: word });
      } else {
        tokens.push({ type: 'plain', value: word });
      }
      i = j;
      continue;
    }

    // Operators and punctuation
    if (/[=<>!+\-*/%&|^?:{}()[\].,;]/.test(ch)) {
      tokens.push({ type: 'operator', value: ch });
      i += 1;
      continue;
    }

    // Whitespace or other characters
    let j = i + 1;
    while (j < len && /\s/.test(line[j])) j += 1;
    tokens.push({ type: 'plain', value: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

export function isLineInRange(
  lineNumber: number,
  startLine?: number,
  endLine?: number
): boolean {
  if (!startLine) return false;
  const effectiveEnd = endLine && endLine >= startLine ? endLine : startLine;
  return lineNumber >= startLine && lineNumber <= effectiveEnd;
}
