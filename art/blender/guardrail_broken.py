"""An impact pulled the rusty rail down and tore it away from its posts."""

from _lib.ch1_rail import beam, post


def build(asset):
    beam(asset, [(0, -4.5, 0.57), (0, -0.15, 0.57), (0.05, 0.75, 0.38)], "metal")
    beam(asset, [(-0.065, 1.05, 0.27), (-0.055, 2.1, 0.17),
                 (0.015, 3.35, 0.13), (0.04, 4.5, 0.19)], "rust")
    for y in (-4.4, -2.2, 0):
        post(asset, y)
    post(asset, 2.2, 62)
    post(asset, 3.4, 50)
    asset.align_bottom_center()
