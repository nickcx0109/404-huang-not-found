"""A 10% grade whose end cross-sections match the straight module."""

from _lib.ch1_road import road


def build(asset):
    road(asset, [(0, y, 0.12 + (y + 6) * 0.1, 0) for y in range(-6, 7)])
