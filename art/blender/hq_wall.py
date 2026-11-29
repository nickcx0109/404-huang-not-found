"""Precast headquarters facade with a plinth and recessed service panels."""


def build(asset):
    dark = asset.color("metal_dark")
    trim = asset.color("metal")
    asset.box("precast_core", (16, 2.7, 11.88), at=(0, 0.15, 0),
              surface="concrete", metres=2.8)
    asset.box("coping", (16, 3, 0.16), at=(0, 0, 11.84),
              surface="concrete", metres=2.8)
    asset.box("plinth", (16, 0.23, 1.05), at=(0, -1.315, 0),
              surface="concrete", metres=2.2)
    for bay in range(4):
        x = -6 + bay * 4
        for tier in range(3):
            z = 1.08 + tier * 3.58
            asset.box("precast_panel", (3.94, 0.18, 3.51), at=(x, -1.24, z),
                      surface="concrete", metres=2.8)
        asset.box("panel_recess", (2.98, 0.024, 0.88), at=(x, -1.34, 6.45), color=dark)
        for offset in (-0.28, -0.14, 0, 0.14, 0.28):
            asset.box("louvre", (2.83, 0.045, 0.055), at=(x, -1.37, 6.86 + offset), color=trim)
    for x in (-7.85, -4, 0, 4, 7.85):
        asset.box("vertical_joint", (0.15, 0.11, 10.65), at=(x, -1.36, 1.12), color=dark)
