"""escape_car: the armoured jeep the three heroes escape in at the end of chapter 1.

Drawn from the chapter 2 storyboard (docs/story/cutscenes/storyboard/ch2/01, 08, 09): a boxy,
lifted, old military 4x4 with flat sides and an upright windscreen; welded steel mesh over every
window and cages over the lamps; the spare wheel on the rear door; heavy tube bumpers with tow
shackles, a bull bar and rock sliders; big knobbly tyres under flared arches; a roof rack with a
crate, an ammo box, jerry cans and a rolled tarp, strapped down; riveted patch plates, mud, rust
and blood. Dull grey-olive paint.

Blender axes: front toward -Y, so the glowing red tail lamps face +Y (the game's +Z, toward the
road the players come up). Only what a player on foot sees is modelled; the underside is a few
dark rails so the gap under the body is not see-through.
"""

from math import cos, pi, sin
from random import Random

# ---- small vector helpers -------------------------------------------------------------------------


def add(*vectors):
    return tuple(sum(c) for c in zip(*vectors))


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def mul(v, s):
    return tuple(c * s for c in v)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def unit(v):
    length = dot(v, v) ** 0.5
    return mul(v, 1.0 / length)


X, Y, Z = (1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)


class Geo:
    """Faces collected for one asset.mesh() call; every face is turned to face `want`."""

    def __init__(self):
        self.verts = []
        self.faces = []

    def poly(self, points, want):
        points = list(points)
        normal = (0.0, 0.0, 0.0)
        for i, a in enumerate(points):  # Newell's normal: right for any flat polygon
            b = points[(i + 1) % len(points)]
            normal = add(normal, ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]),
                                  (a[0] - b[0]) * (a[1] + b[1])))
        if dot(normal, want) < 0:
            points.reverse()
        start = len(self.verts)
        self.verts.extend(points)
        self.faces.append(tuple(range(start, start + len(points))))

    def slab(self, centre, u, v, n, a, b, t, skip=()):
        """Box centred on `centre`, a long along u, b along v, t along n (unit vectors).
        skip: faces to leave out, by name: "+u", "-u", "+v", "-v", "+n", "-n"."""
        def p(su, sv, sn):
            return add(centre, mul(u, su * a / 2), mul(v, sv * b / 2), mul(n, sn * t / 2))
        sides = {
            "+n": ([p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], n),
            "-n": ([p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1)], mul(n, -1)),
            "+u": ([p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)], u),
            "-u": ([p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1)], mul(u, -1)),
            "+v": ([p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)], v),
            "-v": ([p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], mul(v, -1)),
        }
        for key, (points, want) in sides.items():
            if key not in skip:
                self.poly(points, want)

    def block(self, lo, hi, skip=()):
        """Axis-aligned box from corner lo to corner hi."""
        centre = mul(add(lo, hi), 0.5)
        self.slab(centre, X, Y, Z, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], skip)

    def beam(self, p0, p1, w, h, up=Z):
        """Square bar from p0 to p1 (a tube of a bumper or a rack), w wide and h deep."""
        along = sub(p1, p0)
        length = dot(along, along) ** 0.5
        d = mul(along, 1.0 / length)
        side = cross(d, up)
        if dot(side, side) < 1e-6:
            side = cross(d, X)
        side = unit(side)
        self.slab(mul(add(p0, p1), 0.5), d, side, cross(side, d), length, w, h)

    def disc(self, centre, axis, e1, e2, radius, t0, t1, segments, caps=(True, True)):
        """Cylinder along `axis` from t0 to t1 (e1, e2 span its round face)."""
        def ring(t):
            return [add(centre, mul(axis, t), mul(e1, radius * cos(2 * pi * i / segments)),
                        mul(e2, radius * sin(2 * pi * i / segments))) for i in range(segments)]
        lo, hi = ring(t0), ring(t1)
        for i in range(segments):
            j = (i + 1) % segments
            mid = 2 * pi * (i + 0.5) / segments
            self.poly([lo[i], lo[j], hi[j], hi[i]], add(mul(e1, cos(mid)), mul(e2, sin(mid))))
        if caps[0]:
            self.poly(lo, mul(axis, -1))
        if caps[1]:
            self.poly(hi, axis)

    def rivet(self, centre, n, u, size=0.011, height=0.007):
        """Round-headed rivet as a low pyramid standing on a surface (4 triangles)."""
        v = cross(n, u)
        corners = [add(centre, mul(u, su * size), mul(v, sv * size)) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        apex = add(centre, mul(n, height))
        for i in range(4):
            self.poly([corners[i], corners[(i + 1) % 4], apex], n)

    def splat(self, rng, centre, u, v, n, radius, points=9, stretch=1.0):
        """Irregular flat blot lying just off a surface: blood, mud, rust."""
        outline = []
        for i in range(points):
            angle = 2 * pi * i / points + rng.uniform(-0.15, 0.15)
            r = radius * rng.uniform(0.55, 1.0)
            outline.append(add(centre, mul(n, 0.004), mul(u, r * cos(angle) * stretch), mul(v, r * sin(angle))))
        self.poly(outline, n)

    def emit(self, asset, name, color=None, glow=None):
        if self.faces:
            asset.mesh(name, self.verts, self.faces, color=color, glow=glow)


# ---- the parts ---------------------------------------------------------------------------------------

R = 0.44          # tyre radius (0.88 m knobbly off-road tyres)
TYRE_W = 0.32
TRACK = 0.80      # wheel centres at x = +-TRACK
AXLES = (-1.38, 1.32)
HALF = 0.90       # half width of the lower body
CAB = 0.88        # half width of the cabin (a small ledge at the waist)
FRONT, REAR = -2.17, 2.05
WAIST, ROOF = 1.30, 2.02
LAMP_Z = 1.02     # tail lamp centre height; web/js/props/Ch1Props.js puts the red light there


def tyre(rubber, rim, hub, centre, axis, e1, e2, inner_cap=True):
    """Knobbly tyre: a core with 18 staggered tread blocks, a steel rim and a hub on the outer face."""
    w = TYRE_W
    rubber.disc(centre, axis, e1, e2, R - 0.04, -w / 2, w / 2, 18, caps=(inner_cap, True))
    lugs = 18
    for k in range(lugs):
        angle = 2 * pi * k / lugs
        half = 0.30 * 2 * pi / lugs
        ta, tb = (-w / 2 - 0.012, w * 0.18) if k % 2 == 0 else (-w * 0.18, w / 2 + 0.012)

        def p(a, r, t):
            return add(centre, mul(axis, t), mul(e1, r * cos(a)), mul(e2, r * sin(a)))

        def radial(a):
            return add(mul(e1, cos(a)), mul(e2, sin(a)))

        def tangent(a):
            return add(mul(e1, -sin(a)), mul(e2, cos(a)))

        a0, a1, r0 = angle - half, angle + half, R - 0.05
        rubber.poly([p(a0, R, ta), p(a1, R, ta), p(a1, R, tb), p(a0, R, tb)], radial(angle))
        rubber.poly([p(a0, r0, ta), p(a0, R, ta), p(a0, R, tb), p(a0, r0, tb)], mul(tangent(a0), -1))
        rubber.poly([p(a1, r0, ta), p(a1, R, ta), p(a1, R, tb), p(a1, r0, tb)], tangent(a1))
        rubber.poly([p(a0, r0, ta), p(a1, r0, ta), p(a1, R, ta), p(a0, R, ta)], mul(axis, -1))
        rubber.poly([p(a0, r0, tb), p(a1, r0, tb), p(a1, R, tb), p(a0, R, tb)], axis)
    rim.disc(centre, axis, e1, e2, 0.25, w / 2, w / 2 + 0.012, 12, caps=(False, True))
    hub.disc(centre, axis, e1, e2, 0.085, w / 2 + 0.012, w / 2 + 0.05, 8, caps=(False, True))


def grille(geo, centre, u, v, n, width, height, cells_u, cells_v, standoff=0.025, bar=0.013, frame=0.03):
    """Welded steel mesh in front of a window or lamp: a frame and a grid of flat bars.
    Bars are open at the back (nobody sees behind them), so each costs 6 triangles."""
    depth = 0.012
    for i in range(1, cells_u):
        s = -width / 2 + width * i / cells_u
        geo.slab(add(centre, mul(u, s), mul(n, standoff)), u, v, n, bar, height, depth, skip=("-n", "+v", "-v"))
    for j in range(1, cells_v):
        s = -height / 2 + height * j / cells_v
        geo.slab(add(centre, mul(v, s), mul(n, standoff + 0.006)), u, v, n, width, bar, depth, skip=("-n", "+u", "-u"))
    for side in (-1, 1):  # the frame, a little proud of the mesh
        geo.slab(add(centre, mul(u, side * (width / 2)), mul(n, standoff + 0.003)), u, v, n, frame, height + frame, 0.02, skip=("-n",))
        geo.slab(add(centre, mul(v, side * (height / 2)), mul(n, standoff + 0.003)), u, v, n, width + frame, frame, 0.02, skip=("-n",))


def cage(geo, centre, u, v, n, width, height, depth):
    """Box cage over a lamp: a mesh front on four corner posts and a side bar each side."""
    grille(geo, centre, u, v, n, width, height, 3, 3, standoff=depth, bar=0.014, frame=0.022)
    for su in (-1, 1):
        for sv in (-1, 1):
            corner = add(centre, mul(u, su * width / 2), mul(v, sv * height / 2))
            geo.beam(corner, add(corner, mul(n, depth)), 0.02, 0.02)
        side = add(centre, mul(u, su * width / 2))
        geo.beam(side, add(side, mul(n, depth)), 0.016, 0.016, up=u)


def plate(geo, rivets, centre, u, v, n, width, height):
    """Riveted steel patch welded over a hole: a thin plate and rivets round its edge."""
    geo.slab(add(centre, mul(n, 0.005)), u, v, n, width, height, 0.01, skip=("-n",))
    for su, sv in ((-1, -1), (0, -1), (1, -1), (-1, 1), (0, 1), (1, 1)):
        spot = add(centre, mul(n, 0.01), mul(u, su * (width / 2 - 0.035)), mul(v, sv * (height / 2 - 0.035)))
        rivets.rivet(spot, n, u)


def build(asset):
    paint = Geo()      # grey-olive body panels
    dark = Geo()       # chassis, wheel wells, seams, housings, bumpers
    thin = Geo()       # mesh grilles, lamp cages, rack and bull bar tubes: dark steel, left out of the outline
    steel = Geo()      # bare steel: riveted patches, rims, handles
    rubber = Geo()
    glass = Geo()
    rust, mud, blood = Geo(), Geo(), Geo()
    red = Geo()        # shackles, one jerry can
    wood, fabric, olive_can = Geo(), Geo(), Geo()
    tail, head = Geo(), Geo()
    rng = Random(38)

    # ---- body: lower tub cut round the wheel arches, bonnet, cabin, roof --------------------------
    yf, yr = AXLES
    arch = 0.56
    arch_top = 2 * R + 0.10
    paint.block((-HALF, FRONT, 0.58), (HALF, yf - arch, 1.22))
    paint.block((-HALF, yf - arch, arch_top), (HALF, yf + arch, 1.22))
    paint.block((-HALF, yf + arch, 0.55), (HALF, yr - arch, WAIST))
    paint.block((-HALF, yr - arch, arch_top), (HALF, yr + arch, WAIST))
    paint.block((-HALF, yr + arch, 0.58), (HALF, REAR, WAIST))
    asset.box("bonnet", (2 * HALF - 0.02, -0.95 - FRONT, 0.12), at=(0, (FRONT - 0.95) / 2, 1.22),
              taper=0.97, color=asset.color("paint_olive"))
    asset.extrude("cabin", [(-0.95, WAIST), (REAR, WAIST), (REAR, ROOF), (-0.83, ROOF)], axis="x",
                  span=(-CAB, CAB), color=asset.color("paint_olive"))
    paint.block((-HALF, -0.87, ROOF - 0.01), (HALF, REAR + 0.02, ROOF + 0.04))
    for y in (yf, yr):  # dark wells inside the arches, so nothing shows through
        dark.block((-0.63, y - arch, 0.62), (0.63, y + arch, arch_top), skip=("-u", "+u"))
        dark.block((-0.63, y - arch - 0.01, 0.62), (0.63, y + arch + 0.01, arch_top - 0.01), skip=("+v", "-v", "+n", "-n"))
    # under the body: frame rails, axles, a fuel tank; enough to close the gap under the tub
    for x in (-0.42, 0.42):
        dark.block((x - 0.06, FRONT + 0.1, 0.36), (x + 0.06, REAR - 0.05, 0.56))
    for y in (yf, yr):
        dark.beam((-TRACK + 0.16, y, R), (TRACK - 0.16, y, R), 0.10, 0.10)
        dark.block((-0.16, y - 0.14, R - 0.13), (0.16, y + 0.14, R + 0.10))
    dark.block((-0.35, 0.2, 0.36), (0.35, 0.75, 0.55))

    # wheel arch flares: a lip over the tyre and two legs running down
    for side in (-1, 1):
        sx = side * (HALF + 0.04)
        for y in (yf, yr):
            paint.block((sx - 0.05, y - 0.44, arch_top - 0.02), (sx + 0.05, y + 0.44, arch_top + 0.05))
            for end in (-1, 1):
                top = (sx, y + end * 0.42, arch_top + 0.02)
                foot = (sx, y + end * 0.60, 0.62)
                paint.beam(foot, top, 0.10, 0.06, up=(side, 0, 0))

    # windscreen leaning back a little, split in two, with mesh over it
    lean = unit((0.0, 0.12, 0.72))
    out = unit((0.0, -0.72, 0.12))
    screen = (0.0, -0.95 + 0.12 * (0.36 / 0.72), WAIST + 0.36)
    glass.slab(add(screen, mul(out, 0.006)), X, lean, out, 1.56, 0.56, 0.012, skip=("-n",))
    for x in (-0.80, 0.0, 0.80):
        dark.slab(add(screen, (x, 0, 0), mul(out, 0.012)), X, lean, out, 0.07 if x else 0.04, 0.70, 0.02, skip=("-n",))
    dark.slab(add(screen, mul(lean, 0.31), mul(out, 0.012)), X, lean, out, 1.70, 0.05, 0.02, skip=("-n",))
    grille(thin, screen, X, lean, out, 1.58, 0.58, 14, 5, standoff=0.06)
    for x in (-0.79, 0.79):
        for z in (-0.25, 0.25):
            post = add(screen, (x, 0, 0), mul(lean, z))
            thin.beam(post, add(post, mul(out, 0.065)), 0.025, 0.025)

    # side windows, door seams, handles, hinges, mirrors
    windows = [(-0.30, 0.84), (0.64, 0.76), (1.54, 0.76)]
    for side in (-1, 1):
        n = (side, 0.0, 0.0)
        face = side * CAB
        for y, width in windows:
            centre = (face, y, 1.66)
            glass.slab(add(centre, mul(n, 0.006)), Y, Z, n, width, 0.52, 0.012, skip=("-n",))
            grille(thin, centre, Y, Z, n, width + 0.04, 0.56, int(round(width / 0.09)), 6)
        for y in (-0.82, 0.18, 1.10):  # door seams, lower body and cabin
            dark.slab((side * (HALF + 0.003), y, 0.92), Y, Z, n, 0.014, 0.74, 0.006, skip=("-n",))
            dark.slab((side * (CAB + 0.003), y, 1.66), Y, Z, n, 0.014, 0.72, 0.006, skip=("-n",))
        for y in (-0.12, 0.86):
            steel.slab((side * (HALF + 0.012), y, 1.18), Y, Z, n, 0.16, 0.035, 0.024)
        for z in (0.78, 1.18, 1.75):
            dark.slab((side * (HALF + 0.012 if z < WAIST else CAB + 0.012), -0.78, z), Y, Z, n, 0.06, 0.10, 0.024)
        arm = (side * (CAB + 0.02), -0.72, 1.40)
        thin.beam(arm, (side * 0.97, -0.78, 1.52), 0.025, 0.025)
        dark.slab((side * 0.985, -0.78, 1.60), Y, Z, n, 0.16, 0.22, 0.04)
        # rock slider on two brackets, under the doors
        dark.block((side * 0.91 - 0.06, yf + arch + 0.06, 0.38), (side * 0.91 + 0.06, yr - arch - 0.06, 0.47))
        for y in (-0.45, 0.40):
            dark.block((min(side * 0.62, side * 0.87), y - 0.04, 0.42), (max(side * 0.62, side * 0.87), y + 0.04, 0.56))

    # ---- rear: door, window, spare wheel, caged tail lamps, bumper with shackles ---------------------
    back = (0.0, 1.0, 0.0)
    for x in (-0.62, 0.62):
        dark.slab((x, REAR + 0.003, 1.28), X, Z, back, 0.014, 1.36, 0.006, skip=("-n",))
    dark.slab((0, REAR + 0.003, 1.97), X, Z, back, 1.24, 0.014, 0.006, skip=("-n",))
    glass.slab((0, REAR + 0.006, 1.70), X, Z, back, 1.04, 0.46, 0.012, skip=("-n",))
    grille(thin, (0, REAR, 1.70), X, Z, back, 1.10, 0.50, 12, 5)
    steel.slab((0.50, REAR + 0.02, 1.62), X, Z, back, 0.14, 0.035, 0.03)  # door handle
    # spare wheel on a bracket in the middle of the door
    spare = (0.0, REAR + 0.04 + TYRE_W / 2, 1.10)
    dark.block((-0.18, REAR, 0.98), (0.18, REAR + 0.06, 1.22))
    tyre(rubber, steel, dark, spare, Y, X, Z, inner_cap=False)
    for side in (-1, 1):
        lamp = (side * 0.73, REAR, LAMP_Z)
        dark.slab(add(lamp, (0, 0.02, 0)), X, Z, back, 0.28, 0.38, 0.04, skip=("-n",))
        tail.slab(add(lamp, (0, 0.06, 0)), X, Z, back, 0.20, 0.30, 0.08, skip=("-n",))
        cage(thin, lamp, X, Z, back, 0.31, 0.42, 0.14)
    # tube bumper wrapping round the corners, a hitch and two red shackles
    dark.beam((-0.97, REAR + 0.12, 0.50), (0.97, REAR + 0.12, 0.50), 0.14, 0.14)
    for side in (-1, 1):
        dark.beam((side * 0.97, REAR + 0.12, 0.50), (side * 0.97, REAR - 0.25, 0.50), 0.13, 0.13)
        for dx in (-0.03, 0.03):
            red.block((side * 0.45 + dx - 0.012, REAR + 0.19, 0.40), (side * 0.45 + dx + 0.012, REAR + 0.26, 0.56))
        red.beam((side * 0.45 - 0.045, REAR + 0.25, 0.39), (side * 0.45 + 0.045, REAR + 0.25, 0.39), 0.03, 0.03)
    dark.block((-0.06, REAR + 0.19, 0.36), (0.06, REAR + 0.34, 0.46))

    # ---- front: grille, round lamps behind guards, heavy bumper, winch, bull bar ----------------------
    ahead = (0.0, -1.0, 0.0)
    dark.slab((0, FRONT - 0.003, 0.94), X, Z, ahead, 0.86, 0.46, 0.006, skip=("-n",))
    for i in range(7):
        paint.slab((-0.36 + i * 0.12, FRONT - 0.01, 0.94), X, Z, ahead, 0.035, 0.44, 0.02, skip=("-n",))
    for side in (-1, 1):
        lamp = (side * 0.64, FRONT, 0.98)
        dark.disc(lamp, ahead, X, Z, 0.12, 0.0, 0.03, 12, caps=(False, True))
        head.disc(lamp, ahead, X, Z, 0.095, 0.03, 0.045, 12, caps=(False, True))
        cage(thin, lamp, X, Z, ahead, 0.27, 0.27, 0.08)
    dark.block((-0.99, FRONT - 0.20, 0.40), (0.99, FRONT, 0.64))
    dark.block((-0.28, FRONT - 0.17, 0.64), (0.28, FRONT - 0.01, 0.80))
    dark.disc((0, FRONT - 0.09, 0.72), X, Y, Z, 0.07, -0.24, 0.24, 8)
    for side in (-1, 1):
        for dx in (-0.03, 0.03):
            red.block((side * 0.68 + dx - 0.012, FRONT - 0.27, 0.44), (side * 0.68 + dx + 0.012, FRONT - 0.19, 0.60))
        red.beam((side * 0.68 - 0.045, FRONT - 0.26, 0.43), (side * 0.68 + 0.045, FRONT - 0.26, 0.43), 0.03, 0.03)
        # bull bar uprights and the corner guards that wrap back over the wings
        thin.beam((side * 0.40, FRONT - 0.13, 0.64), (side * 0.40, FRONT - 0.13, 1.30), 0.055, 0.055)
        thin.beam((side * 0.95, FRONT - 0.12, 0.64), (side * 0.95, FRONT - 0.12, 1.16), 0.05, 0.05)
        thin.beam((side * 0.95, FRONT - 0.12, 1.16), (side * 0.95, FRONT + 0.36, 1.16), 0.045, 0.045)
        thin.beam((side * 0.40, FRONT - 0.13, 1.10), (side * 0.95, FRONT - 0.12, 1.10), 0.04, 0.04)
    thin.beam((-0.43, FRONT - 0.13, 1.30), (0.43, FRONT - 0.13, 1.30), 0.055, 0.055)
    thin.beam((-0.40, FRONT - 0.13, 0.98), (0.40, FRONT - 0.13, 0.98), 0.045, 0.045)

    # ---- wheels ------------------------------------------------------------------------------------
    for side in (-1, 1):
        for y in AXLES:
            tyre(rubber, steel, dark, (side * TRACK, y, R), (side, 0.0, 0.0), Y, Z)

    # ---- roof rack and load --------------------------------------------------------------------------
    r0, r1, rx = -0.70, 1.95, 0.84
    low, high = 2.13, 2.31
    for z in (low, high):
        for x in (-rx, rx):
            thin.beam((x, r0, z), (x, r1, z), 0.035, 0.035)
        for y in (r0, r1):
            thin.beam((-rx, y, z), (rx, y, z), 0.035, 0.035)
    for y in (-0.05, 0.62, 1.28):
        thin.beam((-rx, y, low - 0.01), (rx, y, low - 0.01), 0.04, 0.025)
    for x in (-rx, rx):
        for y in (r0, 0.62, r1):
            thin.beam((x, y, ROOF + 0.04), (x, y, high), 0.035, 0.035)
        for y in (-0.05, 1.28):
            thin.beam((x, y, low), (x, y, high), 0.025, 0.025)
    base = low + 0.02
    asset.box("crate", (0.78, 0.56, 0.28), at=(-0.30, 0.30, base), rot=(0, 0, 3), color=asset.color("wood"))
    for dy in (-0.2, 0.2):
        wood.slab((-0.30, 0.30 + dy, base + 0.285), X, Y, Z, 0.80, 0.06, 0.01, skip=("-n",))
    asset.box("ammo_box", (0.46, 0.30, 0.24), at=(0.42, 0.42, base), rot=(0, 0, -4), color=asset.color("metal_dark"))
    steel.slab((0.42, 0.42, base + 0.25), X, Y, Z, 0.20, 0.03, 0.02)
    for i, x in enumerate((-0.40, -0.02, 0.36)):  # three jerry cans lying flat, one red
        can = red if i == 1 else olive_can
        can.block((x - 0.17, 1.20, base), (x + 0.17, 1.66, base + 0.16))
        can.block((x - 0.05, 1.63, base + 0.16), (x + 0.05, 1.70, base + 0.19))
        dark.slab((x, 1.43, base + 0.162), X, Y, Z, 0.30, 0.012, 0.004, skip=("-n",))
    fabric.disc((0.0, -0.42, base + 0.12), X, Y, Z, 0.12, -0.56, 0.56, 10)
    for x in (-0.38, 0.38):  # straps over the tarp roll
        dark.disc((x, -0.42, base + 0.12), X, Y, Z, 0.126, -0.025, 0.025, 10, caps=(False, False))
    for y in (0.12, 0.48):  # straps over the crate and ammo box, down to the rack rails
        dark.slab((-0.30, y, base + 0.29), X, Y, Z, 0.80, 0.045, 0.008, skip=("-n",))
        for x in (-0.70, 0.66):
            dark.slab((x, y, base + 0.14), Z, Y, (1 if x > 0 else -1, 0, 0), 0.30, 0.045, 0.008)
    dark.slab((0.0, 1.43, base + 0.17), X, Y, Z, 1.66, 0.045, 0.008, skip=("-n",))

    # ---- riveted patches, rust, mud and blood --------------------------------------------------------
    patches = [
        ((HALF, -0.32, 0.92), Y, Z, X, 0.52, 0.32),
        ((-HALF, 0.66, 0.90), Y, Z, mul(X, -1), 0.42, 0.36),
        ((HALF, 1.36, 1.14), Y, Z, X, 0.50, 0.24),
        ((-0.70, REAR, 0.70), X, Z, back, 0.28, 0.16),
        ((-0.46, -1.55, 1.34), X, Y, Z, 0.44, 0.40),
        ((-CAB, 1.54, 1.35), Y, Z, mul(X, -1), 0.60, 0.09),
    ]
    for centre, u, v, n, w, h in patches:
        plate(steel, steel, centre, u, v, n, w, h)
    for side in (-1, 1):
        n = (side, 0.0, 0.0)
        sx = side * (HALF + 0.002)
        for y in AXLES:  # rust eating the arch edges, mud thrown up behind the wheels
            rust.splat(rng, (sx, y + 0.62, arch_top + 0.05), Y, Z, n, 0.06, stretch=1.5)
            mud.splat(rng, (sx, y + 0.68, 0.66), Y, Z, n, 0.10, points=10, stretch=1.6)
            mud.splat(rng, (sx, y - 0.68, 0.64), Y, Z, n, 0.07, points=8, stretch=1.3)
        mud.splat(rng, (sx, -0.05, 0.62), Y, Z, n, 0.06, points=10, stretch=5.0)
        rust.splat(rng, (sx, 1.95, 1.22), Y, Z, n, 0.05)
    mud.splat(rng, (0.0, REAR + 0.002, 0.66), X, Z, back, 0.07, points=11, stretch=10.0)
    rust.splat(rng, (0.62, REAR + 0.002, 0.75), X, Z, back, 0.07)
    # blood: sprayed on the rear door and the right flank, a hand smear, drips, some on the bonnet
    blood.splat(rng, (-0.38, REAR + 0.002, 1.32), X, Z, back, 0.10, points=11)
    blood.splat(rng, (0.56, REAR + 0.002, 0.80), X, Z, back, 0.07)
    blood.splat(rng, (HALF + 0.002, 0.55, 1.08), Y, Z, X, 0.13, points=11, stretch=1.3)
    blood.splat(rng, (HALF + 0.002, 0.30, 0.92), Y, Z, X, 0.06)
    blood.splat(rng, (-HALF - 0.002, -0.55, 1.02), Y, Z, mul(X, -1), 0.11, points=10)
    blood.splat(rng, (0.30, -1.30, 1.345), X, Y, Z, 0.12, points=10, stretch=1.4)
    blood.splat(rng, (HALF + 0.04, AXLES[0] + 0.1, arch_top + 0.052), Y, X, Z, 0.05)
    for y, length in ((0.48, 0.20), (0.60, 0.14), (0.66, 0.24)):
        blood.slab((HALF + 0.003, y, 1.04 - length / 2), Y, Z, X, 0.014, length, 0.004, skip=("-n",))
    for z, length in ((1.30, 0.22), (1.28, 0.16)):
        blood.slab((-0.40 + (z - 1.29) * 3, REAR + 0.003, z - length / 2), X, Z, back, 0.014, length, 0.004, skip=("-n",))

    # ---- one mesh per colour ----------------------------------------------------------------------------
    paint.emit(asset, "body", color=asset.color("paint_olive"))
    dark.emit(asset, "dark", color=asset.color("metal_dark"))
    with asset.part("thin_steel", outline=False):
        thin.emit(asset, "thin_steel", color=asset.color("metal_dark"))
    steel.emit(asset, "steel", color=asset.color("steel_worn"))
    rubber.emit(asset, "tyres", color=asset.color("rubber"))
    glass.emit(asset, "glass", color=asset.color("glass"))
    rust.emit(asset, "rust", color=asset.color("rust"))
    mud.emit(asset, "mud", color=asset.color("mud"))
    blood.emit(asset, "blood", color=asset.color("blood"))
    red.emit(asset, "red", color=asset.color("paint_red"))
    wood.emit(asset, "crate_bands", color=asset.color("wood_dark"))
    fabric.emit(asset, "tarp", color=asset.color("fabric"))
    olive_can.emit(asset, "jerry_cans", color=asset.color("paint_olive"))
    tail.emit(asset, "tail_lamps", glow="accent")
    head.emit(asset, "head_lamps", glow="screen")
    asset.align_bottom_center()
