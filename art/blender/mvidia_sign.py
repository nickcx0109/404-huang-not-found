"""Folded-metal headquarters sign with a three-tile crystalline emblem."""

from math import hypot


def build(asset):
    asset.box("backplate", (8.4, 0.22, 2.4), surface="metal", metres=2.6)
    asset.box("inset", (8.1, 0.035, 2.1), at=(0, -0.124, 0.15),
              color=asset.color("metal_dark"))
    for x in (-4, 4):
        for z in (0.18, 2.15):
            asset.box("fastener", (0.075, 0.02, 0.075), at=(x, -0.15, z),
                      color=asset.color("metal"))

    # Three facets of a split crystal with a central triangular gap.
    facets = [
        [(0.05, 0.87), (0.52, 1.78), (0.72, 1.23)],
        [(0.21, 0.69), (0.84, 1.05), (1.48, 0.69)],
        [(0.96, 1.23), (1.16, 1.78), (1.63, 0.87)],
    ]
    for facet in facets:
        asset.extrude("crystal_facet", facet, axis="y", span=(-0.189, -0.14),
                      at=(-3.8, 0, 0), glow="accent")

    glyphs = [
        (0.89, [(0, 0, 0, 1), (0, 1, .45, .43), (.45, .43, .89, 1), (.89, 1, .89, 0)]),
        (0.78, [(0, 1, .39, 0), (.39, 0, .78, 1)]),
        (0.26, [(0, 0, .26, 0), (.13, 0, .13, 1), (0, 1, .26, 1)]),
        (0.77, [(0, 0, 0, 1), (0, 1, .55, 1), (.55, 1, .77, .77),
                (.77, .77, .77, .23), (.77, .23, .55, 0), (.55, 0, 0, 0)]),
        (0.26, [(0, 0, .26, 0), (.13, 0, .13, 1), (0, 1, .26, 1)]),
        (0.82, [(0, 0, .41, 1), (.41, 1, .82, 0), (.16, .39, .66, .39)]),
    ]
    cursor = -1.7
    for index, (width, strokes) in enumerate(glyphs):
        for x0, z0, x1, z1 in strokes:
            stroke(asset, cursor + x0 * 1.15, 0.67 + z0 * 1.12,
                   cursor + x1 * 1.15, 0.67 + z1 * 1.12,
                   "accent_faulty" if index == 3 else "accent")
        cursor += width * 1.15 + 0.25
    asset.align_bottom_center()


def stroke(asset, x0, z0, x1, z1, glow):
    dx, dz = x1 - x0, z1 - z0
    length = hypot(dx, dz)
    ux, uz = dx / length * 0.072, dz / length * 0.072
    profile = [
        (x0 - ux - uz, z0 - uz + ux),
        (x0 - ux + uz, z0 - uz - ux),
        (x1 + ux + uz, z1 + uz - ux),
        (x1 + ux - uz, z1 + uz + ux),
    ]
    asset.extrude("channel_letter", profile, axis="y", span=(-0.19, -0.14), glow=glow)
