"""Shared cross-section for the Chapter 1 road modules."""

from math import cos, sin


def road(asset, sections):
    """Each station specifies centre X/Y, height and heading from +Y."""

    def point(station, offset, lift):
        x, y, z, heading = station
        return (x + offset * cos(heading), y - offset * sin(heading), z + lift)

    def strip(name, stations, left, right, lift, colour):
        vertices = [point(station, offset, lift) for station in stations for offset in (left, right)]
        faces = [(i, i + 1, i + 3, i + 2) for i in range(0, len(vertices) - 2, 2)]
        asset.mesh(name, vertices, faces, color=asset.color(colour))

    strip("tarmac", sections, -3.1, 3.1, 0, "asphalt")
    for side in (-1, 1):
        strip("shoulder", sections, min(side * 3.1, side * 3.5),
              max(side * 3.1, side * 3.5), 0, "metal_dark")
        strip("edge_paint", sections, side * 2.94 - 0.04, side * 2.94 + 0.04,
              0.005, "paint_white")

        # Close the visible outside edges down to the module base.
        edge = side * 3.5
        vertices = []
        for station in sections:
            top = point(station, edge, 0)
            vertices.extend(((top[0], top[1], 0), top))
        faces = [(i, i + 1, i + 3, i + 2) for i in range(0, len(vertices) - 2, 2)]
        if side == 1:
            faces = [face[::-1] for face in faces]
        asset.mesh("edge", vertices, faces, color=asset.color("metal_dark"))

    for i in range(1, len(sections) - 1, 3):
        strip("centre_dash", sections[i:i + 2], -0.045, 0.045, 0.006, "paint_yellow")

    station = sections[len(sections) // 2]
    x, y, z, heading = station
    for offset in (-1.9, 0.8):
        def patch(u, v):
            return (x + u * cos(heading) + v * sin(heading),
                    y - u * sin(heading) + v * cos(heading),
                    z + 0.009 + v * (sections[-1][2] - sections[0][2]) / 12)
        vertices = [patch(offset + u, v) for u, v in
                    ((0, -0.52), (0.035, -0.52), (0.23, -0.14),
                     (0.08, 0.14), (0.09, 0.53), (0.05, 0.53),
                     (0.04, 0.14), (0.18, -0.14))]
        asset.mesh("crack", vertices, [(0, 1, 2, 7), (7, 2, 3, 6), (6, 3, 4, 5)],
                   color=asset.color("rubber"))

    asset.align_bottom_center()
