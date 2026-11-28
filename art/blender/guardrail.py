"""Galvanised W-beam barrier, with folded lips and square steel posts."""

from _lib.ch1_rail import beam, post


def build(asset):
    beam(asset, [(0, -6, 0.57), (0, 6, 0.57)], "metal")
    for y in (-5.9, -4, -2, 0, 2, 4, 5.9):
        post(asset, y)
    asset.align_bottom_center()
