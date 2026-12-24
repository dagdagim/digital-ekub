"""
Voices for the "Before vs After" promo (huss-v2), from src/huss2/lines.json.

    python scripts/make-huss2-voices.py
      -> public/audio/huss2/voice/<id>.wav   (44.1 kHz mono, silence trimmed)
      -> src/huss2/voices.gen.json           (each line's length and loudness per frame,
                                              which drives the characters' mouths)

Speech comes from edge-tts (Microsoft's Amharic neural voices am-ET-Ameha and am-ET-Mekdes,
through Edge's read-aloud service: no account or key). There are only two Amharic voices, so
each character gets its own pitch, speed and a formant shift (ffmpeg asetrate) to sound
like a different person. Replace any wav with a real recording of the same name and rerun
with --measure-only to re-time the mouths.
"""

import asyncio
import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

ROOT = Path(__file__).resolve().parent.parent
LINES = json.loads((ROOT / "src/huss2/lines.json").read_text(encoding="utf-8"))
OUT = ROOT / "public/audio/huss2/voice"
GEN = ROOT / "src/huss2/voices.gen.json"
FPS = 30

SR = 44100

# voice, rate, pitch, formant factor (>1 younger/brighter), colour (see colour())
PROFILES = {
    "narrator": ("am-ET-AmehaNeural", "+4%", "-12Hz", 0.95, "warm"),
    "abebe": ("am-ET-AmehaNeural", "+16%", "+0Hz", 1.0, ""),
    "brother": ("am-ET-AmehaNeural", "+22%", "+16Hz", 1.1, "bright"),
    "member1": ("am-ET-AmehaNeural", "+20%", "-18Hz", 0.92, ""),
    "collector": ("am-ET-MekdesNeural", "+20%", "-12Hz", 0.95, "bright"),
    "member2": ("am-ET-MekdesNeural", "+24%", "+14Hz", 1.03, ""),
    "selam": ("am-ET-MekdesNeural", "+16%", "+6Hz", 1.05, ""),
    "mother": ("am-ET-MekdesNeural", "-6%", "-16Hz", 0.9, "warm"),
    "operator": ("am-ET-MekdesNeural", "+6%", "+0Hz", 1.0, "phone"),
}


def ffmpeg() -> str:
    out = subprocess.run(
        ["node", "-e", "const p=require('path');console.log(p.join(p.dirname(require.resolve('@remotion/renderer/package.json')),'..','compositor-win32-x64-msvc','ffmpeg.exe'))"],
        cwd=ROOT, capture_output=True, text=True, check=True,
    )
    return out.stdout.strip()


async def speak(text: str, voice: str, rate: str, pitch: str, path: Path) -> None:
    import edge_tts

    await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(str(path))


def to_wav(ff: str, src: Path, dst: Path, formant: float, tone: str) -> None:
    # The bundled ffmpeg has only a few filters: resample/shift there, colour in numpy.
    if formant != 1.0:
        # Shift pitch and formants together, then put the speed back.
        chain = f"asetrate={int(24000 * formant)},aresample={SR},atempo={1 / formant:.4f}"
    else:
        chain = f"aresample={SR}"
    raw = subprocess.run(
        [ff, "-v", "error", "-i", str(src), "-ac", "1", "-af", chain, "-c:a", "pcm_s16le", "-f", "wav", "-"],
        check=True, capture_output=True,
    ).stdout
    data = raw[raw.index(b"data") + 8 :]  # skip the wav header (piped, so its sizes are blank)
    x = np.frombuffer(data[: len(data) // 2 * 2], dtype="<i2").astype(np.float64) / 32768
    x = colour(x, tone)
    x = trim(x)
    peak = np.max(np.abs(x)) or 1
    x = np.tanh(x / peak * 1.1) * 0.85
    fade = int(0.012 * SR)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(str(dst), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())


def colour(x: np.ndarray, tone: str) -> np.ndarray:
    if tone == "warm":  # a little more chest
        low = sosfilt(butter(2, 220, "lowpass", fs=SR, output="sos"), x)
        return x + 0.45 * low
    if tone == "bright":  # thinner, more nasal
        high = sosfilt(butter(2, 2500, "highpass", fs=SR, output="sos"), x)
        return x + 0.5 * high
    if tone == "phone":  # telephone band and a touch of grit
        y = sosfilt(butter(4, [330, 3300], "bandpass", fs=SR, output="sos"), x)
        y = y / (np.max(np.abs(y)) or 1)
        return np.round(y * 180) / 180
    return x


def trim(x: np.ndarray, db: float = -42) -> np.ndarray:
    win = int(0.01 * SR)
    frames = len(x) // win
    rms = np.sqrt(np.mean(x[: frames * win].reshape(frames, win) ** 2, axis=1))
    loud = np.nonzero(rms > (np.max(rms) * 10 ** (db / 20)))[0]
    if len(loud) == 0:
        return x
    a = max(0, (loud[0] - 2) * win)
    b = min(len(x), (loud[-1] + 6) * win)
    return x[a:b]


def measure(path: Path) -> dict:
    with wave.open(str(path), "rb") as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float64) / 32768
    per = sr // FPS
    n = -(-len(x) // per)
    padded = np.zeros(n * per)
    padded[: len(x)] = x
    env = np.sqrt(np.mean(padded.reshape(n, per) ** 2, axis=1))
    env = env / (np.max(env) or 1)
    # 0–1, with a gate so breaths don't open the mouth, lightly smoothed.
    norm = np.clip((env - 0.08) / 0.7, 0, 1)
    smooth = np.convolve(np.pad(norm, 1, mode="edge"), [0.25, 0.5, 0.25], mode="valid")
    return {"dur": round(len(x) / sr, 3), "env": [round(float(v), 2) for v in smooth]}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    ff = ffmpeg()
    measure_only = "--measure-only" in sys.argv
    result = {}
    for line in LINES:
        wav = OUT / f"{line['id']}.wav"
        if not measure_only:
            voice, rate, pitch, formant, extra = PROFILES[line["who"]]
            mp3 = OUT / f"{line['id']}.mp3"
            asyncio.run(speak(line["text"], voice, rate, pitch, mp3))
            to_wav(ff, mp3, wav, formant, extra)
            mp3.unlink()
        result[line["id"]] = measure(wav)
        print(f"{line['id']:4} {line['who']:9} {result[line['id']]['dur']:5.2f}s  {line['text']}")
    GEN.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
