"""Unbranded compact hatchback. The red lamps face rearward (+Z in game)."""


def shell(asset, name, sections, colour):
    vertices = [vertex for original_y, width, floor, top in reversed(sections)
                for y in (-original_y,)
                for vertex in ((-width, y, floor), (width, y, floor),
                               (width, y, top - 0.055), (width - 0.085, y, top),
                               (-width + 0.085, y, top), (-width, y, top - 0.055))]
    faces = [tuple(range(6))]
    for start in range(0, len(vertices) - 6, 6):
        for i in range(6):
            a, b = start + i, start + (i + 1) % 6
            faces.append((a, a + 6, b + 6, b))
    faces.append(tuple(reversed(range(len(vertices) - 6, len(vertices)))))
    asset.mesh(name, vertices, faces, color=asset.color(colour))


def build(asset):
    # The pipeline maps Blender -Y to game -Z. The body lies within the measured footprint.
    shell(asset, "body", [(-2.13, 0.80, 0.29, 0.75), (-1.88, 0.86, 0.26, 0.86),
                          (1.30, 0.86, 0.26, 0.80), (1.99, 0.82, 0.30, 0.73),
                          (2.14, 0.75, 0.34, 0.61)], "metal")
    shell(asset, "windows", [(-1.72, 0.76, 0.82, 0.90), (-1.19, 0.68, 0.82, 1.35),
                             (0.47, 0.68, 0.79, 1.35), (1.18, 0.76, 0.79, 0.83)], "glass")
    shell(asset, "roof", [(-1.23, 0.69, 1.30, 1.35), (-1.02, 0.69, 1.32, 1.387),
                          (0.46, 0.69, 1.32, 1.387), (0.58, 0.68, 1.29, 1.34)], "metal")
    for x in (-0.758, 0.758):
        for y in (-1.28, 1.31):
            asset.cylinder("tyre", 0.33, 0.19, at=(x - 0.095, y, 0.33),
                           rot=(0, 90, 0), segments=12, color=asset.color("rubber"))
            hub = x + (0.092 if x > 0 else -0.102)
            asset.cylinder("wheel_hub", 0.17, 0.01, at=(hub, y, 0.33),
                           rot=(0, 90, 0), segments=10, color=asset.color("metal_dark"))
        side = -1 if x < 0 else 1
        asset.box("pillar", (0.048, 0.09, 0.50), at=(side * 0.737, 0.36, 0.83),
                  rot=(0, -side * 9, side * 9), color=asset.color("metal_dark"))
        for y in (-0.23, 0.92):
            asset.box("door_handle", (0.024, 0.14, 0.027), at=(side * 0.848, y, 0.73),
                      color=asset.color("plastic_dark"))
        asset.box("tail_housing", (0.38, 0.045, 0.145), at=(side * 0.57, 2.14, 0.59),
                  color=asset.color("plastic_dark"))
        asset.box("tail_running", (0.31, 0.02, 0.05), at=(side * 0.57, 2.169, 0.665),
                  glow="accent")
        asset.box("tail_lower", (0.19, 0.02, 0.023), at=(side * 0.62, 2.169, 0.623),
                  glow="accent")
        asset.box("headlamp", (0.36, 0.065, 0.105), at=(side * 0.52, -2.10, 0.48),
                  color=asset.color("paint_white"))
    asset.box("rear_bumper", (1.58, 0.13, 0.11), at=(0, 2.10, 0.32),
              color=asset.color("plastic_dark"))
    asset.box("front_grille", (0.61, 0.07, 0.11), at=(0, -2.144, 0.43),
              color=asset.color("plastic_dark"))
    asset.box("plate", (0.33, 0.02, 0.12), at=(0, 2.142, 0.48),
              color=asset.color("metal_dark"))
