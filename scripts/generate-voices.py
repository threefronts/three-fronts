#!/usr/bin/env python3
"""Synthesize natural unit and campaign voice lines via Edge Neural TTS + ffmpeg radio EQ.

Usage:
  uv run --with edge-tts scripts/generate-voices.py
  uv run --with edge-tts scripts/generate-voices.py --filter vo.game.aegis.infantry --force
  uv run --with edge-tts scripts/generate-voices.py --limit 10
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "voice"
SFX_DIR = ROOT / "public" / "sfx"

TRIM_SILENCE = (
    "silenceremove=start_periods=1:start_silence=0.02:start_threshold=-45dB,"
    "areverse,"
    "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,"
    "areverse"
)

ANNOUNCER_FILTER = (
    f"{TRIM_SILENCE},"
    "highpass=f=220:poles=2,"
    "lowpass=f=4500:poles=2,"
    "equalizer=f=2200:t=q:w=1.2:g=3,"
    "acompressor=threshold=-20dB:ratio=3.5:attack=6:release=90:makeup=3,"
    "alimiter=limit=0.92"
)

# Tight VHF tactical radio bandpass + heavy compression + soft mic clipping for realistic military radio bite.
TACTICAL_VOICE_FILTER = (
    f"{TRIM_SILENCE},"
    "highpass=f=340:poles=2,"
    "lowpass=f=3300:poles=2,"
    "equalizer=f=520:t=q:w=1.1:g=-2,"
    "equalizer=f=2100:t=q:w=1.2:g=5.5,"
    "acompressor=threshold=-22dB:ratio=6:attack=4:release=70:makeup=6,"
    "asoftclip=type=tanh:threshold=0.72"
)


@dataclass(frozen=True)
class VoiceProfile:
    voice: str
    rate_pct: int = 0
    pitch_hz: int = 0


SPEAKER_PROFILES: dict[str, VoiceProfile] = {
    # Heroes
    "anvil": VoiceProfile("en-US-ChristopherNeural", rate_pct=-6, pitch_hz=-12),
    "zhao": VoiceProfile("en-SG-WayneNeural", rate_pct=5, pitch_hz=-8),
    "phantom": VoiceProfile("en-ZA-LukeNeural", rate_pct=-10, pitch_hz=-6),
    # Aegis (US)
    "aegis.announcer": VoiceProfile("en-US-JennyNeural", rate_pct=2, pitch_hz=0),
    "aegis.infantry": VoiceProfile("en-US-EricNeural", rate_pct=10, pitch_hz=1),
    "aegis.vehicle": VoiceProfile("en-US-ChristopherNeural", rate_pct=2, pitch_hz=-6),
    "aegis.air": VoiceProfile("en-US-SteffanNeural", rate_pct=10, pitch_hz=2),
    "aegis.builder": VoiceProfile("en-US-BrianNeural", rate_pct=6, pitch_hz=-1),
    "aegis.truck": VoiceProfile("en-US-RogerNeural", rate_pct=4, pitch_hz=-3),
    # Dominion (PLA)
    "dominion.announcer": VoiceProfile("en-HK-SamNeural", rate_pct=-3, pitch_hz=-6),
    "dominion.infantry": VoiceProfile("en-SG-WayneNeural", rate_pct=8, pitch_hz=2),
    "dominion.vehicle": VoiceProfile("en-HK-SamNeural", rate_pct=-2, pitch_hz=-10),
    "dominion.air": VoiceProfile("en-SG-WayneNeural", rate_pct=10, pitch_hz=4),
    "dominion.builder": VoiceProfile("en-PH-JamesNeural", rate_pct=10, pitch_hz=3),
    "dominion.truck": VoiceProfile("en-HK-SamNeural", rate_pct=0, pitch_hz=-2),
    # Militia (Coalition)
    "militia.announcer": VoiceProfile("en-IN-PrabhatNeural", rate_pct=4, pitch_hz=-5),
    "militia.infantry": VoiceProfile("en-KE-ChilembaNeural", rate_pct=12, pitch_hz=3),
    "militia.vehicle": VoiceProfile("en-TZ-ElimuNeural", rate_pct=11, pitch_hz=-1),
    "militia.air": VoiceProfile("en-ZA-LukeNeural", rate_pct=10, pitch_hz=2),
    "militia.builder": VoiceProfile("en-IN-PrabhatNeural", rate_pct=6, pitch_hz=-1),
    "militia.truck": VoiceProfile("en-NG-AbeoNeural", rate_pct=7, pitch_hz=-3),
}

EVENT_DELTAS: dict[str, tuple[int, int]] = {
    "underFire": (12, 3),
    "attack": (8, 2),
    "move": (4, 0),
    "select": (3, 0),
    "build": (5, 0),
    "repair": (5, 0),
    "baseUnderAttack": (6, 1),
    "powerIncoming": (8, 2),
}

MOOD_DELTAS: dict[str, tuple[int, int]] = {
    "urgent": (4, 1),
    "grim": (-5, -3),
    "triumphant": (3, 2),
    "calm": (0, 0),
}


def format_signed(value: int, suffix: str) -> str:
    return f"+{value}{suffix}" if value >= 0 else f"{value}{suffix}"


def load_manifest(manifest_path: Path | None) -> dict[str, Any]:
    if manifest_path and manifest_path.exists():
        return json.loads(manifest_path.read_text(encoding="utf-8"))

    res = subprocess.run(
        ["npx", "--no-install", "tsx", str(ROOT / "scripts" / "export-voice-lines.ts")],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(res.stdout)


def apply_radio_eq(raw_path: Path, out_path: Path, dry: bool, voice_class: str, event: str) -> None:
    tmp_out = out_path.with_suffix(".tmp.mp3")
    if dry or voice_class == "announcer":
        cmd = [
            "ffmpeg", "-y", "-loglevel", "error",
            "-i", str(raw_path),
            "-af", TRIM_SILENCE if dry else ANNOUNCER_FILTER,
            "-ac", "1", "-ar", "24000", "-b:a", "48k",
            str(tmp_out),
        ]
        subprocess.run(cmd, check=True)
        os.replace(tmp_out, out_path)
        return

    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw_path)]
    filters = [
        f"[0:a]{TACTICAL_VOICE_FILTER}[v]",
        "anoisesrc=color=pink:sample_rate=24000:amplitude=0.009,"
        "highpass=f=600,lowpass=f=3000[hiss]",
    ]
    mix_inputs = ["[v]", "[hiss]"]
    next_idx = 1

    def add_bed(sfx_name: str, vol: float, lowpass: int = 1600) -> None:
        nonlocal next_idx
        p = SFX_DIR / sfx_name
        if not p.exists():
            return
        cmd.extend(["-stream_loop", "-1", "-i", str(p)])
        tag = f"bed{next_idx}"
        filters.append(f"[{next_idx}:a]highpass=f=180,lowpass=f={lowpass},volume={vol:.3f}[{tag}]")
        mix_inputs.append(f"[{tag}]")
        next_idx += 1

    if voice_class in ("vehicle", "builder", "truck", "hero"):
        add_bed("engine.mp3", 0.08, lowpass=900)
    elif voice_class == "air":
        add_bed("rotor.mp3", 0.09, lowpass=1100)

    if voice_class == "builder" and event == "build":
        add_bed("hammer.mp3", 0.07, lowpass=1800)
    elif voice_class == "builder" and event == "repair":
        add_bed("ratchet.mp3", 0.07, lowpass=2000)

    if event == "underFire":
        add_bed("rifle_1.mp3", 0.14 if voice_class == "infantry" else 0.10, lowpass=1900)
        add_bed("expl_small_1.mp3", 0.10, lowpass=1200)

    n = len(mix_inputs)
    filters.append(
        f"{''.join(mix_inputs)}amix=inputs={n}:duration=first:dropout_transition=0:normalize=0,"
        "alimiter=limit=0.92[out]"
    )
    cmd.extend([
        "-filter_complex", ";".join(filters),
        "-map", "[out]",
        "-ac", "1", "-ar", "24000", "-b:a", "48k",
        str(tmp_out),
    ])
    subprocess.run(cmd, check=True)
    os.replace(tmp_out, out_path)


async def synth_one(
    line: dict[str, Any],
    out_dir: Path,
    sem: asyncio.Semaphore,
    dry: bool,
    force: bool,
    retries: int = 4,
) -> str:
    line_id: str = line["id"]
    out_path = out_dir / f"{line_id}.mp3"
    if not force and out_path.exists() and out_path.stat().st_size > 512:
        return "skipped"

    speaker = line["speaker"]
    voice_class = line.get("voiceClass", "infantry")
    event = line.get("event", "select")
    profile = SPEAKER_PROFILES.get(speaker)
    if profile is None:
        raise KeyError(f"Missing voice profile for speaker '{speaker}'")

    ev_rate, ev_pitch = EVENT_DELTAS.get(event, (0, 0))
    mood_rate, mood_pitch = MOOD_DELTAS.get(line.get("mood", "calm"), (0, 0))
    rate = format_signed(max(-35, min(35, profile.rate_pct + ev_rate + mood_rate)), "%")
    pitch = format_signed(max(-25, min(25, profile.pitch_hz + ev_pitch + mood_pitch)), "Hz")

    async with sem:
        for attempt in range(1, retries + 1):
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
                raw_path = Path(tf.name)
            try:
                communicate = edge_tts.Communicate(
                    text=line["text"],
                    voice=profile.voice,
                    rate=rate,
                    pitch=pitch,
                )
                await communicate.save(str(raw_path))
                if raw_path.stat().st_size < 256:
                    raise RuntimeError(f"Empty TTS output for {line_id}")
                await asyncio.to_thread(apply_radio_eq, raw_path, out_path, dry, voice_class, event)
                return "generated"
            except Exception as exc:
                if attempt == retries:
                    raise RuntimeError(f"Failed {line_id} ({speaker}): {exc}") from exc
                await asyncio.sleep(1.5 * attempt)
            finally:
                raw_path.unlink(missing_ok=True)
    return "generated"


async def run(args: argparse.Namespace) -> int:
    manifest = load_manifest(Path(args.manifest) if args.manifest else None)
    lines: list[dict[str, Any]] = manifest["lines"]

    missing_speakers = sorted({l["speaker"] for l in lines} - set(SPEAKER_PROFILES))
    if missing_speakers:
        print(f"ERROR: Unmapped speakers: {missing_speakers}", file=sys.stderr)
        return 1

    if args.filter:
        filters = [f.strip() for f in args.filter.split(",") if f.strip()]
        lines = [l for l in lines if any(f in l["id"] or f == l["speaker"] for f in filters)]

    if args.limit > 0:
        lines = lines[: args.limit]

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    sem = asyncio.Semaphore(args.concurrency)
    total = len(lines)
    generated = 0
    skipped = 0
    failed: list[str] = []

    print(f"Synthesizing {total} voice lines into {out_dir} (concurrency={args.concurrency})...")

    async def worker(line: dict[str, Any]) -> None:
        nonlocal generated, skipped
        try:
            status = await synth_one(line, out_dir, sem, args.dry, args.force)
            if status == "generated":
                generated += 1
            else:
                skipped += 1
            done = generated + skipped + len(failed)
            if done % 25 == 0 or done == total:
                print(f"  [{done}/{total}] generated={generated} skipped={skipped} failed={len(failed)}", flush=True)
        except Exception as exc:
            failed.append(str(exc))
            print(f"  ERROR: {exc}", file=sys.stderr, flush=True)

    await asyncio.gather(*(worker(l) for l in lines))

    print(f"Done: total={total}, generated={generated}, skipped={skipped}, failed={len(failed)}")
    return 1 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate natural voice MP3s for Three Fronts.")
    parser.add_argument("--manifest", help="Optional pre-exported JSON manifest path.")
    parser.add_argument("--out", default=str(OUT_DIR), help="Output directory (default: public/voice).")
    parser.add_argument("--filter", help="Comma-separated substring filters on line id or speaker.")
    parser.add_argument("--limit", type=int, default=0, help="Max number of lines to process.")
    parser.add_argument("--concurrency", type=int, default=6, help="Concurrent TTS requests (default: 6).")
    parser.add_argument("--dry", action="store_true", help="Skip field-radio EQ filter.")
    parser.add_argument("--force", action="store_true", help="Regenerate existing MP3 files.")
    return asyncio.run(run(parser.parse_args()))


if __name__ == "__main__":
    raise SystemExit(main())
