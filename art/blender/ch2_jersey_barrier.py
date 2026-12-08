"""ch2_jersey_barrier: a 2 m concrete jersey barrier painted in red and white blocks.

The entrances of the car park in front of the MVIDIA gate are closed with these (storyboard
chapter 2, frame 08). Concrete body from the shared tiling texture; the paint is a row of
thin blocks standing just proud of both sloped faces, so it reads from either side.

Blender axes: metres, Z up, front toward -Y, origin at the bottom centre.
"""

import math


def build(asset):
    length = 2.0
    # the classic profile: wide foot, short steep step, tall narrow wall
    profile = [(-0.31, 0.0), (0.31, 0.0), (0.31, 0.08), (0.12, 0.3), (0.09, 0.82),
               (-0.09, 0.82), (-0.12, 0.3), (-0.31, 0.08)]
    asset.extrude("body", profile, axis="x", span=(-length / 2, length / 2),
                  surface="concrete", metres=1.2)

    # lifting slots near both ends of the top
    for x in (-0.62, 0.62):
        asset.box("slot", size=(0.16, 0.19, 0.02), at=(x, 0, 0.81), color=asset.color("rubber"))

    # paint: alternating red and white blocks on the upper wall, front and back
    red = asset.color("paint_red")
    white = asset.color("paint_white")
    lean = math.degrees(math.atan2(0.03, 0.52))
    blocks = 8
    width = length / blocks
    for side in (-1, 1):
        for index in range(blocks):
            x = -length / 2 + width * (index + 0.5)
            asset.box("paint", size=(width - 0.004, 0.012, 0.5),
                      at=(x, side * 0.126, 0.3), rot=(side * lean, 0, 0),
                      color=red if index % 2 == 0 else white)
    # a reflector strip along the foot of the front face
    asset.box("reflector", size=(length * 0.9, 0.01, 0.04), at=(0, -0.31 - 0.005, 0.02),
              color=white)
