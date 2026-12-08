"""ch2_crate_stack: supply crates stacked by the defenders, about 1.2 x 1.2 m.

Two wooden crates on the ground, an olive ammunition box on top of the larger one and a
strap holding them together. Placed inside the sandbag emplacements and beside the tents of
the chapter 2 car park (storyboard frame 08).

Blender axes: metres, Z up, front toward -Y, origin at the bottom centre.
"""


def crate(asset, at, size, body, frame, turn=0.0):
    """Plank crate: panels with a darker frame standing a little proud of them."""
    sx, sy, sz = size
    plank = 0.07
    proud = 0.02
    x0, y0, z0 = at
    asset.box("panels", size=(sx - proud * 2, sy - proud * 2, sz - proud), at=(x0, y0, z0 + proud / 2),
              color=body, rot=(0, 0, turn))
    for z in (z0, z0 + sz - plank):
        asset.box("rail", size=(sx, sy, plank), at=(x0, y0, z), color=frame, rot=(0, 0, turn))
    asset.box("batten", size=(plank, sy + 0.005, sz - plank * 2), at=(x0, y0, z0 + plank),
              color=frame, rot=(0, 0, turn))


def build(asset):
    wood = asset.color("wood")
    dark = asset.color("wood_dark")
    olive = asset.color("ch2_crate_olive")
    olive_dark = tuple(c * 0.7 for c in olive)
    metal = asset.color("metal_dark")

    crate(asset, (-0.2, 0.0, 0.0), (0.9, 0.8, 0.66), wood, dark)
    crate(asset, (0.42, 0.12, 0.0), (0.56, 0.6, 0.5), wood, dark, turn=9)

    # ammunition box on top: lid, handles and a stencil band
    asset.box("ammo_box", size=(0.72, 0.38, 0.3), at=(-0.22, -0.05, 0.66), color=olive)
    asset.box("ammo_lid", size=(0.74, 0.4, 0.05), at=(-0.22, -0.05, 0.96), color=olive_dark)
    for x in (-0.5, 0.06):
        asset.box("handle", size=(0.12, 0.42, 0.03), at=(x, -0.05, 0.86), color=metal)
    asset.box("stencil", size=(0.3, 0.005, 0.06), at=(-0.22, -0.243, 0.78),
              color=asset.color("paint_yellow"))

    # a cargo strap over the big crate
    asset.box("strap", size=(0.05, 0.82, 0.008), at=(0.08, 0.0, 0.66), color=asset.color("rubber"))
    for y in (-0.41, 0.41):
        asset.box("strap_side", size=(0.05, 0.008, 0.66), at=(0.08, y, 0.0), color=asset.color("rubber"))
    asset.align_bottom_center()
