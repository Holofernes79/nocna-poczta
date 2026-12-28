"""
Fiat 125p Kombi "NOCNA POCZTA" — procedural high/mid-poly build for Blender 5.x (headless).

Run:
  Blender --background --python build_fiat125p.py -- --stage preview
  Blender --background --python build_fiat125p.py -- --stage final

Outputs (next to this script):
  fiat125p_kombi.blend, fiat125p_kombi.glb, renders/*.png
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "tex")
RENDERS = os.path.join(HERE, "renders")
os.makedirs(RENDERS, exist_ok=True)

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
STAGE = "preview"
for a in ARGV:
    if a.startswith("--stage"):
        STAGE = ARGV[ARGV.index(a) + 1]

# ---------------------------------------------------------------- dimensions (metres, real Fiat 125p Kombi)
WHEEL_R = 0.305
AXLE_F, AXLE_R = 1.280, -1.225
TRACK_F, TRACK_R = 0.652, 0.646
NOSE, TAIL = 2.115, -2.115
GH_ZB = 0.905  # greenhouse loft bottom (hidden inside body)


def rad(d):
    return d * math.pi / 180.0


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def smooth(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


# ================================================================ scene & materials
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
MATS = {}


def make_mat(name, color, rough=0.5, metal=0.0, tex=None, emission=None, emit_str=1.0,
             alpha=1.0, blend=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    if tex:
        img = bpy.data.images.load(os.path.join(TEX, tex))
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        tn.location = (-350, 200)
        nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha < 1.0 or tex == "poczta_decal.png":
            nt.links.new(tn.outputs["Alpha"], bsdf.inputs["Alpha"])
            mat.surface_render_method = "BLENDED"
        try:
            mat.surface_render_method = "BLENDED" if (blend or alpha < 1.0) else "DITHERED"
        except Exception:
            pass
    if blend:
        try:
            mat.surface_render_method = "BLENDED"
        except Exception:
            pass
    MATS[name] = mat
    return mat


make_mat("paint", (0.55, 0.06, 0.04), rough=0.40, metal=0.08, tex="paint_red.png")
make_mat("chrome", (0.86, 0.88, 0.90), rough=0.10, metal=1.0)
make_mat("steel", (0.09, 0.095, 0.10), rough=0.45, metal=0.65)
make_mat("rubber", (0.014, 0.014, 0.016), rough=0.90, metal=0.0)
make_mat("black", (0.018, 0.018, 0.020), rough=0.55, metal=0.10)
make_mat("interior", (0.028, 0.028, 0.032), rough=0.80, metal=0.0)
make_mat("glass", (0.018, 0.028, 0.040), rough=0.04, metal=0.55, alpha=0.93, blend=True)
make_mat("lens_white", (0.74, 0.72, 0.62), rough=0.18, metal=0.0,
         emission=(1.0, 0.93, 0.76), emit_str=0.10)
make_mat("lens_amber", (0.75, 0.24, 0.005), rough=0.35, metal=0.0,
         emission=(1.0, 0.38, 0.02), emit_str=0.12)
make_mat("lens_red", (0.50, 0.012, 0.008), rough=0.35, metal=0.0,
         emission=(1.0, 0.03, 0.01), emit_str=0.14)
make_mat("lens_rev", (0.62, 0.62, 0.58), rough=0.35, metal=0.0,
         emission=(1.0, 0.96, 0.88), emit_str=0.04)
make_mat("mirror", (0.75, 0.78, 0.82), rough=0.02, metal=1.0)
make_mat("badge_red", (0.50, 0.04, 0.03), rough=0.25, metal=0.35)
make_mat("cardboard", (0.42, 0.30, 0.17), rough=0.88, metal=0.0, tex="cardboard.png")
make_mat("string", (0.72, 0.65, 0.48), rough=0.90, metal=0.0)
make_mat("label", (0.88, 0.87, 0.82), rough=0.70, metal=0.0, tex="label.png")
make_mat("plate", (0.9, 0.9, 0.88), rough=0.45, metal=0.0, tex="plate.png")
make_mat("decal", (0.8, 0.6, 0.2), rough=0.5, metal=0.2, tex="poczta_decal.png", blend=True)
make_mat("rack", (0.10, 0.11, 0.12), rough=0.38, metal=0.80)
make_mat("ground", (0.52, 0.53, 0.55), rough=0.75, metal=0.0)

# ================================================================ mesh helpers


def add_bm_obj(bm, name, mats, parent=None, box_uv=True, uv_scale=1.0,
               face_uvs=None, recalc=False, smooth_angle=40.0, smooth=True):
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    if box_uv:
        uvl = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for lp in f.loops:
                co = lp.vert.co
                if az >= ax and az >= ay:
                    u, v = co.x, co.y
                elif ay >= ax:
                    u, v = co.x, co.z
                else:
                    u, v = co.y, co.z
                lp[uvl].uv = (u * uv_scale, v * uv_scale)
    if face_uvs:
        uvl = bm.loops.layers.uv.verify()
        for f, uvs in face_uvs:
            if f.is_valid:
                for lp, uv in zip(f.loops, uvs):
                    lp[uvl].uv = uv
    if smooth:
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            if len(e.link_faces) == 2:
                try:
                    if e.calc_face_angle(0.0) > rad(smooth_angle):
                        e.smooth = False
                except ValueError:
                    pass
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    SC.collection.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    return ob


def add_empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.25
    e.location = loc
    SC.collection.objects.link(e)
    if parent is not None:
        e.parent = parent
    return e


def obox(bm, center, size, mat_index=0, yaw=0.0, bevel=0.0, segs=2):
    """Rounded box; returns (verts, faces) created."""
    m = Matrix.Translation(Vector(center)) @ Matrix.Rotation(yaw, 4, "Z") @ \
        Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = ret["verts"]
    faces = set()
    for v in verts:
        for f in v.link_faces:
            faces.add(f)
    for f in faces:
        f.material_index = mat_index
    if bevel > 0:
        edges = set()
        for v in verts:
            for e in v.link_edges:
                edges.add(e)
        rv = bmesh.ops.bevel(bm, geom=list(edges) + list(verts), offset=bevel,
                             segments=segs, profile=0.5, affect="EDGES")
        verts = rv["verts"]
        faces = set(rv["faces"])
        for v in verts:
            for f in v.link_faces:
                faces.add(f)
        for f in faces:
            f.material_index = mat_index
        return verts, list(faces)
    return verts, list(faces)


def lathe(bm, profile, segments, origin=(0, 0, 0), axis="Y", closed=True,
          mat_index=0, mat_fn=None, recalc=True):
    ox, oy, oz = origin
    rings = []
    faces = []
    for (lat, r) in profile:
        if r < 1e-6:
            if axis == "Y":
                v = bm.verts.new((ox, oy + lat, oz))
            else:
                v = bm.verts.new((ox + lat, oy, oz))
            rings.append([v])
        else:
            ring = []
            for k in range(segments):
                a = 2 * math.pi * k / segments
                c, s = math.cos(a), math.sin(a)
                if axis == "Y":
                    co = (ox + r * c, oy + lat, oz + r * s)
                else:
                    co = (ox + lat, oy + r * c, oz + r * s)
                ring.append(bm.verts.new(co))
            rings.append(ring)
    n = len(rings)
    for i in (range(n) if closed else range(n - 1)):
        A = rings[i]
        B = rings[(i + 1) % n]
        for k in range(segments):
            a0 = A[k % len(A)]
            a1 = A[(k + 1) % len(A)] if len(A) > 1 else A[0]
            b0 = B[k % len(B)]
            b1 = B[(k + 1) % len(B)] if len(B) > 1 else B[0]
            uniq = []
            for v in (a0, a1, b1, b0):
                if v not in uniq:
                    uniq.append(v)
            if len(uniq) < 3:
                continue
            try:
                f = bm.faces.new(uniq)
            except ValueError:
                continue
            f.material_index = mat_fn(i, k) if mat_fn else mat_index
            faces.append(f)
    if recalc and faces:
        bmesh.ops.recalc_face_normals(bm, faces=faces)
    return faces


def tube(bm, path, radius, z=0.0, segments=10, closed_path=False, mat_index=0,
         recalc=True):
    prof = [(radius * math.cos(2 * math.pi * k / segments),
             radius * math.sin(2 * math.pi * k / segments)) for k in range(segments)]
    return sweep(bm, path, prof, z_center=z, closed_path=closed_path,
                 mat_index=mat_index, recalc=recalc)


def sweep(bm, path, profile, z_center=0.0, closed_path=False, mat_index=0,
          out_offset=0.0, recalc=True):
    n = len(path)
    rings = []
    for i, (x, y) in enumerate(path):
        if closed_path:
            p0, p1 = path[(i - 1) % n], path[(i + 1) % n]
        else:
            p0, p1 = path[max(i - 1, 0)], path[min(i + 1, n - 1)]
        tx, ty = p1[0] - p0[0], p1[1] - p0[1]
        L = math.hypot(tx, ty) or 1.0
        tx /= L
        ty /= L
        nx, ny = -ty, tx
        ring = [bm.verts.new((x + nx * (o + out_offset), y + ny * (o + out_offset),
                              z_center + z)) for (o, z) in profile]
        rings.append(ring)
    m = len(profile)
    faces = []
    for i in range(n if closed_path else n - 1):
        A = rings[i]
        B = rings[(i + 1) % n]
        for k in range(m):
            f = bm.faces.new((A[k], A[(k + 1) % m], B[(k + 1) % m], B[k]))
            f.material_index = mat_index
            faces.append(f)
    if not closed_path:
        f1 = bm.faces.new(list(reversed(rings[0])))
        f2 = bm.faces.new(rings[-1])
        f1.material_index = mat_index
        f2.material_index = mat_index
        faces += [f1, f2]
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=faces)
    return faces


def cyl(bm, p0, p1, r, seg=14, mat_index=0, caps=True):
    A = Vector(p0)
    B = Vector(p1)
    d = (B - A)
    L = d.length
    if L < 1e-9:
        return []
    d = d / L
    ref = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    e1 = d.cross(ref).normalized()
    e2 = d.cross(e1).normalized()
    r0 = [bm.verts.new(A + e1 * (r * math.cos(2 * math.pi * k / seg)) + e2 * (r * math.sin(2 * math.pi * k / seg))) for k in range(seg)]
    r1 = [bm.verts.new(B + e1 * (r * math.cos(2 * math.pi * k / seg)) + e2 * (r * math.sin(2 * math.pi * k / seg))) for k in range(seg)]
    faces = []
    for k in range(seg):
        f = bm.faces.new((r0[k], r0[(k + 1) % seg], r1[(k + 1) % seg], r1[k]))
        faces.append(f)
    if caps:
        faces.append(bm.faces.new(list(reversed(r0))))
        faces.append(bm.faces.new(r1))
    for f in faces:
        f.material_index = mat_index
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    return faces


def quad(bm, center, u, v, w, h, mat_index=0):
    c = Vector(center)
    u = Vector(u).normalized()
    v = Vector(v).normalized()
    pts = [c - u * (w / 2) - v * (h / 2), c + u * (w / 2) - v * (h / 2),
           c + u * (w / 2) + v * (h / 2), c - u * (w / 2) + v * (h / 2)]
    vs = [bm.verts.new(p) for p in pts]
    f = bm.faces.new(vs)
    f.material_index = mat_index
    f.smooth = False
    return f


def rrect(half_o, half_z, n=10, power=0.42):
    return [(half_o * math.copysign(abs(math.cos(2 * math.pi * k / n)) ** power, math.cos(2 * math.pi * k / n)),
             half_z * math.copysign(abs(math.sin(2 * math.pi * k / n)) ** power, math.sin(2 * math.pi * k / n)))
            for k in range(n)]


# ================================================================ body profile functions
def hw_at(x):
    return 0.800 - 0.042 * smooth(1.42, 2.115, x) - 0.022 * smooth(1.70, 2.115, -x)


def top_at(x):
    if x > 0.80:
        t = (x - 0.80) / (NOSE - 0.80)
        return 0.940 - 0.148 * (t ** 1.15)
    return 0.940 + 0.020 * smooth(0.0, 2.05, -x)


def bot_at(x):
    z = 0.255
    for wx in (AXLE_F, AXLE_R):
        dx = (x - wx) / 0.375
        if abs(dx) < 1.0:
            z = max(z, 0.255 + 0.400 * math.sqrt(1.0 - dx * dx))
    return z


def lower_ring(x):
    hw = hw_at(x)
    zt = top_at(x)
    zb = bot_at(x)
    h = zt - zb
    r_sh = min(0.058, 0.42 * h)
    r_bt = 0.032
    pts = []
    # bottom: centre -> edge
    for k in range(5):
        t = k / 4.0
        pts.append((t * (hw - r_bt) * 0.94, zb))
    # bottom corner rounding
    for k in range(1, 4):
        a = (k / 3.0) * (math.pi / 2)
        pts.append((hw - r_bt + r_bt * math.sin(a), zb + r_bt * (1 - math.cos(a))))
    # side
    z0, z1 = zb + r_bt, zt - r_sh
    n_side = 9
    for k in range(1, n_side + 1):
        t = k / n_side
        z = z0 + (z1 - z0) * t
        bulge = 0.013 * math.sin(math.pi * t) - 0.005 * t * t
        pts.append((hw + bulge, z))
    # shoulder rounding
    for k in range(1, 4):
        a = (k / 3.0) * (math.pi / 2)
        pts.append((hw - r_sh + r_sh * math.cos(a), z1 + r_sh * math.sin(a)))
    # top
    y1 = hw - r_sh
    n_top = 6
    for k in range(1, n_top + 1):
        t = k / n_top
        y = y1 * (1 - t)
        crown = 0.016 * (1 - (y / y1) ** 2) if y1 > 1e-6 else 0.0
        pts.append((y, zt + crown))
    return pts + [(-y, z) for (y, z) in reversed(pts[1:-1])]


# ---- greenhouse
def gh_zt(x):
    if x >= 0.24:
        t = clamp((0.78 - x) / 0.54)
        return 0.945 + 0.500 * (t ** 0.92)
    if x >= -1.55:
        return 1.445
    t = clamp((-1.55 - x) / 0.54)
    return 1.445 - 0.045 * (t ** 1.6)


def gh_wt(x):
    return 0.745 - 0.072 * clamp((gh_zt(x) - 0.945) / 0.50)


def gh_rsh(x):
    return min(0.060, 0.45 * (gh_zt(x) - GH_ZB))


def gh_ring(x):
    zb = GH_ZB
    zt = gh_zt(x)
    wb = 0.745
    wt = gh_wt(x)
    r_sh = gh_rsh(x)
    pts = []
    for k in range(4):
        t = k / 3.0
        pts.append((wb * t * 0.5, zb))
    pts.append((wb, zb))
    n_side = 9
    z0, z1 = zb, zt - r_sh
    for k in range(1, n_side + 1):
        t = k / n_side
        z = z0 + (z1 - z0) * t
        y = wb + (wt - wb) * (t ** 1.15)
        pts.append((y, z))
    for k in range(1, 4):
        a = (k / 3.0) * (math.pi / 2)
        pts.append((wt - r_sh + r_sh * math.cos(a), z1 + r_sh * math.sin(a)))
    y1 = wt - r_sh
    n_top = 7
    for k in range(1, n_top + 1):
        t = k / n_top
        y = y1 * (1 - t)
        crown = 0.014 * (1 - (y / y1) ** 2) if y1 > 1e-6 else 0.0
        pts.append((y, zt + crown))
    return pts + [(-y, z) for (y, z) in reversed(pts[1:-1])]


def loft(bm, stations, ring_fn):
    rings = []
    for x in stations:
        ring = ring_fn(x)
        rings.append([bm.verts.new((x, y, z)) for (y, z) in ring])
    N = len(rings[0])
    grid = {}
    for i in range(len(rings) - 1):
        for j in range(N):
            a = rings[i][j]
            b = rings[i][(j + 1) % N]
            c = rings[i + 1][(j + 1) % N]
            d = rings[i + 1][j]
            try:
                grid[(i, j)] = bm.faces.new((a, b, c, d))
            except ValueError:
                pass
    return rings, grid


# ================================================================ hierarchy roots
root = add_empty("vehicle_fiat_125p")
body_chassis = add_empty("body_chassis", parent=root)

# ================================================================ 1. lower body shell
bm = bmesh.new()
n_st = int(round((NOSE - TAIL) / 0.035))
xs = [TAIL + (NOSE - TAIL) * i / n_st for i in range(n_st + 1)]
rings, grid = loft(bm, xs, lower_ring)
bm.faces.new(list(reversed(rings[0])))
bm.faces.new(rings[-1])
body_ob = add_bm_obj(bm, "body_shell", [MATS["paint"]], parent=body_chassis,
                     uv_scale=0.55, recalc=True, smooth_angle=44)
print("BODY verts:", len(body_ob.data.vertices), "polys:", len(body_ob.data.polygons))

# ================================================================ 2. greenhouse (cabin) with recessed glass
bm = bmesh.new()
GH_N = int(round((0.78 - (-2.09)) / 0.03))
gh_xs = [0.78 - (0.78 + 2.09) * i / GH_N for i in range(GH_N + 1)]
rings, grid = loft(bm, gh_xs, gh_ring)
f_cap_front = bm.faces.new(list(reversed(rings[0])))
f_cap_rear = bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.normal_update()
MATS_GH = [MATS["paint"], MATS["glass"], MATS["black"]]  # 0 paint, 1 glass, 2 seal
for f in bm.faces:
    f.material_index = 0

# --- select window faces
side_win = {"front": [], "rear": [], "cargo": []}
windshield = []


def side_face_ok(f, kind):
    c = f.calc_center_median()
    n = f.normal
    if abs(n.y) < 0.55:
        return False
    if not (1.005 < c.z < 1.372):
        return False
    t = clamp((c.z - 1.005) / 0.37)
    if kind == "front":
        return c.x >= 0.047 and c.x <= 0.60 - 0.34 * t
    if kind == "rear":
        return -0.852 <= c.x <= -0.047
    if kind == "cargo":
        return -1.90 + 0.12 * t <= c.x <= -0.96
    return False


for f in bm.faces:
    c = f.calc_center_median()
    n = f.normal
    if n.z > 0.35 and 0.22 < c.x < 0.79 and c.z > 0.965 and abs(c.y) < 0.60:
        windshield.append(f)
        continue
    for kind in side_win:
        if side_face_ok(f, kind):
            side_win[kind].append(f)
            break


def recess(bm, faces, dist, mat_glass, mat_rim, rim_thickness):
    bm.normal_update()
    res = bmesh.ops.inset_region(bm, faces=faces, thickness=rim_thickness, depth=0.0,
                                 use_even_offset=True, use_boundary=True)
    for f in res["faces"]:
        f.material_index = mat_rim
    bm.normal_update()
    acc = {}
    for f in faces:
        for v in f.verts:
            if v not in acc:
                acc[v] = Vector((0, 0, 0))
            acc[v] += f.normal
    for f in faces:
        f.material_index = mat_glass
    for v, n in acc.items():
        if n.length > 1e-6:
            v.co -= n.normalized() * dist
    bm.normal_update()


print("window faces: windshield", len(windshield), "sides",
      {k: len(v) for k, v in side_win.items()})
recess(bm, windshield, 0.014, 1, 2, 0.022)
for kind, fs in side_win.items():
    if fs:
        recess(bm, fs, 0.014, 1, 2, 0.020)

# --- rear tailgate window (cap)
bmesh.ops.inset_region(bm, faces=[f_cap_rear], thickness=0.070, depth=0.0, use_even_offset=False)
bmesh.ops.inset_region(bm, faces=[f_cap_rear], thickness=0.020, depth=0.0, use_even_offset=False)
bm.normal_update()
n_rear = f_cap_rear.normal.copy()
for v in f_cap_rear.verts:
    v.co -= n_rear * 0.014
f_cap_rear.material_index = 1
# tailgate frame seam: outer ring (cap inset ring has paint)
bm.normal_update()

gh_ob = add_bm_obj(bm, "greenhouse", MATS_GH, parent=body_chassis, uv_scale=0.55,
                   recalc=False, smooth_angle=40)
print("GH verts:", len(gh_ob.data.vertices), "polys:", len(gh_ob.data.polygons))

# ================================================================ 3. wheel wells
bm = bmesh.new()
for wx in (AXLE_F, AXLE_R):
    for side in (1, -1):
        y_in, y_out = side * 0.430, side * 0.790
        R = 0.360
        segs = 14
        ring_in, ring_out = [], []
        for k in range(segs + 1):
            a = math.pi * (0.04 + 0.92 * k / segs)
            px = wx + R * math.cos(a)
            pz = WHEEL_R + R * math.sin(a)
            ring_in.append(bm.verts.new((px, y_in, pz)))
            ring_out.append(bm.verts.new((px, y_out, pz)))
        for k in range(segs):
            f = bm.faces.new((ring_in[k], ring_out[k], ring_out[k + 1], ring_in[k + 1]))
            f.material_index = 0
        # inner wall fan
        c = bm.verts.new((wx, y_in, WHEEL_R))
        for k in range(segs):
            f = bm.faces.new((c, ring_in[k + 1], ring_in[k]))
            f.material_index = 0
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
wells_ob = add_bm_obj(bm, "wheel_wells", [MATS["interior"]], parent=body_chassis,
                      box_uv=False, smooth_angle=60)

# ================================================================ 4. details (multi-material group)
# materials order for details bm
D_M = ["chrome", "black", "interior", "lens_white", "lens_amber", "lens_red",
       "lens_rev", "mirror", "badge_red", "steel"]
DI = {n: i for i, n in enumerate(D_M)}
bm = bmesh.new()


def db_box(center, size, mat, yaw=0.0, bevel=0.0, segs=2):
    obox(bm, center, size, mat_index=DI[mat], yaw=yaw, bevel=bevel, segs=segs)


def db_quad(center, u, v, w, h, mat):
    return quad(bm, center, u, v, w, h, mat_index=DI[mat])


# ---- FRONT: grille, lamps, indicators, badge
db_box((2.126, 0, 0.672), (0.030, 1.020, 0.205), "black", bevel=0.014)
for z in (0.620, 0.668, 0.716, 0.748):
    db_box((2.143, 0, z), (0.008, 0.960, 0.009), "steel", bevel=0.004, segs=1)
db_box((2.150, 0, 0.676), (0.010, 0.062, 0.080), "badge_red", bevel=0.006, segs=1)
db_box((2.147, 0, 0.676), (0.006, 0.082, 0.100), "chrome", bevel=0.008, segs=1)

for side in (1, -1):
    for (ly, lr) in ((0.420, 0.074), (0.262, 0.060)):
        y = side * ly
        # chrome bezel ring
        prof = []
        for k in range(8):
            a = 2 * math.pi * k / 8
            prof.append((0.012 + 0.008 * math.cos(a), lr + 0.005 + 0.008 * math.sin(a)))
        lathe(bm, prof, 28, origin=(2.130, y, 0.672), axis="X", closed=True,
              mat_index=DI["chrome"])
        # lens dome
        dome = [(0.0, lr * 0.88), (0.007, lr * 0.86), (0.013, lr * 0.76),
                (0.018, lr * 0.56), (0.020, lr * 0.30), (0.021, 0.0)]
        lathe(bm, dome, 24, origin=(2.136, y, 0.672), axis="X", closed=False,
              mat_index=DI["lens_white"])
    # amber indicator at the corner
    db_box((2.132, side * 0.590, 0.632), (0.028, 0.100, 0.066), "lens_amber",
           bevel=0.010, segs=2)
    db_box((2.126, side * 0.590, 0.632), (0.018, 0.124, 0.088), "chrome",
           bevel=0.012, segs=1)

# ---- bumpers
def bumper(px_sign):
    # path ordered so that the sweep normal points outward
    raw = [(1.985, 0.790), (2.045, 0.780), (2.110, 0.742), (2.158, 0.660),
           (2.180, 0.520), (2.183, 0.300), (2.183, 0.0), (2.183, -0.300),
           (2.180, -0.520), (2.158, -0.660), (2.110, -0.742), (2.045, -0.780),
           (1.985, -0.790)]
    path = [(px_sign * x, y) for (x, y) in raw]
    if px_sign < 0:
        path = list(reversed(path))
    sweep(bm, path, rrect(0.029, 0.048, n=12, power=0.40), z_center=0.505,
          mat_index=DI["chrome"])
    # rubber strip on outer face
    sweep(bm, path, rrect(0.008, 0.016, n=8, power=0.6), z_center=0.505,
          mat_index=DI["black"], out_offset=0.026)


bumper(1)
bumper(-1)
for px in (2.222, -2.222):
    for side in (1, -1):
        db_box((px, side * 0.360, 0.545), (0.050, 0.046, 0.200), "chrome",
               bevel=0.018, segs=2)

# ---- REAR: tail lights, plate, handle, fuel cap, exhaust, wiper
for side in (1, -1):
    y = side * 0.655
    db_box((-2.130, y, 0.735), (0.030, 0.122, 0.290), "chrome", bevel=0.014)
    db_box((-2.148, y, 0.830), (0.012, 0.090, 0.062), "lens_amber", bevel=0.006, segs=1)
    db_box((-2.148, y, 0.730), (0.012, 0.090, 0.124), "lens_red", bevel=0.006, segs=1)
    db_box((-2.148, y, 0.630), (0.012, 0.090, 0.052), "lens_rev", bevel=0.006, segs=1)

db_box((-2.122, 0, 0.878), (0.022, 0.320, 0.026), "chrome", bevel=0.010, segs=1)
db_box((-2.118, 0, 0.900), (0.006, 1.480, 0.008), "black", segs=1)  # tailgate seam
# fuel cap
lathe(bm, [(0.0, 0.044), (0.016, 0.044), (0.020, 0.036), (0.022, 0.0)], 20,
      origin=(-2.118, -0.455, 0.615), axis="X", closed=False, mat_index=DI["chrome"])
# exhaust
cyl(bm, (-1.95, -0.38, 0.292), (-2.235, -0.38, 0.292), 0.023, seg=12,
    mat_index=DI["steel"])
# rear wiper
db_box((-2.103, 0.060, 1.075), (0.012, 0.360, 0.016), "black", segs=1)
db_box((-2.100, 0.250, 1.085), (0.014, 0.060, 0.040), "black", bevel=0.006, segs=1)

# ---- SIDE trim
for side in (1, -1):
    s = side
    xs_t = [-1.95 + i * 0.08 for i in range(int((0.94 + 1.95) / 0.08) + 1)]
    path = [(x, s * (hw_at(x) + 0.005)) for x in (xs_t if side > 0 else list(reversed(xs_t)))]
    sweep(bm, path, rrect(0.007, 0.013, n=8, power=0.5), z_center=0.900,
          mat_index=DI["chrome"])
    xs_l = [-0.86 + i * 0.08 for i in range(int((0.86 + 0.86) / 0.08) + 1)]
    path2 = [(x, s * (hw_at(x) + 0.004)) for x in (xs_l if side > 0 else list(reversed(xs_l)))]
    sweep(bm, path2, rrect(0.006, 0.014, n=8, power=0.5), z_center=0.405,
          mat_index=DI["black"])
    # door seams
    for sx in (0.625, -0.02, -0.88):
        db_box((sx, s * (hw_at(sx) + 0.0015), 0.665), (0.009, 0.005, 0.560), "black", segs=1)
    # door handles
    for hx in (0.115, -0.765):
        db_box((hx, s * 0.813, 0.848), (0.130, 0.030, 0.030), "chrome", bevel=0.012, segs=1)
        db_box((hx, s * 0.822, 0.848), (0.052, 0.014, 0.016), "chrome", bevel=0.005, segs=1)
    # side repeaters (small amber on front wing)
    db_box((1.55, s * 0.782, 0.780), (0.070, 0.016, 0.030), "lens_amber", bevel=0.006, segs=1)

# ---- mirrors (driver side = +Y, LHD)
cyl(bm, (0.612, 0.800, 0.968), (0.594, 0.852, 0.992), 0.010, seg=8, mat_index=DI["black"])
db_box((0.586, 0.888, 1.020), (0.040, 0.060, 0.092), "chrome", bevel=0.014, segs=2)
db_quad((0.564, 0.888, 1.020), (0, -1, 0), (0, 0, 1), 0.046, 0.076, "mirror")

# ---- wipers on windshield (lie on the glass plane)
ws_dir = Vector((-0.56, 0, 0.50)).normalized()  # up along glass
ws_n = Vector((0.50, 0, 0.56)).normalized()     # outward normal


def glass_panel_box(center, along, length, thick, height, mat):
    """thin box lying on windshield: along = unit vector in glass plane"""

    a = Vector(along).normalized()
    n = ws_n
    z = a.cross(n).normalized()
    M = Matrix((a, n, z)).transposed().to_4x4()
    M.translation = Vector(center)
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=M @ Matrix.Diagonal((length, thick, height, 1.0)))
    fs = set()
    for v in ret["verts"]:
        for f in v.link_faces:
            fs.add(f)
    for f in fs:
        f.material_index = DI[mat]


# wipers parked along the base of the windshield (blade lies on the glass edge)
blade_dir = Vector((-0.22, 1.0, 0.0)).normalized()
for (by, piv_y) in ((0.150, 0.365), (-0.230, -0.015)):
    glass_panel_box(Vector((0.752, by, 0.992)) + ws_n * 0.012, (blade_dir.x, blade_dir.y, 0),
                    0.340, 0.012, 0.014, "black")
    glass_panel_box(Vector((0.772, piv_y, 0.976)) + ws_n * 0.012, (blade_dir.x, blade_dir.y, 0),
                    0.050, 0.016, 0.028, "black")

# ---- antenna
cyl(bm, (1.62, 0.700, 0.855), (1.560, 0.722, 1.300), 0.0038, seg=6, mat_index=DI["black"])
cyl(bm, (1.622, 0.699, 0.850), (1.615, 0.701, 0.895), 0.012, seg=8, mat_index=DI["chrome"])
# hood vents near the scuttle (two groups of dark slats)
for side in (1, -1):
    for i in range(4):
        db_box((0.99 + i * 0.055, side * 0.235, 0.936), (0.026, 0.300, 0.012), "black",
               bevel=0.004, segs=1)

details_ob = add_bm_obj(bm, "details", [MATS[n] for n in D_M], parent=body_chassis,
                        box_uv=False, smooth_angle=42)
print("DETAILS verts:", len(details_ob.data.vertices), "polys:", len(details_ob.data.polygons))

# ================================================================ 5. plates + door decals (textured quads)
bm = bmesh.new()
f1 = quad(bm, (2.217, 0, 0.505), (0, 1, 0), (0, 0, 1), 0.40, 0.10, 0)   # front (+X)
f2 = quad(bm, (-2.121, 0, 0.720), (0, -1, 0), (0, 0, 1), 0.40, 0.10, 0)  # rear (-X)
plates_ob = add_bm_obj(bm, "plates", [MATS["plate"]], parent=body_chassis,
                       box_uv=False, recalc=False, smooth=False,
                       face_uvs=[(f1, [(0, 0), (1, 0), (1, 1), (0, 1)]),
                                 (f2, [(0, 0), (1, 0), (1, 1), (0, 1)])])

bm = bmesh.new()
f3 = quad(bm, (0.300, 0.8125, 0.715), (-1, 0, 0), (0, 0, 1), 0.30, 0.30, 0)  # left (+Y)
f4 = quad(bm, (0.300, -0.8125, 0.715), (1, 0, 0), (0, 0, 1), 0.30, 0.30, 0)  # right (-Y)
decals_ob = add_bm_obj(bm, "door_decals", [MATS["decal"]], parent=body_chassis,
                       box_uv=False, recalc=False, smooth=False,
                       face_uvs=[(f3, [(0, 0), (1, 0), (1, 1), (0, 1)]),
                                 (f4, [(0, 0), (1, 0), (1, 1), (0, 1)])])

# ================================================================ 6. wheels
TIRE_PROFILE = [
    (-0.082, 0.166), (-0.090, 0.200), (-0.093, 0.238), (-0.087, 0.274),
    (-0.072, 0.295), (-0.048, 0.304), (-0.022, 0.3055), (-0.016, 0.3055),
    (-0.014, 0.298), (-0.008, 0.298), (-0.006, 0.3055), (0.006, 0.3055),
    (0.008, 0.298), (0.014, 0.298), (0.016, 0.3055), (0.022, 0.3055),
    (0.048, 0.304), (0.072, 0.295), (0.087, 0.274), (0.093, 0.238),
    (0.090, 0.200), (0.082, 0.166),
]
RIM_PROFILE = [(-0.074, 0.0), (-0.074, 0.166), (-0.050, 0.168), (0.058, 0.168),
               (0.072, 0.158), (0.060, 0.144), (0.040, 0.128), (0.030, 0.100),
               (0.028, 0.050), (0.028, 0.0)]
RING_PROFILE = [(0.069 + 0.011 * math.cos(2 * math.pi * k / 8),
                 0.155 + 0.011 * math.sin(2 * math.pi * k / 8)) for k in range(8)]
CAP_PROFILE = [(0.038, 0.0), (0.038, 0.118), (0.074, 0.118), (0.073, 0.110),
               (0.084, 0.098), (0.094, 0.076), (0.099, 0.050), (0.101, 0.024),
               (0.101, 0.0)]
W_M = ["rubber", "steel", "chrome"]


def build_wheel(name, loc, parent, flip):
    bm = bmesh.new()
    lathe(bm, TIRE_PROFILE, 48, closed=True, mat_index=0)
    lathe(bm, RIM_PROFILE, 36, closed=True, mat_index=1)
    lathe(bm, RING_PROFILE, 36, closed=True, mat_index=2)
    lathe(bm, CAP_PROFILE, 32, closed=True, mat_index=2)
    ob = add_bm_obj(bm, name, [MATS[m] for m in W_M], parent=parent, box_uv=False,
                    smooth_angle=50)
    ob.location = (0, 0, 0)
    if flip:
        ob.rotation_euler = (0, 0, math.pi)
    return ob


wheel_objs = {}
for (wname, wx, wy) in (("wheel_front_L", AXLE_F, TRACK_F), ("wheel_front_R", AXLE_F, -TRACK_F),
                        ("wheel_rear_L", AXLE_R, TRACK_R), ("wheel_rear_R", AXLE_R, -TRACK_R)):
    emp = add_empty(wname, loc=(wx, wy, WHEEL_R), parent=root)
    w = build_wheel(wname + "_mesh", (wx, wy, WHEEL_R), emp, flip=(wy < 0))
    wheel_objs[wname] = (emp, w)

# ================================================================ 7. roof rack + spotlights
rack = add_empty("roof_rack", parent=root)
bm = bmesh.new()
RACK_M = ["rack", "lens_white"]

# perimeter frame (rounded rect) as tube
cx0, cx1, cyy, rr = -1.52, 0.20, 0.50, 0.09
path = [(cx0 + rr, cyy), (cx1 - rr, cyy)]
for k in range(1, 5):
    a = math.pi / 2 * k / 4
    path.append((cx1 - rr + rr * math.sin(a), cyy - rr + rr * math.cos(a)))
path.append((cx1, -(cyy - rr)))
for k in range(1, 5):
    a = math.pi / 2 * k / 4
    path.append((cx1 - rr + rr * math.cos(a), -(cyy - rr) - rr * math.sin(a)))
path.append((cx0 + rr, -cyy))
for k in range(1, 5):
    a = math.pi / 2 * k / 4
    path.append((cx0 + rr - rr * math.sin(a), -(cyy - rr) - rr * math.cos(a)))
path.append((cx0, -(cyy - rr)))
for k in range(1, 5):
    a = math.pi / 2 * k / 4
    path.append((cx0 + rr - rr * math.cos(a), (cyy - rr) + rr * math.sin(a)))
path.append((cx0 + rr, cyy))
tube(bm, path, 0.015, z=1.535, segments=10, closed_path=True, mat_index=0)
# side rails slightly lower
for s in (1, -1):
    tube(bm, [(cx0 + 0.02, s * 0.40), (cx1 - 0.02, s * 0.40)], 0.011, z=1.535,
         segments=8, mat_index=0)
# cross bars
for bx in (-1.30, -0.85, -0.40, 0.05):
    cyl(bm, (bx, -0.50, 1.535), (bx, 0.50, 1.535), 0.012, seg=10, mat_index=0)
# inner long bars
for s in (1, -1):
    cyl(bm, (cx0 + 0.02, s * 0.19, 1.535), (cx1 - 0.02, s * 0.19, 1.535), 0.010,
        seg=8, mat_index=0)
# legs to roof
for lx in (-1.42, -0.68, 0.10):
    for s in (1, -1):
        cyl(bm, (lx, s * 0.472, 1.440), (lx, s * 0.472, 1.530), 0.012, seg=8, mat_index=0)
# spotlights at the rack front corners
for s in (1, -1):
    y = s * 0.42
    cyl(bm, (0.205, y, 1.535), (0.235, y, 1.600), 0.009, seg=8, mat_index=0)
    # housing (lathe along X)
    lathe(bm, [(-0.020, 0.0), (-0.020, 0.040), (0.000, 0.058), (0.020, 0.062),
               (0.042, 0.062), (0.050, 0.056), (0.050, 0.0)], 24,
          origin=(0.250, y, 1.600), axis="X", closed=False, mat_index=0)
    lathe(bm, [(0.000, 0.054), (0.010, 0.051), (0.016, 0.038), (0.020, 0.020),
               (0.021, 0.0)], 20, origin=(0.298, y, 1.600), axis="X", closed=False,
          mat_index=1)
rack_ob = add_bm_obj(bm, "roof_rack_frame", [MATS[n] for n in RACK_M], parent=rack,
                     box_uv=False, smooth_angle=50)
print("RACK verts:", len(rack_ob.data.vertices), "polys:", len(rack_ob.data.polygons))

# ================================================================ 8. parcels (packages_group -> pkg_01..03)
packages_group = add_empty("packages_group", loc=(0, 0, 1.548), parent=rack)
PKG_M = ["cardboard", "string", "label"]
PKGS = {
    "pkg_01": ((0.00, 0.00), [
        # (cx, cy, cz_bottom, w, d, h, yaw_deg, label_face)
        (0.00, -0.20, 0.0, 0.36, 0.36, 0.27, 4, "+Y"),
        (-0.02, 0.19, 0.0, 0.30, 0.34, 0.24, -6, "+X"),
        (0.02, -0.01, 0.265, 0.30, 0.28, 0.20, -9, "+Y"),
    ]),
    "pkg_02": ((-0.56, 0.00), [
        (0.00, 0.14, 0.0, 0.34, 0.38, 0.28, 5, "+Y"),
        (0.02, -0.22, 0.0, 0.28, 0.34, 0.26, -4, "+X"),
        (-0.01, 0.02, 0.275, 0.30, 0.26, 0.20, 10, "+Y"),
    ]),
    "pkg_03": ((-1.12, 0.00), [
        (0.00, -0.16, 0.0, 0.36, 0.36, 0.27, -5, "+X"),
        (0.00, 0.20, 0.0, 0.30, 0.34, 0.25, 7, "+Y"),
        (0.03, 0.03, 0.265, 0.26, 0.24, 0.18, -12, "+Y"),
    ]),
}


def add_parcel(bm, cx, cy, cz_bot, w, d, h, yaw_deg, label_face, face_uvs):
    yaw = rad(yaw_deg)
    cz = cz_bot + h / 2
    obox(bm, (cx, cy, cz), (w, d, h), mat_index=0, yaw=yaw, bevel=0.010, segs=2)
    c, s = math.cos(yaw), math.sin(yaw)

    def R(lx, ly):
        return (cx + lx * c - ly * s, cy + lx * s + ly * c)

    # two binding strings (bands in XZ and YZ planes)
    for (off_axis, off_val, width_dir) in (("y", -0.12 * d, "x"), ("x", 0.10 * w, "y")):
        pass
    # band 1: loop in XZ plane at local y = -0.08*d
    ly = -0.08 * d
    px, py = R(0, ly)
    obox(bm, (px, py, cz_bot + h / 2), (w * 1.012, 0.014, h * 1.012), mat_index=1, yaw=yaw)
    # band 2: loop in YZ plane at local x = 0.06*w
    lx = 0.06 * w
    px, py = R(lx, 0)
    obox(bm, (px, py, cz_bot + h / 2), (0.014, d * 1.012, h * 1.012), mat_index=1, yaw=yaw)
    # label on a vertical face
    if label_face == "+Y":
        n = Vector((-s, c, 0))
        u = Vector((c, s, 0))
        cen = Vector((cx, cy, cz_bot + h * 0.52)) + n * (d / 2 + 0.003)
        lw, lh = min(0.13, w * 0.45), min(0.10, h * 0.42)
        f = quad(bm, cen, u, (0, 0, 1), lw, lh, mat_index=2)
        face_uvs.append((f, [(0, 0), (1, 0), (1, 1), (0, 1)]))
    elif label_face == "+X":
        n = Vector((c, s, 0))
        u = Vector((s, -c, 0))
        cen = Vector((cx, cy, cz_bot + h * 0.52)) + n * (w / 2 + 0.003)
        lw, lh = min(0.13, d * 0.45), min(0.10, h * 0.42)
        f = quad(bm, cen, u, (0, 0, 1), lw, lh, mat_index=2)
        face_uvs.append((f, [(0, 0), (1, 0), (1, 1), (0, 1)]))


for pname, ((ox, oy), boxes) in PKGS.items():
    bm = bmesh.new()
    face_uvs = []
    for (bx, by, bz, w, d, h, yaw, lf) in boxes:
        add_parcel(bm, bx, by, bz, w, d, h, yaw, lf, face_uvs)
    ob = add_bm_obj(bm, pname, [MATS[n] for n in PKG_M], parent=packages_group,
                    box_uv=True, uv_scale=1.6, face_uvs=face_uvs, smooth_angle=44)
    ob.location = (ox, oy, 0.0)

# ================================================================ stats
bpy.context.view_layer.update()
total_v = 0
total_p = 0
for ob in bpy.data.objects:
    if ob.type == "MESH":
        total_v += len(ob.data.vertices)
        total_p += len(ob.data.polygons)
print("MODEL STATS: objects", len([o for o in bpy.data.objects if o.type == 'MESH']),
      "verts", total_v, "polys", total_p)

# ================================================================ studio, lights, cameras
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.002))
ground = bpy.context.active_object
ground.name = "studio_ground"
ground.data.materials.append(MATS["ground"])

# world
world = bpy.data.worlds.new("Studio")
SC.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.60, 0.62, 0.65, 1.0)
bg.inputs["Strength"].default_value = 0.9


def look_at(ob, target, roll_up="Y"):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", roll_up).to_euler()


def area(name, loc, target, energy, size):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy = energy
    ld.size = size
    ob = bpy.data.objects.new(name, ld)
    SC.collection.objects.link(ob)
    ob.location = loc
    look_at(ob, target)
    return ob


sun_d = bpy.data.lights.new("sun", "SUN")
sun_d.energy = 2.6
sun_d.angle = rad(6)
sun = bpy.data.objects.new("sun", sun_d)
SC.collection.objects.link(sun)
sun.rotation_euler = (rad(48), rad(4), rad(28))

area("key", (4.2, 4.8, 4.6), (0, 0, 0.8), 900, 6.0)
area("fill", (5.5, -5.0, 2.6), (0, 0, 0.8), 350, 6.0)
area("rim", (-5.5, 2.5, 4.0), (0, 0, 0.9), 380, 5.0)

# camera
cam_d = bpy.data.cameras.new("cam")
cam_d.clip_start = 0.1
cam_d.clip_end = 1000
cam_d.sensor_fit = "VERTICAL"
cam = bpy.data.objects.new("cam", cam_d)
SC.collection.objects.link(cam)
SC.camera = cam

SC.render.engine = "CYCLES"
SC.cycles.device = "CPU"
SC.cycles.use_denoising = True
SC.cycles.max_bounces = 6
SC.cycles.transmission_bounces = 4
SC.cycles.transparent_max_bounces = 8
SC.view_settings.view_transform = "Standard"
SC.view_settings.look = "None"
SC.view_settings.exposure = 0.0
SC.render.image_settings.file_format = "PNG"
SC.render.film_transparent = False


def shoot(name, loc, rot_or_target, ortho=None, res=(1000, 760), samples=32, lens=58):
    SC.render.resolution_x, SC.render.resolution_y = res
    SC.render.resolution_percentage = 100
    SC.cycles.samples = samples
    cam.location = loc
    if ortho is not None:
        cam_d.type = "ORTHO"
        cam_d.ortho_scale = ortho
        cam.rotation_euler = rot_or_target
    else:
        cam_d.type = "PERSP"
        cam_d.lens = lens
        look_at(cam, rot_or_target)
    SC.render.filepath = os.path.join(RENDERS, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDER_OK:", SC.render.filepath)


if STAGE == "check":
    for ob in bpy.data.objects:
        if ob.type == "MESH":
            ws = [ob.matrix_world @ v.co for v in ob.data.vertices]
            if ws:
                zmin = min(v.z for v in ws); zmax = max(v.z for v in ws)
                ymin = min(v.y for v in ws); ymax = max(v.y for v in ws)
                xmin = min(v.x for v in ws); xmax = max(v.x for v in ws)
                print("BBOX %-18s x[%.2f,%.2f] y[%.2f,%.2f] z[%.2f,%.2f]" % (
                    ob.name, xmin, xmax, ymin, ymax, zmin, zmax))
                low = [v for v in ws if v.z < -0.01]
                if low:
                    print("   LOW VERTS:", len(low),
                          "e.g.", [(round(v.x, 2), round(v.y, 2), round(v.z, 2)) for v in low[:6]])
if STAGE == "check":
    pass
elif STAGE == "preview":
    shoot("preview_hero", (5.9, 6.8, 3.0), (0.0, 0, 0.80), ortho=None, res=(900, 680), samples=20, lens=56)
    shoot("preview_front", (9, 0, 1.00), (math.pi / 2, 0, math.pi / 2), ortho=2.35,
          res=(680, 700), samples=16)
    shoot("preview_rear", (-9, 0, 1.00), (math.pi / 2, 0, -math.pi / 2), ortho=2.35,
          res=(680, 700), samples=16)
else:
    # save + export first (so a render problem never loses the asset)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "fiat125p_kombi.blend"))
    # select only vehicle hierarchy for glb
    for o in bpy.data.objects:
        o.select_set(False)

    def sel_tree(o):
        o.select_set(True)
        for c in o.children:
            sel_tree(c)
    sel_tree(root)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(HERE, "fiat125p_kombi.glb"),
        export_format="GLB", use_selection=True, export_apply=True,
        export_cameras=False, export_lights=False, export_yup=True,
        export_materials="EXPORT",
    )
    print("GLB_OK")
    S = 40
    shoot("front", (9, 0, 1.01), (math.pi / 2, 0, math.pi / 2), ortho=2.45, res=(620, 760), samples=S)
    shoot("side", (0, 9, 1.02), (math.pi / 2, 0, math.pi), ortho=2.18, res=(1300, 600), samples=S)
    shoot("rear", (-9, 0, 1.01), (math.pi / 2, 0, -math.pi / 2), ortho=2.45, res=(620, 760), samples=S)
    shoot("top", (0, 0, 9), (0, 0, 0), ortho=2.30, res=(1300, 640), samples=S)
    shoot("hero", (6.0, 6.9, 3.05), (0.0, 0, 0.80), ortho=None, res=(1200, 900), samples=56, lens=56)

print("SCRIPT_OK")
