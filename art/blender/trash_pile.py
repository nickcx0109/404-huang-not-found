"""A curbside heap of tied refuse bags, collapsed carton and loose scraps."""

from math import cos, pi, sin


def refuse_bag(asset, at, radii, height, heading):
    width, depth = radii
    # Asymmetric rings give the bag creases and a gathered neck.
    bulges = (1, 0.8, 1.04, 0.91, 0.98, 0.86, 1.07, 0.92)
    rings = ((0, 0.66, 0), (0.33, 1, -0.08), (0.67, 0.79, 0.07),
             (0.89, 0.34, 0.14), (0.94, 0.10, 0.17))
    vertices = []
    for z, radius, shift in rings:
        for side, bulge in enumerate(bulges):
            angle = side * pi / 4
            vertices.append((width * (radius * bulge * cos(angle) + shift),
                             depth * radius * bulge * sin(angle), height * z))
    faces = [tuple(reversed(range(8)))]
    for ring in range(len(rings) - 1):
        for side in range(8):
            start = ring * 8 + side
            following = ring * 8 + (side + 1) % 8
            faces.extend(((start, following, following + 8), (start, following + 8, start + 8)))
    faces.append(tuple(range(len(vertices) - 8, len(vertices))))
    asset.mesh("creased_bag", vertices, faces, at=at, rot=(0, 0, heading),
               color=asset.color("plastic_dark"))

    angle = heading * pi / 180
    x, y, z = at
    knot_x = x + width * 0.17 * cos(angle)
    knot_y = y + width * 0.17 * sin(angle)
    asset.cylinder("gathered_plastic", min(radii) * 0.12, height * 0.09,
                   at=(knot_x, knot_y, z + height * 0.91), segments=5,
                   radius_top=min(radii) * 0.19, color=asset.color("metal_dark"))


def build(asset):
    refuse_bag(asset, (-0.28, 0.09, 0), (0.37, 0.29), 0.53, 19)
    refuse_bag(asset, (0.25, 0.15, 0), (0.28, 0.24), 0.40, -31)
    refuse_bag(asset, (0.02, -0.19, 0.04), (0.30, 0.24), 0.35, -15)

    cardboard = asset.color("wood")
    asset.box("crushed_carton", (0.39, 0.29, 0.11), at=(0.41, -0.23, 0),
              rot=(0, 0, -22), taper=0.84, color=cardboard)
    asset.box("open_flap", (0.33, 0.13, 0.013), at=(0.41, -0.36, 0.1),
              rot=(19, 0, -22), color=cardboard)
    asset.box("paper_scrap", (0.18, 0.12, 0.009), at=(-0.36, -0.26, 0),
              rot=(0, 0, 32), color=asset.color("fabric"))
    asset.cylinder("discarded_can", 0.037, 0.13, at=(-0.43, -0.13, 0.037),
                   rot=(90, 0, 31), segments=8, color=asset.color("metal"))
    asset.align_bottom_center()
