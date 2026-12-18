import { describe, expect, it } from 'vitest';
import { between, progressText, releases } from '../src/ui/updates';

const md = `# Changelog\n\n## Unreleased\n- wip\n\n## v1.10.0 - 2027-01-02\n- Big\n- Bigger\n\n## v1.2.3 - 2027-01-01\n- Fix\n\n## v0.8.0 - 2026-12-15\n- First\n`;

describe('changelog', () => {
  it('parses releases, ignoring Unreleased', () => expect(releases(md).map((r) => r.v)).toEqual(['v1.10.0', 'v1.2.3', 'v0.8.0']));
  it('collects notes', () => expect(releases(md)[0].notes).toEqual(['Big', 'Bigger']));
  it('selects releases after the current one, numerically', () => expect(between(releases(md), [1, 2, 3]).map((r) => r.v)).toEqual(['v1.10.0']));
  it('bounds by the running version', () => expect(between(releases(md), [0, 8, 0], [1, 2, 3]).map((r) => r.v)).toEqual(['v1.2.3']));
});

it('progressText shows size and speed once timing is meaningful', () => {
  expect(progressText(0, 3 * 1048576, 0)).toBe('Downloading update… 0.0 / 3.0 MB');
  expect(progressText(1048576, 3 * 1048576, 2)).toBe('Downloading update… 1.0 / 3.0 MB · 0.5 MB/s');
});
