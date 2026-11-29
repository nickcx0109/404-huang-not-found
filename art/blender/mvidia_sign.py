"""Folded-metal headquarters sign with an offset pair of squared hooks."""

from math import hypot


def build(asset):
    asset.box("backplate", (8.4, 0.22, 2.4), surface="metal", metres=2.6)
    asset.box("inset", (8.1, 0.035, 2.1), at=(0, -0.124, 0.15),
              color=asset.color("sign_enamel"))
    for x in (-4, 4):
        for z in (0.18, 2.15):
            asset.box("fastener", (0.075, 0.02, 0.075), at=(x, -0.15, z),
                      color=asset.color("metal"))

    # Two squared hooks face each other across a stepped gap.
    hook = [(-3.70, 0.92), (-3.70, 1.80), (-2.81, 1.80),
            (-2.81, 1.52), (-3.42, 1.52), (-3.42, 0.92)]
    opposite_hook = [(-5.82 - x, 2.44 - z) for x, z in hook]
    for profile in (hook, opposite_hook):
        asset.extrude("squared_hook", profile, axis="y", span=(-0.189, -0.14),
                      glow="accent")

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
