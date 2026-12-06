"""Build a single sample-accurate 48 kHz master WAV for a dialogue story JSON.

Usage: python remotion-chat/tools/build_dialogue_master.py remotion-chat/src/<story>.json
"""

import json
import math
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import miniaudio
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SR = 48000


def decode_48k(src: Path, dst: Path) -> np.ndarray:
    if src.suffix.lower() == ".wav":
        dec = miniaudio.decode_file(str(src), output_format=miniaudio.SampleFormat.SIGNED16, nchannels=1, sample_rate=SR)
        return np.frombuffer(dec.samples, dtype=np.int16).astype(np.float32) / 32768.0
    ffmpeg = shutil.which("ffmpeg")
    cmd = [ffmpeg, "-nostdin"] if ffmpeg else ["npx", "--yes", "remotion", "ffmpeg"]
    args = [*cmd, "-y", "-v", "error", "-i", str(src), "-vn", "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", str(dst)]
    last_err = ""
    for _ in range(3):
        proc = subprocess.run(args, cwd=ROOT, stdin=subprocess.DEVNULL, capture_output=True, text=True)
        if proc.returncode == 0 and dst.exists():
            break
        last_err = proc.stderr
    else:
        raise RuntimeError(f"FFmpeg failed for {src}: {last_err}")
    with wave.open(str(dst), "rb") as wf:
        return np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def rms_envelope(x: np.ndarray, win_ms: float = 5.0) -> tuple[np.ndarray, int]:
    win = int(SR * win_ms / 1000.0)
    n = len(x) // win
    trimmed = x[: n * win].reshape(n, win)
    return np.sqrt(np.mean(trimmed**2, axis=1) + 1e-12), win


def cosine_fade(x: np.ndarray, fade_in_ms: float = 6.0, fade_out_ms: float = 10.0) -> np.ndarray:
    y = x.copy()
    fi = min(len(y) // 2, int(SR * fade_in_ms / 1000.0))
    fo = min(len(y) // 2, int(SR * fade_out_ms / 1000.0))
    if fi > 0:
        y[:fi] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, fi))
    if fo > 0:
        y[-fo:] *= 0.5 - 0.5 * np.cos(np.linspace(np.pi, 0, fo))
    return y


def clean_clip(raw: np.ndarray, m: dict) -> np.ndarray:
    env, win = rms_envelope(raw, 5.0)
    p95 = float(np.percentile(env, 95))
    thr = max(0.0025, p95 * 0.04)
    active = np.where(env > thr)[0]
    if len(active) == 0:
        return raw
    pre = 0.07
    post = 0.12
    start_idx = max(0, int((active[0] * win / SR - pre) * SR))
    end_idx = min(len(raw), int(((active[-1] + 1) * win / SR + post) * SR))
    clip = raw[start_idx:end_idx]

    max_gap = m.get("maxInternalPauseSec", 0.42 if m.get("keepHesitation") else 0.32)
    target_gap = 0.26
    while True:
        g_env, gw = rms_envelope(clip, 10.0)
        quiet = g_env < max(0.0020, p95 * 0.03)
        runs = []
        run_start = None
        for i, q in enumerate(quiet):
            if q and run_start is None:
                run_start = i
            elif not q and run_start is not None:
                runs.append((run_start, i))
                run_start = None
        if run_start is not None:
            runs.append((run_start, len(quiet)))
        tightened = False
        for a, b in runs:
            a_s, b_s = a * gw / SR, b * gw / SR
            dur = b_s - a_s
            if dur > max_gap and a_s > pre * 0.8 and b_s < len(clip) / SR - post * 0.8:
                mid_s = (a_s + b_s) / 2.0
                remove = dur - target_gap
                cut_a = int((mid_s - remove / 2.0) * SR)
                cut_b = int((mid_s + remove / 2.0) * SR)
                xf = int(0.012 * SR)
                left = clip[: cut_a + xf]
                right = clip[cut_b - xf :]
                n = min(xf, len(left), len(right))
                blend = (
                    left[-n:] * (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n)))
                    + right[:n] * (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n)))
                )
                clip = np.concatenate([left[:-n], blend, right[n:]])
                tightened = True
                break
        if not tightened:
            break

    clip = cosine_fade(clip)
    c_env, _ = rms_envelope(clip, 20.0)
    speech_rms = float(np.sqrt(np.mean(c_env[c_env > 0.015] ** 2))) if np.any(c_env > 0.015) else 0.08
    target_rms = m.get("targetRms", 0.095)
    peak_ceiling = m.get("peakCeiling", 0.86 if m.get("loud") else 0.80)
    gain = min(target_rms / max(speech_rms, 1e-4), peak_ceiling / max(float(np.max(np.abs(clip))), 1e-4))
    return clip * gain


def ffmpeg_bin() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    bundled = ROOT / "node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg"
    if bundled.exists():
        return str(bundled)
    raise RuntimeError("ffmpeg not found")


