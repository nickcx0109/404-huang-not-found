"""Low-poly snag with exposed buttress roots and a broken fork."""

from math import cos, sin, tau


def limb(asset, name, stations, colour):
    # Horizontal rings are enough for the steep branches and keep the repeated mesh cheap.
    sides = 5
    vertices = [(x + r * cos(i * tau / sides), y + r * sin(i * tau / sides), z)
                for x, y, z, r in stations for i in range(sides)]
    faces = [tuple(reversed(range(sides)))]
    for start in range(0, len(vertices) - sides, sides):
        for i in range(sides):
            a, b = start + i, start + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    asset.mesh(name, vertices, faces, color=asset.color(colour))


def build(asset):
    limb(asset, "trunk", [(0, 0, 0, 0.37), (0.03, -0.05, 1.1, 0.25),
                          (-0.1, 0.1, 4.3, 0.18), (0.08, 0.08, 6.7, 0.1),
                          (0.38, 0.19, 8.2, 0.035)], "wood_dark")
    limbs = [
        [(-0.1, 0.08, 3.45, 0.15), (-0.92, 0.26, 4.35, 0.1), (-1.82, 0.43, 5.4, 0.035)],
        [(-0.85, 0.26, 4.23, 0.075), (-1.11, 0.17, 5.69, 0.016)],
        [(0, 0.09, 4.95, 0.14), (0.72, -0.36, 5.63, 0.085), (1.59, -0.67, 6.1, 0.024)],
        [(0.62, -0.31, 5.55, 0.07), (1.03, -0.39, 7.04, 0.017)],
        [(0.07, 0.08, 6.4, 0.09), (-0.57, -0.56, 7.45, 0.018)],
        [(-0.62, -0.32, 0, 0.09), (0, 0, 0.74, 0.23)],
        [(0.6, -0.29, 0, 0.10), (0.06, -0.03, 0.66, 0.22)],
        [(0.28, 0.68, 0, 0.09), (0.03, 0.03, 0.70, 0.23)],
    ]
    for i, stations in enumerate(limbs):
        limb(asset, "limb_%d" % i, stations, "wood_dark")
    asset.align_bottom_center()
