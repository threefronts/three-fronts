import { expect, test } from 'vitest';
import { esc } from '../src/ui/ctx';

test('esc neutralises HTML in player names and chat', () => {
  expect(esc(`<img src=x onerror="alert(1)">&'`)).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;');
  expect(esc(undefined)).toBe('');
});