def tempo_clip(clip: np.ndarray, speed: float, tmpdir: str, tag: str) -> np.ndarray:
    if abs(speed - 1.0) < 1e-6:
        return clip
    src = Path(tmpdir) / f"{tag}-in.wav"
    dst = Path(tmpdir) / f"{tag}-out.wav"
    pcm = np.clip(np.round(clip * 32767.0), -32768, 32767).astype(np.int16)
    with wave.open(str(src), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    subprocess.run(
        [ffmpeg_bin(), "-nostdin", "-y", "-v", "error", "-i", str(src),
         "-af", f"atempo={speed:.4f}", "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", str(dst)],
        check=True,
    )
    with wave.open(str(dst), "rb") as wf:
        return np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def clock_label(sec: float, start_hhmm: str) -> str:
    hh, mm = map(int, start_hhmm.split(":"))
    total = hh * 3600 + mm * 60 + int(sec)
    return f"{(total // 3600) % 24:02d}:{(total // 60) % 60:02d}"


def main() -> None:
    story_path = Path(sys.argv[1])
    story = json.loads(story_path.read_text(encoding="utf-8"))
    fps = story.get("fps", 30)
    messages = story["messages"]
    audio_dir = story["audioDir"]
    lead_in = story.get("leadInSec", 0.80)
    tail = story.get("tailSec", 1.50)
    voice_delay = story.get("voiceDelaySec", 0.20)
    default_gap = story.get("defaultGapSec", 0.38)
    start_clock = story.get("startClock", messages[0].get("time", "23:47"))
    speed = float(story.get("speed", 1.0))

    with tempfile.TemporaryDirectory() as tmpdir:
        cleaned = []
        for m in messages:
            raw = decode_48k(ROOT / "public" / m["audio"], Path(tmpdir) / f"{m['id']}.wav")
            clip = clean_clip(raw, m)
            clip = tempo_clip(clip, speed, tmpdir, m["id"])
            cleaned.append(clip)
            print(f"{m['id']} ({m['sender']}): {len(raw)/SR:.2f}s -> {len(clip)/SR:.2f}s (peak {np.max(np.abs(clip)):.2f})")

        pops = {
            "out": decode_48k(ROOT / "public/audio/soft-send.wav", Path(tmpdir) / "popout.wav") * 0.25,
            "in": decode_48k(ROOT / "public/audio/soft-receive.wav", Path(tmpdir) / "popin.wav") * 0.25,
        }

        total_est = lead_in + sum(len(c) / SR + voice_delay for c in cleaned) + 2.0 * len(cleaned) + tail + 10.0
        master = np.zeros(int(total_est * SR), dtype=np.float32)

        bubble_sec = lead_in
        report = []
        for i, (m, clip) in enumerate(zip(messages, cleaned)):
            frame = round(bubble_sec * fps)
            exact_bubble_sec = frame / fps
            voice_sec = exact_bubble_sec + voice_delay
            idx = int(round(voice_sec * SR))
            master[idx : idx + len(clip)] += clip
            pop = pops[m["side"]]
            p_idx = int(round(exact_bubble_sec * SR))
            master[p_idx : p_idx + len(pop)] += pop

            m["startFrame"] = frame
            m["voiceStartSec"] = round(voice_sec, 4)
            m["voiceDurationSec"] = round(len(clip) / SR, 4)
            m["time"] = clock_label(exact_bubble_sec, start_clock)
            end_sec = voice_sec + len(clip) / SR
            report.append((m["id"], m["sender"], frame, voice_sec, end_sec, m["time"]))
            gap = (m.get("gapAfterSec", default_gap) / speed) if i < len(messages) - 1 else 0.0
            bubble_sec = end_sec + gap

        duration_frames = math.ceil((report[-1][4] + tail / speed) * fps)
        total_samples = duration_frames * SR // fps
        master = master[:total_samples]
        peak = float(np.max(np.abs(master)))
        if peak > 0.92:
            master *= 0.92 / peak
        pcm16 = np.clip(np.round(master * 32767.0), -32768, 32767).astype(np.int16)

        rel_wav = f"{audio_dir}/master.wav"
        for base in (ROOT / "public", ROOT / "remotion-chat/public"):
            out = base / rel_wav
            out.parent.mkdir(parents=True, exist_ok=True)
            with wave.open(str(out), "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(SR)
                wf.writeframes(pcm16.tobytes())

        story["durationInFrames"] = duration_frames
        story["masterAudio"] = rel_wav
        story["masterAudioIncludesUi"] = True
        story_path.write_text(json.dumps(story, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("\nTimeline:")
    for mid, sender, frame, v, e, clk in report:
        print(f"  {mid} {sender:12s} f{frame:4d} [{clk}] voice {v:6.2f}s .. {e:6.2f}s")
    print(f"\nMaster: {rel_wav} | {total_samples/SR:.2f}s | {duration_frames} frames | peak {peak:.3f}")


if __name__ == "__main__":
    main()
