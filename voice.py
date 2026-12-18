"""Local speech. Only generated replies are cached, in memory."""
import io
import json
import threading
import wave
from functools import lru_cache

gate = threading.BoundedSemaphore(1)
voices = {"af_heart", "af_bella", "af_sarah", "bf_emma"}


@lru_cache(maxsize=1)
def speaker():
    from kokoro_onnx import Kokoro
    return Kokoro("model.onnx", "voices.bin")


@lru_cache(maxsize=12)
def synthesize(text, name):
    samples, rate = speaker().create(text, voice=name, speed=1.01,
                                     lang="en-gb" if name.startswith("bf") else "en-us")
    data = io.BytesIO()
    with wave.open(data, "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", ""))
        out.writeframes((samples.clip(-1, 1) * 32767).astype("<i2").tobytes())
    return data.getvalue()


@lru_cache(maxsize=1)
def listener():
    import vosk
    vosk.SetLogLevel(-1)
    return vosk.Model("recognition")


def process(path, body):
    if path == "/listen":
        from vosk import KaldiRecognizer
        recognizer = KaldiRecognizer(listener(), 16000)
        recognizer.AcceptWaveform(body)
        return recognizer.FinalResult().encode(), "application/json"
    data = json.loads(body)
    text, name = data["text"], data["voice"]
    if name not in voices or not isinstance(text, str) or not 0 < len(text.strip()) <= 400:
        raise ValueError()
    return synthesize(text, name), "audio/wav"
