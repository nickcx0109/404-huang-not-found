"""Asset: the object an asset script draws with.

Everything here works in Blender's axes (metres, Z up, front toward -Y, origin at the bottom
centre). Shapes are placed by their bottom centre, coloured per vertex from the shared
palette, and finish() gives them the common grime treatment, so that scripts stay short and
every asset looks like part of the same set.
"""

import math
import os
import zlib

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise

from .palette import REPO_ROOT, AssetPalette
from .texture import repaint

COLOR_LAYER = "Col"
BASE_MATERIAL = "vertex_color"
# Parts whose material is called glow_<name> are replaced in the game by the palette's
# glowing material of that name (accent, accent_faulty, alarm, screen).
GLOW_PREFIX = "glow_"
PIPELINE_NAME = "404-build_assets"
PIPELINE_VERSION = 1


def asset_drop_dir():
    """Where downloaded asset packs live: $ASSET_DROP, or <repo>/../asset_drop."""
    return os.environ.get("ASSET_DROP") or os.path.normpath(os.path.join(REPO_ROOT, "..", "asset_drop"))


class AssetError(Exception):
    """A mistake in an asset script, reported with the asset's id."""


class Asset:
    def __init__(self, asset_id, chapter=None):
        self.id = asset_id
        self.chapter = chapter
        self.palette = AssetPalette(chapter)
        self._parts = []
        self._finished = False
        # Named moving parts (see part()): shape -> part name, and each part's pivot.
        self._part_of = {}
        self._pivots = {}
        self._current_part = None
        self._no_outline = set()
        self._markers = {}

    # ---- moving parts ----------------------------------------------------------------

    def part(self, name, pivot=(0, 0, 0), outline=True):
        """Shapes made inside `with asset.part("slide", pivot=(x, y, z)):` stay a separate
        piece of the model, so that the game can move it (a pistol's slide, its magazine).

        pivot: the point the game turns or slides the piece about, in the script's own axes.
        outline: False leaves the piece out of the game's highlight outline (a slightly bigger
            copy of the model drawn behind it), for thin parts such as mesh grilles and tube
            racks, whose copy would float beside them as a second, glowing grid.
        Everything outside a part() block is joined into the fixed body, as before.
        """
        if not isinstance(name, str) or not name.replace("_", "").isalnum() or name != name.lower():
            raise AssetError("%s: part name %r must be lower case letters, digits and _" % (self.id, name))
        if name in self._pivots:
            raise AssetError("%s: part %r is defined twice" % (self.id, name))
        self._pivots[name] = Vector(pivot)
        if not outline:
            self._no_outline.add(name)
        return _PartScope(self, name)

    def marker(self, name, at):
        """A named point with no shape, e.g. asset.marker("muzzle", at=(0, -0.1, 0.12)): the
        game reads where it is (a muzzle flash, where a light belongs)."""
        if not isinstance(name, str) or not name.replace("_", "").isalnum() or name != name.lower():
            raise AssetError("%s: marker name %r must be lower case letters, digits and _" % (self.id, name))
        if name in self._markers:
            raise AssetError("%s: marker %r is defined twice" % (self.id, name))
        self._markers[name] = Vector(at)

    # ---- colours ---------------------------------------------------------------------

    def color(self, name):
        """A named surface colour from the palette, e.g. asset.color("rust")."""
        return self.palette.color(name)

    # ---- shapes ------------------------------------------------------------------------

    def box(self, name, size, at=(0, 0, 0), color=None, glow=None, rot=(0, 0, 0), taper=1.0,
            surface=None, metres=2.0):
        """Box of size (x, y, z) standing on the point `at` (its bottom centre).

        rot: degrees around X, Y, Z, turning about `at`.
        taper: the top face is this fraction of the bottom face (1 = straight sides).
        """
        sx, sy, sz = size
        hx, hy = sx / 2.0, sy / 2.0
        tx, ty = hx * taper, hy * taper
        verts = [
            (-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0),
            (-tx, -ty, sz), (tx, -ty, sz), (tx, ty, sz), (-tx, ty, sz),
        ]
        faces = [
            (0, 3, 2, 1), (4, 5, 6, 7),
            (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        ]
        return self.mesh(name, verts, faces, at=at, color=color, glow=glow, rot=rot,
                         surface=surface, metres=metres)

    def cylinder(self, name, radius, height, at=(0, 0, 0), color=None, glow=None,
                 segments=12, radius_top=None, rot=(0, 0, 0), surface=None, metres=2.0):
        """Upright cylinder (or cone, with radius_top) standing on the point `at`."""
        top = radius if radius_top is None else radius_top
        ring = [2.0 * math.pi * i / segments for i in range(segments)]
        verts = [(radius * math.cos(a), radius * math.sin(a), 0) for a in ring]
        verts += [(top * math.cos(a), top * math.sin(a), height) for a in ring]
        faces = [tuple(reversed(range(segments))), tuple(range(segments, segments * 2))]
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((i, j, segments + j, segments + i))
        return self.mesh(name, verts, faces, at=at, color=color, glow=glow, rot=rot,
                         surface=surface, metres=metres)

    def extrude(self, name, profile, axis="x", span=(-0.5, 0.5), at=(0, 0, 0), color=None,
                glow=None, rot=(0, 0, 0), surface=None, metres=2.0):
        """A flat outline pushed through a thickness: a side silhouette (a pistol frame, a
        guardrail section) with straight sides.

        profile: the outline as 2D points, in order around it (either direction). For
            axis="x" they are (y, z) and the shape runs along X; for axis="y" they are
            (x, z); for axis="z" they are (x, y).
        span: where the shape starts and ends along the axis.
        Keep outlines convex, or nearly so; build an L or a U from several pieces.
        """
        if axis not in ("x", "y", "z"):
            raise AssetError('%s: part %r: axis must be "x", "y" or "z"' % (self.id, name))
        if len(profile) < 3:
            raise AssetError("%s: part %r: an outline needs at least 3 points" % (self.id, name))
        points = [tuple(p) for p in profile]
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1]))
        # Outlines are stored so that they run counter-clockwise seen from the far end of
        # the axis. For "y" the two given coordinates (x, z) are a left-handed pair, so the
        # test is the other way round.
        if (area < 0) != (axis == "y"):
            points.reverse()
        lo, hi = min(span), max(span)
        place = {
            "x": lambda a, b, t: (t, a, b),
            "y": lambda a, b, t: (a, t, b),
            "z": lambda a, b, t: (a, b, t),
        }[axis]
        n = len(points)
        verts = [place(a, b, lo) for a, b in points] + [place(a, b, hi) for a, b in points]
        faces = [tuple(reversed(range(n))), tuple(range(n, n * 2))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
        return self.mesh(name, verts, faces, at=at, color=color, glow=glow, rot=rot,
                         surface=surface, metres=metres)

    def mesh(self, name, verts, faces, at=(0, 0, 0), color=None, glow=None, rot=(0, 0, 0),
             surface=None, metres=2.0):
        """Any shape: vertices around the origin, faces counter-clockwise seen from outside.

        Give exactly one of: color= (vertex colour, gets the grime), glow= (glowing part), or
        surface= (one of the tiling textures in web/assets/textures/, e.g. "concrete", laid on
        every face at real size, one tile per `metres` metres; build them first with
        node tools/art/assets.mjs textures).
        """
        if self._finished:
            raise AssetError("%s: shapes cannot be added after finish()" % self.id)
        if sum(x is not None for x in (color, glow, surface)) != 1:
            raise AssetError(
                "%s: part %r needs one of color=asset.color(...), glow=\"accent\" or surface=\"concrete\""
                % (self.id, name)
            )
        turn = Euler([math.radians(a) for a in rot], "XYZ").to_matrix().to_4x4()
        matrix = Matrix.Translation(Vector(at)) @ turn

        data = bpy.data.meshes.new("%s.%s" % (self.id, name))
        data.from_pydata([tuple(matrix @ Vector(v)) for v in verts], [], [tuple(f) for f in faces])
        data.update()
        if surface is not None:
            self._box_uvs(data, metres)
            data.materials.append(self._surface_material(surface))
        elif glow is None:
            layer = data.color_attributes.new(COLOR_LAYER, "FLOAT_COLOR", "CORNER")
            rgba = (color[0], color[1], color[2], 1.0)
            for corner in layer.data:
                corner.color = rgba
            data.materials.append(self._base_material())
        else:
            data.materials.append(self._glow_material(glow))

        part = bpy.data.objects.new(data.name, data)
        bpy.context.scene.collection.objects.link(part)
        self._parts.append(part)
        if self._current_part is not None:
            self._part_of[part] = self._current_part
        return part

    def import_model(self, path, at=(0, 0, 0), rot=(0, 0, 0), length=None, scale=1.0, wear=1.0,
                     exposure=1.0):
        """Brings in a model from a downloaded asset pack (.glb, .gltf, .obj, .fbx or .blend).

        path: relative to the asset drop folder, which lives OUTSIDE the repo (packs are big
            and only the built GLB is committed). Default <repo>/../asset_drop; set the
            ASSET_DROP environment variable to use another folder.
        rot: degrees around X, Y, Z (Blender axes), to turn the model's front toward -Y.
        length: if given, scales the model evenly so that its longest side on the ground
            (X or Y) is this many metres. Otherwise `scale` is used as is.
        at: where the model's bottom centre goes.
        wear: how much dirt is painted on (1 = normal, 2 = abandoned for months).
        exposure: extra darkening of its textures (1 = as the palette style says).

        The model keeps its own textures (made greyer and darker by the palette's style, so it
        sits with the rest of the set); it does not get the vertex-colour grime.
        """
        if self._finished:
            raise AssetError("%s: models cannot be imported after finish()" % self.id)
        full = os.path.join(asset_drop_dir(), path)
        if not os.path.isfile(full):
            raise AssetError("%s: no file %s (download the pack into %s)" % (self.id, full, asset_drop_dir()))

        before = set(bpy.data.objects)
        ext = os.path.splitext(full)[1].lower()
        if ext in (".glb", ".gltf"):
            bpy.ops.import_scene.gltf(filepath=full)
        elif ext == ".obj":
            bpy.ops.wm.obj_import(filepath=full)
        elif ext == ".fbx":
            bpy.ops.import_scene.fbx(filepath=full)
        elif ext == ".blend":
            # every mesh object of the file, as placed there (e.g. a car body with its wheels)
            with bpy.data.libraries.load(full, link=False) as (source, target):
                target.objects = list(source.objects)
            for obj in target.objects:
                if obj is not None and obj.type == "MESH":
                    bpy.context.scene.collection.objects.link(obj)
        else:
            raise AssetError("%s: cannot import %s files" % (self.id, ext))
        new = [o for o in bpy.data.objects if o not in before]
        bpy.context.view_layer.update()  # so matrix_world includes parents

        others = [o for o in new if o.type != "MESH"]
        parts = []
        for obj in new:
            if obj.type != "MESH":
                continue
            world = obj.matrix_world.copy()
            obj.parent = None
            obj.data = obj.data.copy()
            obj.data.transform(world)
            obj.matrix_world = Matrix.Identity(4)
            parts.extend(self._split_by_material(obj))
        for obj in others:
            bpy.data.objects.remove(obj)
        if not parts:
            raise AssetError("%s: %s has no meshes" % (self.id, path))

        low, high = self._bounds(parts)
        if length:
            scale = length / max(high.x - low.x, high.y - low.y)
        centre = Matrix.Translation(Vector((-(low.x + high.x) / 2.0, -(low.y + high.y) / 2.0, -low.z)))
        turn = Euler([math.radians(a) for a in rot], "XYZ").to_matrix().to_4x4()
        matrix = Matrix.Translation(Vector(at)) @ turn @ Matrix.Scale(scale, 4) @ centre
        for part in parts:
            part.data.transform(matrix)
            part.data.update()
        for material in {p.data.materials[0] for p in parts if p.data.materials}:
            self._weather_textures(material, wear, exposure)
        self._parts.extend(parts)
        return parts

    def align_bottom_center(self):
        """Moves everything so that the asset stands on z = 0, centred on x = y = 0."""
        low, high = self._bounds(self._parts)
        shift = Matrix.Translation(Vector((-(low.x + high.x) / 2.0, -(low.y + high.y) / 2.0, -low.z)))
        for part in self._parts:
            part.data.transform(shift)
        for points in (self._pivots, self._markers):
            for name in points:
                points[name] = shift @ points[name]

    # ---- used by the build tool ------------------------------------------------------------

    def finish(self):
        """Joins the parts, applies the grime treatment and turns the asset to game axes.

        Returns the numbers the tools report: triangles and the size in game axes
        (w along X, h up, d along Z).
        """
        if not self._parts:
            raise AssetError("%s: build() created no shapes" % self.id)
        self._finished = True

        # One mesh per material for the fixed body, and one per material for each moving part.
        groups = {}
        for part in self._parts:
            key = (self._part_of.get(part, ""), part.data.materials[0].name)
            groups.setdefault(key, []).append(part)

        joined = []
        for (part_name, material_name), parts in sorted(groups.items()):
            suffix = "" if material_name == BASE_MATERIAL else "__" + material_name
            prefix = self.id + ("." + part_name if part_name else "")
            obj = self._join(prefix + suffix, parts)
            if part_name:
                # Read by the game from the node's extras; the pivot is in game axes
                # (+Y up, front toward -Z). The vertices stay where they are, so the model
                # still measures and previews as one piece.
                obj["part"] = part_name
                obj["pivot"] = self._game_point(self._pivots[part_name])
                if part_name in self._no_outline:
                    obj["outline"] = False  # read by web/js/views/outline/OutlineShell.js
            joined.append(obj)
        self._parts = joined
        self._part_of = {}
        # Markers travel as empty nodes that carry only their name and position.
        for name, point in sorted(self._markers.items()):
            empty = bpy.data.objects.new("%s.%s" % (self.id, name), None)
            empty["marker"] = name
            empty["pivot"] = self._game_point(point)
            bpy.context.scene.collection.objects.link(empty)

        for obj in joined:
            if obj.data.materials[0].name == BASE_MATERIAL:
                self._apply_grime(obj.data)
            # Blender's front is -Y; glTF export maps Blender +Y to the game's -Z (the front).
            obj.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
            obj.data.update()

        low, high = self._bounds(joined)
        triangles = sum(len(p.vertices) - 2 for obj in joined for p in obj.data.polygons)
        stats = {
            "id": self.id,
            "triangles": triangles,
            "size": [round(high.x - low.x, 4), round(high.z - low.z, 4), round(high.y - low.y, 4)],
            "bottom": round(low.z, 4),
            "glow": sorted({m[len(GLOW_PREFIX):] for _, m in groups if m.startswith(GLOW_PREFIX)}),
            "parts": sorted({p for p, _ in groups if p}),
            "markers": sorted(self._markers),
        }

        # Written into the GLB (scene extras), so check_assets can tell the file came through
        # this pipeline and therefore has the right axes and units.
        scene = bpy.context.scene
        scene["pipeline"] = PIPELINE_NAME
        scene["pipeline_version"] = PIPELINE_VERSION
        scene["asset_id"] = self.id
        scene["unit"] = "m"
        scene["up"] = "+Y"
        scene["front"] = "-Z"
        return stats

    def export_glb(self, path):
        """Writes the finished asset as a binary glTF: +Y up, vertex colours, no textures."""
        if not self._finished:
            raise AssetError("%s: call finish() before export_glb()" % self.id)
        bpy.ops.object.select_all(action="DESELECT")
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=False,
            export_apply=True,
            export_yup=True,
            export_normals=True,
            export_tangents=False,
            export_texcoords=True,  # imported pack models keep their textures
            export_materials="EXPORT",
            export_vertex_color="MATERIAL",
            export_cameras=False,
            export_lights=False,
            export_animations=False,
            export_extras=True,
        )

    # ---- internals --------------------------------------------------------------------------

    def _base_material(self):
        material = bpy.data.materials.get(BASE_MATERIAL)
        if material is None:
            material = bpy.data.materials.new(BASE_MATERIAL)
            material.use_backface_culling = True  # exported single-sided: cheaper to draw
            material.use_nodes = True
            nodes = material.node_tree.nodes
            shader = nodes["Principled BSDF"]
            colors = nodes.new("ShaderNodeVertexColor")
            colors.layer_name = COLOR_LAYER
            material.node_tree.links.new(colors.outputs["Color"], shader.inputs["Base Color"])
            shader.inputs["Roughness"].default_value = self.palette.style.get("roughness", 0.9)
            shader.inputs["Metallic"].default_value = 0.0
        return material

    def _glow_material(self, glow):
        name = GLOW_PREFIX + glow
        material = bpy.data.materials.get(name)
        if material is None:
            rgb = self.palette.glow_color(glow)
            material = bpy.data.materials.new(name)
            material.use_backface_culling = True
            material.use_nodes = True
            shader = material.node_tree.nodes["Principled BSDF"]
            shader.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
            shader.inputs["Emission Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
            shader.inputs["Emission Strength"].default_value = 1.0
        return material

    @staticmethod
    def _box_uvs(data, metres):
        """Box-projected UVs at real size: each face uses the two axes it lies along."""
        layer = data.uv_layers.new(name="UVMap")
        for polygon in data.polygons:
            n = polygon.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            u_axis, v_axis = {0: (1, 2), 1: (0, 2), 2: (0, 1)}[ax]
            for index in polygon.loop_indices:
                co = data.vertices[data.loops[index].vertex_index].co
                layer.data[index].uv = (co[u_axis] / metres, co[v_axis] / metres)

    def _surface_material(self, surface):
        """Material showing web/assets/textures/<surface>.jpg, darkened for the night palette."""
        name = "surface_" + surface
        material = bpy.data.materials.get(name)
        if material is not None:
            return material
        path = os.path.join(REPO_ROOT, "web", "assets", "textures", surface + ".jpg")
        if not os.path.isfile(path):
            raise AssetError("%s: no texture %s; run: node tools/art/assets.mjs textures" % (self.id, path))
        source = bpy.data.images.load(path)
        w, h = source.size
        pixels = np.empty(w * h * 4, dtype=np.float32)
        source.pixels.foreach_get(pixels)
        pixels = pixels.reshape(h, w, 4)
        pixels[..., :3] *= self.palette.style.get("importExposure", 0.55)
        image = bpy.data.images.new("%s_%s" % (self.id, surface), w, h)
        image.pixels.foreach_set(pixels.ravel())
        image.filepath_raw = os.path.join(bpy.app.tempdir, "%s_%s.jpg" % (self.id, surface))
        image.file_format = "JPEG"
        image.save()

        material = bpy.data.materials.new(name)
        material.use_backface_culling = True
        material.use_nodes = True
        nodes = material.node_tree.nodes
        shader = nodes["Principled BSDF"]
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        node.interpolation = "Linear"
        material.node_tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = self.palette.style.get("roughness", 0.9)
        shader.inputs["Metallic"].default_value = 0.0
        material["_weathered"] = True  # already weathered by build_textures
        return material

    def _split_by_material(self, obj):
        """One object per material, so that finish() can group parts by material."""
        data = obj.data
        if len(data.materials) == 0:
            data.materials.append(self._base_material())
            layer = data.color_attributes.new(COLOR_LAYER, "FLOAT_COLOR", "CORNER")
            grey = (0.35, 0.35, 0.35)
            for corner in layer.data:
                corner.color = (grey[0], grey[1], grey[2], 1.0)
        if len(data.materials) == 1:
            return [obj]
        pieces = []
        for index, material in enumerate(data.materials):
            mesh = bmesh.new()
            mesh.from_mesh(data)
            drop = [f for f in mesh.faces if f.material_index != index]
            bmesh.ops.delete(mesh, geom=drop, context="FACES")
            if not mesh.faces:
                mesh.free()
                continue
            for face in mesh.faces:
                face.material_index = 0
            piece_data = bpy.data.meshes.new("%s.%d" % (data.name, index))
            mesh.to_mesh(piece_data)
            mesh.free()
            piece_data.materials.append(material)
            piece = bpy.data.objects.new(piece_data.name, piece_data)
            bpy.context.scene.collection.objects.link(piece)
            pieces.append(piece)
        bpy.data.objects.remove(obj)
        return pieces

    def _weather_textures(self, material, wear=1.0, exposure=1.0):
        """Greys and darkens a pack's textures with the palette style (desaturate, grime)."""
        if not material.use_nodes or material.get("_weathered"):
            return
        material["_weathered"] = True
        style = self.palette.style
        desaturate = style.get("desaturate", 0.0)
        # pack textures are painted for daylight; bring them down to the night palette
        darken = (1.0 - 0.5 * style.get("grime", 0.0)) * style.get("importExposure", 0.55)
        for node in material.node_tree.nodes:
            image = getattr(node, "image", None)
            if node.type != "TEX_IMAGE" or image is None:
                continue
            # Packs often ask for nearest-pixel sampling (the retro "PS1" look); smooth it.
            node.interpolation = "Linear"
            if image.get("_weathered"):
                continue
            image["_weathered"] = True
            node.image = self._repaint(image, desaturate, darken * exposure, node.outputs["Alpha"].is_linked, wear)

    def _repaint(self, image, desaturate, darken, uses_alpha, wear=1.0):
        """A sharper, larger copy of a pack texture with painted-in wear.

        Low-resolution pack textures (often 128 px) look blocky or blurry up close. This
        scales them up (TEXTURE_UPSCALE times, at most TEXTURE_MAX px), sharpens the edges
        back, and paints fine detail that the small original could not hold: film-like grain,
        blotchy stains at several sizes and faint vertical rain streaks. Then the palette
        style greys and darkens it. Shapes and UVs stay as the pack made them.
        """
        w, h = image.size
        src = np.empty(w * h * 4, dtype=np.float32)
        image.pixels.foreach_get(src)
        seed = zlib.crc32(("%s|%s" % (self.id, image.name)).encode("utf-8"))  # same every build
        img = repaint(src.reshape(h, w, 4), seed, desaturate, darken, wear=wear)
        H, W = img.shape[:2]

        name = "%s_%s" % (self.id, bpy.path.clean_name(image.name))
        out = bpy.data.images.new(name, W, H, alpha=True)
        out.colorspace_settings.name = image.colorspace_settings.name
        out.pixels.foreach_set(img.ravel())
        # Saved beside Blender's temp files (never into the pack); JPEG keeps the GLB small.
        opaque = not uses_alpha or bool(np.all(img[..., 3] > 0.99))
        out.filepath_raw = os.path.join(bpy.app.tempdir, name + (".jpg" if opaque else ".png"))
        out.file_format = "JPEG" if opaque else "PNG"
        out.save()
        return out

    @staticmethod
    def _join(name, parts):
        merged = bmesh.new()
        for part in parts:
            merged.from_mesh(part.data)
        data = bpy.data.meshes.new(name)
        merged.to_mesh(data)
        merged.free()
        data.materials.append(parts[0].data.materials[0])
        for part in parts:
            old = part.data
            bpy.data.objects.remove(part)
            bpy.data.meshes.remove(old)
        obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(obj)
        return obj

    def _apply_grime(self, data):
        """Desaturates and dirties the vertex colours: blotchy, darker near the ground."""
        style = self.palette.style
        desaturate = style.get("desaturate", 0.0)
        grime = style.get("grime", 0.0)
        scale = max(style.get("grimeScale", 0.5), 1e-3)
        bottom_dirt = style.get("bottomDirt", 0.0)
        dirt_height = max(style.get("dirtHeight", 0.5), 1e-3)
        variation = style.get("faceVariation", 0.0)

        layer = data.color_attributes[COLOR_LAYER]
        for polygon in data.polygons:
            # every face a slightly different shade, so flat surfaces do not look printed
            face_noise = 0.5 + 0.5 * noise.noise(polygon.center * 7.31 + Vector((11.0, 5.0, 3.0)))
            face_factor = 1.0 - variation * face_noise
            for index in polygon.loop_indices:
                point = data.vertices[data.loops[index].vertex_index].co
                r, g, b, _ = layer.data[index].color
                luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
                r += (luma - r) * desaturate
                g += (luma - g) * desaturate
                b += (luma - b) * desaturate
                blotch = 0.5 + 0.5 * noise.noise(point / scale)
                dirt = bottom_dirt * max(0.0, 1.0 - point.z / dirt_height)
                factor = (1.0 - grime * blotch) * (1.0 - dirt) * face_factor
                layer.data[index].color = (r * factor, g * factor, b * factor, 1.0)

    @staticmethod
    def _game_point(point):
        """A point of the script's axes in the game's (+Y up, front toward -Z)."""
        return [round(-point.x, 5), round(point.z, 5), round(point.y, 5)]

    @staticmethod
    def _bounds(objects):
        low = Vector((math.inf, math.inf, math.inf))
        high = Vector((-math.inf, -math.inf, -math.inf))
        for obj in objects:
            for vertex in obj.data.vertices:
                for axis in range(3):
                    low[axis] = min(low[axis], vertex.co[axis])
                    high[axis] = max(high[axis], vertex.co[axis])
        return low, high


class _PartScope:
    """`with asset.part(...)`: marks the shapes made inside as one moving part."""

    def __init__(self, asset, name):
        self._asset = asset
        self._name = name

    def __enter__(self):
        if self._asset._current_part is not None:
            raise AssetError("%s: part %r cannot be inside part %r"
                             % (self._asset.id, self._name, self._asset._current_part))
        self._asset._current_part = self._name
        return self

    def __exit__(self, *exc):
        self._asset._current_part = None
        return False


def reset_scene():
    """Empties Blender: no default cube, camera or light, nothing left from the last asset."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
