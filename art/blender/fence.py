"""Weathered welded-mesh fence panel on two steel posts."""

from itertools import product


def build(asset):
    steel = asset.color("metal")
    dark = asset.color("metal_dark")
    rust = asset.color("rust")

    for x in (-0.94, 0.94):
        asset.box("mounting_foot", (0.12, 0.24, 0.035), at=(x, 0, 0), color=rust)
        asset.box("square_post", (0.08, 0.08, 1.96), at=(x, 0, 0.02), color=dark)
        asset.box("post_cap", (0.09, 0.09, 0.02), at=(x, 0, 1.98), color=steel)
        for z, y in product((0.27, 1.78), (-0.046, 0.046)):
            asset.box("rail_clamp", (0.12, 0.015, 0.08), at=(x, y, z - 0.04), color=rust)

    for z in (0.27, 1.78):
        asset.box("cross_rail", (1.84, 0.055, 0.05), at=(0, 0, z - 0.025), color=steel)
    for index in range(-8, 9):
        asset.box("vertical_wire", (0.012, 0.012, 1.51), at=(index * 0.1, 0, 0.27),
                  color=steel)
    for index in range(1, 12):
        asset.box("horizontal_wire", (1.84, 0.012, 0.012), at=(0, -0.009, 0.27 + index * 0.125),
                  color=steel)
