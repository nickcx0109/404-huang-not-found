"""Cuts the game's short sound effects out of the downloaded CC0 recordings (G28).

    python tools/audio/cut_sfx.py <download folder> [name prefix]

The download folder holds the original files under the names in SOURCES (BigSoundBank's are named by
their sound number, e.g. bsb/1988.ogg). With a name prefix (say "pouncer_laugh") only the cuts starting
with it are made, so a few new sounds can be added without the whole download. Where each one comes from is in web/assets/sfx/CREDITS.md.
Writes mono 44.1 kHz .ogg files into web/assets/sfx/real/. Needs ffmpeg on PATH.

Each entry: output name, source, start and length in seconds, peak level in dB, and optional extra
ffmpeg filters (a pitch change, a longer fade). Every cut is high-passed to take out rumble, trimmed of
leading silence and faded out at the end so it never clicks.
"""
import subprocess
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'web' / 'assets' / 'sfx' / 'real'
SHELLS = 'oga/shotgun/ShotgunSounds'


def pitch(factor):
    """Higher (factor > 1) or lower pitch, and shorter or longer with it, like a tape played faster."""
    return f'asetrate={round(44100 * factor)},aresample=44100'


# Reload sounds are quick clicks that disappear under gunfire: squeeze them so the whole click is loud.
LOUD = 'agate=threshold=0.015:ratio=8:attack=0.5:release=40,acompressor=threshold=-32dB:ratio=10:attack=0.3:release=60:makeup=4'


CUTS = [
    # Revolver and shotgun, one round at a time (G27).
    ('shell_insert_1', f'{SHELLS}/Subsequent Shells.mp3', 0.62, 0.36, -1, LOUD),
    ('shell_insert_2', f'{SHELLS}/Subsequent Shells.mp3', 0.98, 0.36, -1, LOUD),
    ('shell_insert_3', f'{SHELLS}/First Shell.mp3', 0.30, 0.32, -1, LOUD),
    ('shotgun_pump', f'{SHELLS}/Rack.mp3', 0.58, 0.55, -1, LOUD),
    ('round_revolver_1', f'{SHELLS}/Subsequent Shells.mp3', 0.62, 0.36, -1, pitch(1.6) + ',' + LOUD),
    ('round_revolver_2', f'{SHELLS}/First Shell.mp3', 0.30, 0.32, -1, pitch(1.7) + ',' + LOUD),
    ('revolver_close', 'bsb/1985.ogg', 0.28, 0.2, -1, LOUD),
    # Magazine handling before insertion, then the slide release in a separate recording (G30).
    ('magazine_eject', 'bsb/1989.ogg', 0.08, 0.22, -1, LOUD),
    ('weapon_cock', 'bsb/1984.ogg', 1.44, 0.19, -1, LOUD),
    # Topping up at an ammo box.
    ('ammo_refill', 'bsb/1989.ogg', 0.08, 0.67, -1, LOUD),
    # A spent case falling on the ground a moment after each shot.
    ('casing_9mm_1', 'bsb/1355.ogg', 0.05, 0.6, -16, ''),
    ('casing_9mm_2', 'bsb/1356.ogg', 0.03, 0.5, -16, ''),
    ('casing_9mm_3', 'bsb/1357.ogg', 0.04, 0.45, -16, ''),
    ('casing_rifle_1', 'bsb/1361.ogg', 0.02, 0.5, -15, ''),
    ('casing_rifle_2', 'bsb/1362.ogg', 0.03, 0.45, -15, ''),
    ('casing_rifle_3', 'bsb/1367.ogg', 0.05, 0.55, -15, ''),
    # Bullets hitting a zombie, a headshot, the kill.
    ('hit_1', 'oga/squish_01_0.mp3', 0, 0.3, -7, ''),
    ('hit_2', 'oga/squish_02.mp3', 0, 0.3, -7, ''),
    ('hit_3', 'oga/squish_03.mp3', 0, 0.3, -7, ''),
    ('hit_4', 'oga/squish_04.mp3', 0, 0.3, -7, ''),
    ('headshot_1', 'oga/squishsplat_impact.mp3', 0, 0.24, -3, ''),
    ('headshot_2', 'oga/squish_06.mp3', 0, 0.4, -4, pitch(0.85)),
    ('kill', 'oga/squishpop.mp3', 0, 0.3, -6, pitch(0.8)),
    # The bat.
    ('swing', 'bsb/1796.ogg', 0.22, 0.42, -6, ''),
    ('bat_hit', 'bsb/2460.ogg', 0.06, 0.4, -2, ''),
    # The local player.
    ('hurt_1', 'oga/hurt/slightscream-01.flac', 0, 0.46, -4, ''),
    ('hurt_2', 'oga/hurt/slightscream-03.flac', 0, 0.56, -4, ''),
    ('hurt_3', 'oga/hurt/slightscream-06.flac', 0, 0.52, -4, ''),
    ('hurt_4', 'oga/hurt/slightscream-08.flac', 0, 0.42, -4, ''),
    ('hurt_5', 'oga/hurt/slightscream-12.flac', 0, 0.39, -4, ''),
    ('heal', 'bsb/297.ogg', 2.85, 1.0, -9, 'afade=t=in:d=0.05'),
    ('throw_1', 'bsb/573.ogg', 2.48, 0.4, -6, ''),
    ('throw_2', 'bsb/573.ogg', 8.2, 0.4, -6, ''),
    # Picking things up.
    ('pickup_gun', 'bsb/1984.ogg', 0.08, 0.4, -4, ''),
    ('pickup_melee_1', 'bsb/576.ogg', 2.5, 0.45, -5, ''),
    ('pickup_melee_2', 'bsb/576.ogg', 3.3, 0.5, -5, ''),
    ('pickup_item', 'bsb/14.ogg', 3.0, 0.5, -8, ''),
    # Waves.
    ('wave_start', 'bsb/3259.ogg', 1.0, 6.0, -9, 'afade=t=out:st=3.5:d=2.5'),
    ('wave_clear', 'bsb/292.ogg', 0.0, 2.5, -9, 'afade=t=out:st=1.2:d=1.3'),
    ('game_over', 'bsb/292.ogg', 0.0, 5.5, -7, pitch(0.55) + ',afade=t=out:st=4:d=6'),
    # The Pouncer's clown-like laugh while it roams (G68): two CC0 laughs, pitched down to sound sicker.
    ('pouncer_laugh_1', 'oga/laugh/eviljest.flac', 0.0, 2.2, -3, pitch(0.88)),
    ('pouncer_laugh_2', 'oga/laugh/eviljest.flac', 1.25, 2.0, -3, pitch(0.82)),
    ('pouncer_laugh_3', 'oga/laugh/eviljest.flac', 0.05, 1.1, -3, pitch(0.78)),
    ('pouncer_laugh_4', 'oga/laugh/evil_laugh3-filtered.ogg', 0.0, 1.8, -3, pitch(0.85)),
]


