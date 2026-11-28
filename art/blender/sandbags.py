"""Three staggered courses of filled, stitched canvas sacks."""

from random import Random


def build(asset):
    rng = Random(44)
    canvas = [(0.28, 0.235, 0.135), (0.34, 0.29, 0.18), (0.25, 0.235, 0.16)]
    for row, count in enumerate((6, 5, 6)):
        length = (5 - row * 0.14) / count
        depth = 0.9 - row * 0.085
        for index in range(count):
            x = (index - (count - 1) / 2) * length
            z = row * 0.35
            at = (x, rng.uniform(-0.012, 0.012), z)
            color = rng.choice(canvas)
            sack(asset, length, depth, at, color)
            asset.box("folded_end", (0.032, depth * 0.57, 0.035),
                      at=(x + length * 0.44, at[1], z + 0.184),
                      color=tuple(channel * 0.73 for channel in color))
    asset.align_bottom_center()


def sack(asset, length, depth, at, color):
    corners = [(-.37, -.5), (.36, -.5), (.5, -.28), (.49, .25),
               (.34, .5), (-.36, .49), (-.5, .25), (-.5, -.25)]
    rings = [(0.0, .76), (.15, 1), (.25, .97), (.4, .68)]
    vertices = [(x * length * taper, y * depth * taper, z)
                for z, taper in rings for x, y in corners]
    sides = len(corners)
    faces = [tuple(reversed(range(sides))), tuple(range(3 * sides, 4 * sides))]
    for row in range(3):
        for side in range(sides):
            a = row * sides + side
            b = row * sides + (side + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    asset.mesh("canvas_sack", vertices, faces, at=at, color=color)
