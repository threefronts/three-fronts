import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_LINES, SPEAKERS } from '../src/audio/voiceLines';

const VOICE_DIR = join(process.cwd(), 'public', 'voice');

describe('voice lines', () => {
  it('all game voice lines have unique IDs, valid speakers, and non-empty MP3 files', () => {
    const ids = new Set<string>();
    const missing: string[] = [];
    for (const line of GAME_LINES) {
      expect(ids.has(line.id)).toBe(false);
      ids.add(line.id);
      expect(SPEAKERS[line.speaker]).toBeDefined();
      const file = join(VOICE_DIR, `${line.id}.mp3`);
      if (!existsSync(file) || statSync(file).size < 512) missing.push(line.id);
    }
    expect(missing).toEqual([]);
  });

  it('no stale or campaign MP3 files remain in public/voice', () => {
    const expected = new Set(GAME_LINES.map((l) => `${l.id}.mp3`));
    const extra = readdirSync(VOICE_DIR).filter((f) => f.endsWith('.mp3') && !expected.has(f));
    expect(extra).toEqual([]);
  });

  it('every faction has multiple varied lines for builder build and repair actions', () => {
    for (const faction of ['aegis', 'dominion', 'militia'] as const) {
      for (const event of ['build', 'repair'] as const) {
        const count = GAME_LINES.filter((l) => l.id.startsWith(`vo.game.${faction}.builder.${event}.`)).length;
        expect(count).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
