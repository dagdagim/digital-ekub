"""
Writes huss-v2-script.txt: the v2 mini-movie's dialogue with timings, for recording real voices.

    python scripts/make-huss2-script.py
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LINES = json.loads((ROOT / "src/huss2/lines.json").read_text(encoding="utf-8"))
VOICES = json.loads((ROOT / "src/huss2/voices.gen.json").read_text(encoding="utf-8"))

CAST = {
    "narrator": ("ተራኪ", "Narrator", "calm, warm, a little wry; like a TV documentary voice"),
    "abebe": ("አበበ", "Abebe", "young man from Addis, quick, expressive, funny"),
    "brother": ("ወንድሙ", "His younger brother", "cheeky teenager, fast, full of himself"),
    "collector": ("እትዬ ዘነቡ", "Etiye Zenebu, the old ekub's collector", "older woman, flustered, then sly"),
    "member1": ("አቶ ቀበደ", "Ato Kebede, a member", "older man, gruff, indignant"),
    "member2": ("ትግስት", "Tigist, a member", "young woman, sharp, impatient"),
    "operator": ("ስልክ", "Phone operator recording", "flat recorded voice; make it sound like a phone line"),
    "selam": ("ሰላም", "Selam, Abebe's friend", "bright, confident, teasing"),
    "mother": ("እናቱ", "Abebe's mother", "older woman, slow, moved, proud"),
}

SCENES = [
    (0.0, "BEFORE (ከዲጂታል እቁብ በፊት) — night, rain. Abebe's room: he hides his savings under the mattress."),
    (12.2, "Rainy courtyard: the old ekub's meeting. Slow motion: the collector's notebook falls into a puddle."),
    (20.95, "Night street in the rain: Abebe calls the collector. Insert: she switches her phone off."),
    (25.9, "\"ሁስ!\" — freeze frame. Music cuts. Caption: ከዲጂታል እቁብ በፊት."),
    (27.7, "The turn: his phone lights up with Digital Ekub. Whoosh into the screen."),
    (29.6, "AFTER (ከዲጂታል እቁብ በኋላ) — sunny café street: Selam shows him the app."),
    (36.6, "Phone close-up: he joins and pays."),
    (40.0, "Golden hour: five trust stars fill."),
    (44.25, "The group's live draw on their phones — his name wins."),
    (50.8, "His own shop opens; his mother; his brother again."),
    (57.3, "End card: logo, እቁብህ በስልክህ — Digital Ekub."),
]


def ts(sec: float) -> str:
    return f"{int(sec // 60)}:{sec % 60:05.2f}"


def main() -> None:
    out = []
    out.append("ሁስ! v2 — Life BEFORE vs AFTER Digital Ekub")
    out.append("Dialogue script with timings, for recording real voices (60 s, 30 fps)")
    out.append("=" * 72)
    out.append("")
    out.append("HOW TO RECORD")
    out.append("- One file per line, named by its ID (e.g. a1.wav), mono, 44.1 or 48 kHz, no music.")
    out.append("- Keep each take within its SLOT (the time until the next line starts) or the lines")
    out.append("  will overlap. Lines marked OVERLAP are meant to step on each other (an argument).")
    out.append("- Trim silence at the start; the line plays at its START time.")
    out.append("- Put the files in apps/videos/public/audio/huss2/voice/ (replacing the generated ones),")
    out.append("  run  python scripts/make-huss2-voices.py --measure-only  to re-time the mouths,")
    out.append("  then render huss-v2 again. huss-v2-novoice.mp4 has everything but the voices.")
    out.append("")
    out.append("CAST")
    for key, (am, en, note) in CAST.items():
        out.append(f"- {am} ({en}): {note}")
    out.append("")
    out.append("=" * 72)
    starts = [l["at"] for l in LINES]
    scenes = list(SCENES)
    for i, l in enumerate(LINES):
        while scenes and scenes[0][0] <= l["at"] + 1e-6:
            t, text = scenes.pop(0)
            out.append("")
            out.append(f"[{ts(t)}]  {text}")
            out.append("-" * 72)
        dur = VOICES[l["id"]]["dur"]
        nxt = starts[i + 1] if i + 1 < len(starts) else 60.0
        slot = nxt - l["at"]
        overlap = " OVERLAP" if l["at"] + dur > nxt + 0.05 else ""
        am, en, _ = CAST[l["who"]]
        out.append(f"{l['id']:<4} {ts(l['at'])} – {ts(l['at'] + dur)}   slot {slot:4.1f} s{overlap}")
        out.append(f"     {am} ({en.split(',')[0]}):  {l['text']}")
        out.append(f"     \"{l['en']}\"")
    for t, text in scenes:
        out.append("")
        out.append(f"[{ts(t)}]  {text}")
    out.append("")
    (ROOT / "huss-v2-script.txt").write_text("\n".join(out), encoding="utf-8")
    print("wrote huss-v2-script.txt")


if __name__ == "__main__":
    main()
