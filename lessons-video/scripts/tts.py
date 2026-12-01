"""Generate the voice-over for one lesson with edge-tts.

Usage:  python scripts/tts.py voice/lesson1.json

Writes public/<id>/<scene>.mp3 and src/<id>/timing.json with each scene's
speech length and word timings, so the animation can follow the voice.
"""
import asyncio
import json
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
TICKS = 10_000_000  # edge-tts offsets are in 100-nanosecond units


async def speak(text, voice, rate, out_mp3):
    com = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words, audio = [], bytearray()
    async for chunk in com.stream():
        if chunk["type"] == "audio":
            audio += chunk["data"]
        elif chunk["type"] == "WordBoundary":
            start = chunk["offset"] / TICKS
            words.append({"text": chunk["text"], "start": round(start, 3),
                          "end": round(start + chunk["duration"] / TICKS, 3)})
    out_mp3.write_bytes(bytes(audio))
    return words


async def main(spec_path):
    spec = json.loads(Path(spec_path).read_text(encoding="utf-8"))
    lid = spec["id"]
    audio_dir = ROOT / "public" / lid
    audio_dir.mkdir(parents=True, exist_ok=True)
    timing = {"id": lid, "voice": spec["voice"], "scenes": []}
    for sc in spec["scenes"]:
        mp3 = audio_dir / f"{sc['id']}.mp3"
        for attempt in range(6):  # the free service sometimes drops the connection
            try:
                words = await speak(sc["text"], spec["voice"], spec.get("rate", "+0%"), mp3)
                break
            except edge_tts.exceptions.EdgeTTSException as err:
                if attempt == 5:
                    raise
                print(f"  retry {sc['id']} ({type(err).__name__})")
                await asyncio.sleep(3 * (attempt + 1))
        speech = words[-1]["end"] if words else 3.0
        timing["scenes"].append({"id": sc["id"], "audio": f"{lid}/{sc['id']}.mp3",
                                 "speech": speech, "words": words})
        print(f"{sc['id']:10s} {speech:5.1f}s  {len(words)} words")
    out = ROOT / "src" / lid / "timing.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(timing, ensure_ascii=False, indent=1), encoding="utf-8")
    print("total", round(sum(s["speech"] for s in timing["scenes"]), 1), "s ->", out)


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1]))
