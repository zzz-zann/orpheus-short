#!/usr/bin/env python3
"""
Generate narration audio and word timings for Orpheus short.
Uses Edge TTS (Microsoft TTS) for high-quality voice synthesis.
"""
import asyncio
import json
import edge_tts
import os
import re
from pathlib import Path

# The full narration script from SCRIPT.md
NARRATION = """Orpheus charmed the Lord of the Dead with a song, but lost his wife because he looked back.
It's the oldest story about a single rule, and the one guy who couldn't follow it.
Orpheus played like no one else — trees bent, rivers stopped, even stones wept.
His wife Eurydice dies on their wedding day, bitten by a snake in the grass.
He doesn't mourn. He walks straight down to the Underworld, lyre in hand.
The gates open. Cerberus falls asleep. He plays for Hades and Persephone.
The King of the Dead says yes — she can go. One condition: don't look back.
Not once. Not until you both see the sun.
Orpheus walks. She follows. The path climbs. The light grows.
Every step, the silence behind him gets louder.
Is she there? Did they trick me? The doubt screams louder than his music.
Ten steps from the surface, he cracks. He turns.
She's there — reaching for him, mouth opening — then gone. Pulled back into shadow.
Luckily, he got to keep the lyre.
Unluckily, he got to keep the lyre.
You see, the rule wasn't a test of trust. It was a test of patience.
Like waiting for water to boil — the second you lift the lid, the steam escapes.
He had the music that moved gods, but not the seconds to let her arrive.
Orpheus spent the rest of his life singing to trees that didn't answer back.
And the Maenads? They tore him apart for ignoring them.
His head floated downriver, still singing.
The rule was simple. The waiting was the hard part."""

async def generate_audio_and_timings():
    """Generate MP3 audio and word-level timestamps using Edge TTS."""

    # Voice: en-US-ChristopherNeural (male, storytelling quality)
    voice = "en-US-ChristopherNeural"

    communicate = edge_tts.Communicate(NARRATION, voice, boundary="WordBoundary", rate="+50%")

    # Output paths
    audio_path = Path("public/audio/orpheus_narration.mp3")
    timing_path = Path("public/audio/orpheus_timing.json")

    # Collect word boundaries
    word_timings = []
    submaker = edge_tts.SubMaker()

    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_path.parent.mkdir(parents=True, exist_ok=True)
            with open(audio_path, "ab") as f:
                f.write(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            # WordBoundary events contain: offset (100ns units), duration (100ns units), text
            offset_ms = chunk["offset"] / 10_000  # convert to ms
            duration_ms = chunk["duration"] / 10_000
            word = chunk["text"]
            word_timings.append({
                "word": word,
                "start": offset_ms,
                "end": offset_ms + duration_ms,
                "duration": duration_ms
            })
            # Also add to SubMaker for SRT generation
            submaker.feed({"type": "WordBoundary", "offset": chunk["offset"], "duration": chunk["duration"], "text": word})

    # Save word timing JSON
    with open(timing_path, "w") as f:
        json.dump({
            "words": word_timings,
            "total_duration_ms": word_timings[-1]["end"] if word_timings else 0,
            "fps": 30
        }, f, indent=2)

    # Also save SRT for reference
    srt_path = Path("public/audio/orpheus_narration.srt")
    with open(srt_path, "w") as f:
        f.write(submaker.get_srt())

    print(f"Audio saved to: {audio_path}")
    print(f"Timing JSON saved to: {timing_path}")
    print(f"SRT saved to: {srt_path}")
    print(f"Total words: {len(word_timings)}")
    print(f"Total duration: {word_timings[-1]['end']/1000:.2f}s" if word_timings else "No words")

if __name__ == "__main__":
    asyncio.run(generate_audio_and_timings())