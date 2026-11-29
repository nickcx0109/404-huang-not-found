"""Steel posts and a folded W section shared by both guardrails."""


from math import radians, sin


def post(asset, y, tilt=0):
    lift = 0.0475 * sin(radians(tilt))
    asset.box("post", (0.095, 0.095, 0.75), at=(-0.065, y, lift),
              rot=(tilt, 0, 0), color=asset.color("metal_dark"))
    if not tilt:
        asset.box("fastener", (0.035, 0.035, 0.035), at=(0.046, y, 0.553),
                  color=asset.color("metal_dark"))


def beam(asset, stations, colour):
    profile = [(0, -0.145), (0.045, -0.112), (0.055, -0.058), (0, 0),
               (0.055, 0.058), (0.045, 0.112), (0, 0.145)]
    profile += [(x - 0.012, z) for x, z in reversed(profile)]
    count = len(profile)
    vertices = [(x + dx, y, z + dz) for x, y, z in stations for dx, dz in profile]
    faces = [tuple(range(count - 1, -1, -1))]
    for k in range(0, len(vertices) - count, count):
        for i in range(count):
            j = (i + 1) % count
            faces.append((k + i, k + j, k + count + j, k + count + i))
    faces.append(tuple(range(len(vertices) - count, len(vertices))))
    asset.mesh("folded_rail", vertices, [face[::-1] for face in faces], color=asset.color(colour))
