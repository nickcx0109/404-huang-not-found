"""ch2_hedgehog: a czech hedgehog, three steel beams welded across each other.

Stands in the entrances of the chapter 2 car park (storyboard frame 08) where the horde
comes in. The three beams are the axes of a cube turned so that one corner points straight
up: each beam leans the same way off the vertical and the structure rests on three feet.

Blender axes: metres, Z up, front toward -Y, origin at the bottom centre.
"""

import math


def _normal(v):
    length = math.sqrt(sum(c * c for c in v))
    return tuple(c / length for c in v)


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _turn_corner_up():
    """Rotation (as three column vectors) that takes the cube diagonal (1, 1, 1) to +Z."""
    up = _normal((1, 1, 1))
    side = _normal(_cross((0, 0, 1), up))           # axis of the turn
    angle = -math.acos(up[2])                        # turning +Z onto the diagonal, backwards
    c, s = math.cos(angle), math.sin(angle)
    x, y, z = side

    def turn(v):
        # Rodrigues: v cos + (k x v) sin + k (k . v)(1 - cos)
        k_cross = _cross(side, v)
        dot = x * v[0] + y * v[1] + z * v[2]
        return tuple(v[i] * c + k_cross[i] * s + side[i] * dot * (1 - c) for i in range(3))

    return [turn(axis) for axis in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]


def _beam(asset, name, centre, axis, length, width, color):
    """Square steel beam of `width`, centred on `centre`, running along `axis`."""
    a = _normal(axis)
    helper = (0, 0, 1) if abs(a[2]) < 0.9 else (1, 0, 0)
    u = _normal(_cross(a, helper))
    v = _cross(a, u)
    h = width / 2
    verts = []
    for end in (-length / 2, length / 2):
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            verts.append(tuple(centre[i] + a[i] * end + (u[i] * su + v[i] * sv) * h for i in range(3)))
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    asset.mesh(name, verts, faces, color=color)


def build(asset):
    steel = asset.color("metal_dark")
    rust = asset.color("rust")
    length = 2.1
    width = 0.14
    axes = _turn_corner_up()
    # each foot touches the ground: centre height = half length * cos(angle off vertical)
    height = length / 2 * axes[0][2] + width * 0.6
    centre = (0, 0, height)
    for index, axis in enumerate(axes):
        _beam(asset, "beam", centre, axis, length, width, rust if index == 1 else steel)
        # a flat welded foot plate under the lower end
        foot = tuple(centre[i] - axis[i] * length / 2 for i in range(3))
        asset.box("foot", size=(0.2, 0.2, 0.025), at=(foot[0], foot[1], 0), color=rust)
    # gusset plates where the beams cross
    asset.box("gusset", size=(0.26, 0.26, 0.26), at=(0, 0, height - 0.13), color=rust,
              rot=(35, 0, 45))
    asset.align_bottom_center()
