import { writeFileSync } from 'node:fs';
import { GAME_LINES, SPEAKERS } from '../src/audio/voiceLines';

const outPath = process.argv[2];
const payload = {
  speakers: SPEAKERS,
  lines: GAME_LINES.map((l) => ({
    id: l.id,
    speaker: l.speaker,
    voiceClass: l.voiceClass,
    event: l.event,
    text: l.text,
    mood: l.mood,
  })),
};

const json = JSON.stringify(payload, null, 2);
if (outPath) {
  writeFileSync(outPath, json, 'utf8');
  console.error(`Exported ${payload.lines.length} lines and ${Object.keys(payload.speakers).length} speakers to ${outPath}`);
} else {
  process.stdout.write(json);
}
