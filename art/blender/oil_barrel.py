"""Faceted oil drum with rolled rims, pressed ribs and an unlettered stencil."""

from math import cos, pi, sin


def build(asset):
    paint = asset.color("paint_yellow")
    steel = asset.color("metal_dark")
    rust = asset.color("rust")
    asset.cylinder("painted_shell", 0.278, 0.85, at=(0, 0, 0.02), color=paint, segments=12)

    asset.cylinder("bottom_rim", 0.3, 0.03, color=steel, segments=12)
    # A hollow rolled lip leaves the pressed lid visible below it.
    angles = [index * pi / 6 for index in range(12)]
    rings = ((0.3, 0.861), (0.3, 0.9), (0.265, 0.9), (0.265, 0.861))
    vertices = [(radius * cos(angle), radius * sin(angle), z)
                for radius, z in rings for angle in angles]
    faces = []
    for ring in range(4):
        start = ring * 12
        end = ((ring + 1) % 4) * 12
        for side in range(12):
            following = (side + 1) % 12
            faces.append((start + side, start + following, end + following, end + side))
    asset.mesh("rolled_top_lip", vertices, faces, color=steel)
    for z in (0.25, 0.61):
        asset.cylinder("pressed_rib", 0.292, 0.045, at=(0, 0, z), color=rust, segments=12)

    asset.cylinder("lid_inset", 0.273, 0.012, at=(0, 0, 0.868),
                   color=asset.color("metal"), segments=12)
    # The plugs sit below the lip.
    for x, y, radius in ((0.15, 0.02, 0.046), (-0.13, -0.05, 0.029)):
        asset.cylinder("bung_plug", radius, 0.006, at=(x, y, 0.879), color=rust, segments=8)
        asset.cylinder("plug_head", radius * 0.54, 0.005, at=(x, y, 0.884),
                       color=steel, segments=6)

    # Each painted chip sits on one flat face of the drum.
    distance = 0.278 * cos(pi / 12) + 0.001
    for face, z, width, height in ((0, 0.43, 0.09, 0.065), (1, 0.35, 0.055, 0.032),
                                  (3, 0.68, 0.071, 0.065), (8, 0.19, 0.075, 0.045),
                                  (10, 0.43, 0.09, 0.065), (11, 0.43, 0.11, 0.065)):
        angle = (face + 0.5) * pi / 6
        asset.box("worn_stencil" if z == 0.43 else "paint_loss", (width, 0.002, height),
                  at=(distance * cos(angle), distance * sin(angle), z),
                  rot=(0, 0, (face + 0.5) * 30 - 90), color=steel if z == 0.43 else rust)
