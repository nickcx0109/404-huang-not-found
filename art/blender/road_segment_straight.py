"""A 7 m wide, 12 m long mountain-road module."""

from _lib.ch1_road import road


def build(asset):
    road(asset, [(0, y, 0.12, 0) for y in range(-6, 7)])
