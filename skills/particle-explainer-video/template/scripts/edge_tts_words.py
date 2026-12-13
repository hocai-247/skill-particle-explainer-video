"""Speak stdin with edge-tts. Usage: edge_tts_words.py VOICE RATE OUT.mp3  -> word boundaries as JSON on stdout.

The free service often accepts a request for a vi-VN voice and then hangs up without audio, so it is sent again, with a pause.
"""
import asyncio
import json
import sys

import aiohttp
import edge_tts

TRIES = 8
CHUNK_SECONDS = 25


async def speak(text, voice, rate):
    # edge-tts 7 defaults to sentence boundaries; word boundaries must be requested.
    stream = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary", max_retries=0).stream()
    audio, words = bytearray(), []
    try:
        while True:
            try:
                chunk = await asyncio.wait_for(stream.__anext__(), CHUNK_SECONDS)
            except StopAsyncIteration:
                break
            if chunk["type"] == "audio":
                audio += chunk["data"]
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7
                words.append({"text": chunk["text"], "start": start, "end": start + chunk["duration"] / 1e7})
    finally:
        await stream.aclose()
    if not audio or not words:
        raise edge_tts.exceptions.NoAudioReceived("empty answer")
    return bytes(audio), words


async def main():
    voice, rate, out = sys.argv[1:4]
    text = sys.stdin.read().strip()
    for attempt in range(1, TRIES + 1):
        try:
            audio, words = await speak(text, voice, rate)
            break
        except (edge_tts.exceptions.EdgeTTSException, aiohttp.ClientError, asyncio.TimeoutError, OSError) as e:
            if attempt == TRIES:
                sys.exit(f"no audio after {TRIES} tries ({type(e).__name__}); this free voice is busy now")
            await asyncio.sleep(min(attempt, 3))
    with open(out, "wb") as f:
        f.write(audio)
    json.dump(words, sys.stdout)


asyncio.run(main())
