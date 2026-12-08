"""ch2_tent: an olive canvas field tent with its front left open, 4 x 3 m.

The defenders of the MVIDIA car park set these up beside their stacks of crates and drums
(storyboard chapter 2, frame 08). Ridge roof on steel poles, closed back and sides, the front
flap rolled up under the eave.

Blender axes: metres, Z up, front toward -Y, origin at the bottom centre.
"""

WIDTH = 4.0      # along X
DEPTH = 3.0      # along Y
EAVE = 1.8
RIDGE = 2.6
SKIN = 0.035     # canvas thickness
OVERHANG = 0.12


def _slab(asset, name, corners, color):
    """A canvas sheet through four corners (counter-clockwise seen from outside), given a
    thickness by pushing a copy of it SKIN straight down."""
    lower = [(x, y, z - SKIN) for x, y, z in corners]
    verts = list(corners) + lower
    faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    asset.mesh(name, verts, faces, color=color)


def build(asset):
    canvas = asset.color("ch2_canvas")
    canvas_dark = tuple(c * 0.72 for c in canvas)
    pole = asset.color("metal_dark")
    rope = asset.color("fabric")
    hx = WIDTH / 2 + OVERHANG
    hy = DEPTH / 2 + OVERHANG
    drop = (EAVE - RIDGE) * OVERHANG / (DEPTH / 2)   # the roof keeps its slope past the eave

    # roof: two sloping sheets meeting at the ridge
    _slab(asset, "roof_front", [(-hx, -hy, EAVE + drop), (hx, -hy, EAVE + drop),
                                (hx, 0, RIDGE), (-hx, 0, RIDGE)], canvas)
    _slab(asset, "roof_back", [(hx, hy, EAVE + drop), (-hx, hy, EAVE + drop),
                               (-hx, 0, RIDGE), (hx, 0, RIDGE)], canvas)

    # closed back wall and two side walls, each with its triangular gable
    asset.box("back", size=(WIDTH, SKIN, EAVE), at=(0, DEPTH / 2, 0), color=canvas_dark)
    for side in (-1, 1):
        x = side * WIDTH / 2
        asset.box("side", size=(SKIN, DEPTH, EAVE), at=(x, 0, 0), color=canvas_dark)
        asset.extrude("gable", [(-DEPTH / 2, EAVE), (DEPTH / 2, EAVE), (0, RIDGE)], axis="x",
                      span=(x - SKIN / 2, x + SKIN / 2), color=canvas_dark)
        # a wide door cut in each side wall is suggested by a darker panel
        asset.box("side_flap", size=(0.01, 1.0, 1.5), at=(x + side * 0.02, -0.6, 0.05),
                  color=tuple(c * 0.55 for c in canvas))

    # the front is open; its flap is rolled up and tied under the eave
    asset.cylinder("rolled_flap", radius=0.12, height=WIDTH - 0.2, segments=8,
                   at=(-(WIDTH - 0.2) / 2, -DEPTH / 2 - 0.06, EAVE - 0.18), rot=(0, 90, 0),
                   color=canvas)
    for x in (-1.2, 0.0, 1.2):
        asset.box("tie", size=(0.04, 0.3, 0.03), at=(x, -DEPTH / 2 - 0.06, EAVE - 0.06),
                  color=rope)

    # poles: four corners, two under the ridge
    for x in (-WIDTH / 2 + 0.05, WIDTH / 2 - 0.05):
        for y in (-DEPTH / 2 + 0.05, DEPTH / 2 - 0.05):
            asset.cylinder("pole", radius=0.035, height=EAVE, at=(x, y, 0), segments=6, color=pole)
        asset.cylinder("ridge_pole", radius=0.035, height=RIDGE - SKIN, at=(x, 0, 0), segments=6,
                       color=pole)
    asset.cylinder("ridge_bar", radius=0.03, height=WIDTH, segments=6,
                   at=(-WIDTH / 2, 0, RIDGE - SKIN - 0.03), rot=(0, 90, 0), color=pole)

    # inside: a folding table under the roof, so the open front does not show an empty box
    wood = asset.color("wood")
    asset.box("table_top", size=(1.8, 0.7, 0.04), at=(0.6, 0.7, 0.74), color=wood)
    for x in (-0.25, 1.45):
        for y in (0.42, 0.98):
            asset.box("table_leg", size=(0.04, 0.04, 0.74), at=(x, y, 0), color=pole)
    asset.box("radio", size=(0.4, 0.3, 0.22), at=(1.0, 0.75, 0.78), color=asset.color("plastic_dark"))
    asset.box("ground_sheet", size=(WIDTH - 0.1, DEPTH - 0.1, 0.02), at=(0, 0, 0), color=canvas_dark)
    asset.align_bottom_center()
