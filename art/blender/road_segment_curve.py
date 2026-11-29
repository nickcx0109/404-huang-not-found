"""A 45-degree right bend with the standard 7 m road cross-section."""

from math import cos, pi, sin

from _lib.ch1_road import road


def build(asset):
    radius = 15
    headings = [i * pi / 48 for i in range(13)]
    road(asset, [(radius * (1 - cos(a)), radius * sin(a), 0.12, a) for a in headings])