def cut(source, name, start, length, peak_db, extra):
    filters = ['highpass=f=60', 'silenceremove=start_periods=1:start_threshold=-50dB']
    if extra:
        filters.append(extra)
    filters.append('areverse,afade=t=in:d=0.04,areverse')  # fade the very end, whatever its length now
    probe = ['ffmpeg', '-hide_banner', '-nostats', '-ss', str(start), '-t', str(length), '-i', str(source),
             '-af', ','.join(filters) + ',volumedetect', '-ac', '1', '-f', 'null', '-']
    report = subprocess.run(probe, capture_output=True, text=True, check=True).stderr
    measured = float(report.split('max_volume:')[1].split('dB')[0])
    gain = f'volume={peak_db - measured:.2f}dB'
    command = ['ffmpeg', '-v', 'error', '-y', '-ss', str(start), '-t', str(length), '-i', str(source),
               '-af', ','.join(filters + [gain]), '-ac', '1', '-ar', '44100',
               '-c:a', 'libvorbis', '-q:a', '5', str(OUT / f'{name}.ogg')]
    subprocess.run(command, check=True)


# Sounds put together from two cuts, one after the other: a magazine pushed in, then the slide let go.
JOINS = [
    ('reload_1', [('bsb/1988.ogg', 0.30, 0.16), ('bsb/1984.ogg', 1.44, 0.2)], -1),
    ('reload_2', [('bsb/1989.ogg', 0.28, 0.18), ('bsb/1985.ogg', 0.30, 0.18)], -1),
]


def join(downloads, name, parts, peak_db):
    inputs, chains = [], []
    for index, (source, start, length) in enumerate(parts):
        inputs += ['-ss', str(start), '-t', str(length), '-i', str(Path(downloads) / source)]
        chains.append(f'[{index}:a]aformat=channel_layouts=mono:sample_rates=44100,highpass=f=60,'
                      f'areverse,afade=t=in:d=0.02,areverse[p{index}]')
    joined = ''.join(f'[p{index}]' for index in range(len(parts))) + f'concat=n={len(parts)}:v=0:a=1,{LOUD}'
    graph = ';'.join(chains) + ';' + joined
    report = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', *inputs, '-filter_complex', graph + ',volumedetect',
                             '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    measured = float(report.split('max_volume:')[1].split('dB')[0])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex',
                    graph + f',volume={peak_db - measured:.2f}dB', '-ac', '1', '-ar', '44100',
                    '-c:a', 'libvorbis', '-q:a', '5', str(OUT / f'{name}.ogg')], check=True)


def main(downloads, prefix=''):
    OUT.mkdir(parents=True, exist_ok=True)
    for name, source, start, length, peak_db, extra in CUTS:
        if not name.startswith(prefix):
            continue
        cut(Path(downloads) / source, name, start, length, peak_db, extra)
        print('wrote', name)
    for name, parts, peak_db in JOINS:
        if not name.startswith(prefix):
            continue
        join(downloads, name, parts, peak_db)
        print('wrote', name)


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    main(*sys.argv[1:])
