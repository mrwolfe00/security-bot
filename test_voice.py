import io
import json
import unittest
import wave

import numpy as np

import voice


class Speech(unittest.TestCase):
    def test_voice_validation(self):
        for name, text in [("other", "Hello"), ("af_heart", ""), ("af_heart", "x"*401)]:
            with self.assertRaises(ValueError):
                voice.process("/speak", json.dumps(dict(text=text, voice=name)))

    def test_local_round_trip(self):
        data, mime = voice.process("/speak", json.dumps(dict(
            text="How are the firewalls doing today?", voice="af_heart")))
        self.assertEqual(mime, "audio/wav")
        with wave.open(io.BytesIO(data)) as f:
            samples = np.frombuffer(f.readframes(f.getnframes()), dtype="<i2")
            rate = f.getframerate()
        pcm = np.interp(np.arange(0, len(samples), rate/16000), np.arange(len(samples)), samples)
        result, mime = voice.process("/listen", pcm.astype("<i2").tobytes())
        self.assertEqual(mime, "application/json")
        self.assertIn("firewall", json.loads(result)["text"])
