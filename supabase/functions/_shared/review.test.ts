import { describe, expect, it, vi } from 'vitest';
import { addedLines, excerpt, isReviewable, MARKER, review, toComment } from './review.ts';

const PATCH = '@@ -1,3 +1,4 @@\n const a = 1;\n-old();\n+eval(input);\n+const b = 2;\n end();\n\\ No newline at end of file';
const TEXT = 'const a = 1;\neval(input);\nconst b = 2;\nend();';
const file = (over = {}) => ({ filename: 'src/a.ts', status: 'modified', patch: PATCH, ...over });
const answer = (findings: unknown) => vi.fn(async () => ({ ok: true as const, text: JSON.stringify({ findings }), ms: 1, model: 'm' }));

describe('addedLines', () => {
  it('numbers added lines in the new file, across hunks', () => {
    expect([...addedLines(PATCH)]).toEqual([2, 3]);
    expect([...addedLines('@@ -1 +1 @@\n-a\n+b\n@@ -10,2 +10,3 @@\n x\n+y\n z')]).toEqual([1, 11]);
  });
  it('counts an added line that itself starts with plus signs', () => {
    expect([...addedLines('@@ -0,0 +1,2 @@\n+++i;\n+ok')]).toEqual([1, 2]);
  });
});

describe('isReviewable', () => {
  it('skips tests, documents and generated files', () => {
    for (const p of ['src/a.test.ts', 'tests/a.py', 'test_a.py', 'src/FooTest.java', 'README.md', 'dist/a.js', 'package-lock.json']) expect(isReviewable(p), p).toBe(false);
    for (const p of ['src/a.ts', 'app/latest.py', 'src/contest.js']) expect(isReviewable(p), p).toBe(true);
  });
});

describe('review', () => {
  it('reports only lines the pull request adds', async () => {
    const r = await review([file()], async () => `${TEXT}\neval(old);`);
    expect(r.files[0].findings.map((f) => f.line)).toEqual([2]);
    expect(r).toMatchObject({ checked: 1, ai: 'off' });
  });
  it('does not call the AI without a key', async () => {
    const chat = answer([]);
    await review([file()], async () => TEXT, undefined, chat);
    expect(chat).not.toHaveBeenCalled();
  });
  it('drops AI suggestions about lines that were not added', async () => {
    const r = await review([file({ patch: '@@ -2,0 +3 @@\n+const b = 2;' })], async () => TEXT, 'k', answer([{ line: 3, title: 'yes' }, { line: 4, title: 'no' }]));
    expect(r.files[0].findings.map((f) => f.title)).toEqual(['yes']);
    expect(r.ai).toBe('ok');
  });
  it('says when the AI failed and when a file could not be checked', async () => {
    const r = await review([file(), file({ filename: 'big.ts', patch: undefined })], async () => TEXT, 'k', vi.fn(async () => ({ ok: false as const, status: 429, ms: 1 })));
    expect(r).toMatchObject({ ai: 'failed', unchecked: ['big.ts'] });
    expect(toComment(r, 'https://github.com/o/r', 'abcdef123')).toContain('The AI did not answer');
  });
  it('ignores removed files and plain renames', async () => {
    expect(await review([file({ status: 'removed' }), file({ status: 'renamed', patch: undefined })], async () => TEXT)).toMatchObject({ checked: 0, unchecked: [] });
  });
});

describe('toComment', () => {
  const comment = async (text: string, chat = answer([])) =>
    toComment(await review([file({ patch: `@@ -0,0 +1 @@\n+${text}` })], async () => text, 'k', chat), 'https://github.com/o/r', 'abcdef1234');

  it('links to the exact line of the reviewed commit', async () => {
    const c = await comment('eval(x)');
    expect(c.startsWith(MARKER)).toBe(true);
    expect(c).toContain('https://github.com/o/r/blob/abcdef1234/src/a.ts#L1');
  });
  it('never repeats a possible password', async () => {
    const secret = 'EXAMPLE_NOT_A_REAL_KEY';
    const c = await comment(`const apiKey = "${secret}";`, answer([{ line: 1, title: 'Key in code' }]));
    expect(c).toContain('Possible hardcoded secret');
    expect(c).not.toContain(secret);
    expect(excerpt(`const apiKey = "${secret}";`, new Set([1]))).not.toContain(secret); // nor send it to the AI
  });
  it('makes model text harmless', async () => {
    const c = await comment('f()', answer([{ line: 1, title: '![x](https://evil.example/a.png) @someone <b>' }]));
    expect(c).not.toContain('![x](');
    expect(c).not.toContain('@someone');
    expect(c).not.toContain('https://evil');
    expect(c).toContain('not verified');
  });
  it('keeps backticks in code inside the code span', async () => {
    expect(await comment('eval(`a``b`)')).toContain('``` eval(`a``b`) ```');
  });
});

describe('excerpt', () => {
  it('marks added lines and leaves distant ones out', () => {
    const text = Array.from({ length: 100 }, (_, i) => `l${i + 1}`).join('\n');
    const e = excerpt(text, new Set([50]), 1).split('\n');
    expect(e).toEqual([' 49: l49', '+50: l50', ' 51: l51']);
  });
});
