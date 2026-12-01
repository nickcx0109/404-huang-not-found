"""Cuts the chainsaw loops (idle and cutting) out of Joseph Sardin's CC0 Stihl MS260 recordings (G28b).

    python tools/audio/cut_chainsaw.py <download folder>

The download folder holds BigSoundBank's originals by sound number (bsb/0982.ogg, bsb/0983.ogg), the
same layout cut_sfx.py uses. Source and license are in web/assets/sfx/CREDITS.md.
Writes web/assets/sfx/chainsaw_idle.ogg and chainsaw_cut.ogg. Needs ffmpeg on PATH and numpy.

For each loop: take a steady stretch of the recording, filter out the surroundings (rumble below the
engine, hiss above it, broadband background with ffmpeg's afftdn), flatten the slow rise and fall in
volume, and cross-fade the end into the start so it repeats without a click. Idle is kept quieter than
cutting, as in the recording.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 44100
FADE = 0.25  # seconds of cross-fade at the loop seam
CLEAN = 'highpass=f=90,highpass=f=90,lowpass=f=11000,afftdn=nr=18:nf=-38:tn=1'
LOOPS = {
    # name: (source, start s, loop length s, target RMS dBFS)
    # Idle: "Chainsaw using" (s0983), a steady stretch of idling between two cuts.
    'chainsaw_idle': ('bsb/0983.ogg', 57.0, 3.0, -18.0),
    # Cutting: "Chainsaw starting" (s0982), the engine held at full throttle.
    'chainsaw_cut': ('bsb/0982.ogg', 14.0, 2.75, -14.0),
}
OUT = Path(__file__).resolve().parents[2] / 'web' / 'assets' / 'sfx'


def decode(source, start, seconds):
    command = ['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(seconds), '-i', str(source),
               '-af', CLEAN, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(command, check=True, capture_output=True).stdout, dtype=np.float32).astype(np.float64)


def flatten(samples, window=0.12):
    """Divides out the slow volume envelope so the loop does not swell and fade."""
    size = int(window * RATE)
    power = np.convolve(samples ** 2, np.ones(size) / size, mode='same')
    envelope = np.sqrt(np.maximum(power, 1e-12))
    return samples * (np.median(envelope) / envelope) ** 0.85


def loop(samples, length):
    n, fade = int(length * RATE), int(FADE * RATE)
    body = samples[:n].copy()
    t = np.linspace(0, np.pi / 2, fade)
    body[:fade] = samples[:fade] * np.sin(t) + samples[n:n + fade] * np.cos(t)
    return body


def level(samples, rms_db, peak_db=-1.0, knee=0.5):
    """Sets the loudness, then soft-limits the few random spikes that would otherwise cap it."""
    samples = samples * 10 ** (rms_db / 20) / np.sqrt(np.mean(samples ** 2))
    limit = 10 ** (peak_db / 20)
    over = np.abs(samples) > knee
    room = limit - knee
    samples[over] = np.sign(samples[over]) * (knee + room * np.tanh((np.abs(samples[over]) - knee) / room))
    return samples


def write(samples, path):
    command = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
               '-c:a', 'libvorbis', '-q:a', '5', str(path)]
    subprocess.run(command, input=samples.astype(np.float32).tobytes(), check=True)


def main(folder):
    for name, (source, start, length, rms_db) in LOOPS.items():
        raw = decode(Path(folder) / source, start, length + FADE + 0.2)
        write(level(loop(flatten(raw), length), rms_db), OUT / f'{name}.ogg')
        print('wrote', OUT / f'{name}.ogg')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
