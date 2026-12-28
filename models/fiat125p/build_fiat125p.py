"""
Fiat 125p Kombi "NOCNA POCZTA" — procedural mid/high-poly build for Blender 5.x (headless).

Built strictly from WYMIARY-PROMPT.md: every position is given in spec millimetres
(X=0 at the front bumper face, +X toward the rear; Z=0 ground; Y=0 centreline, +Y = left)
and converted to Blender metres (nose +X) by SX()/M()/P().

Run:
  Blender --background --python build_fiat125p.py -- --stage check
  Blender --background --python build_fiat125p.py -- --stage preview
  Blender --background --python build_fiat125p.py -- --stage final
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "tex")
RENDERS = os.path.join(HERE, "renders")
os.makedirs(RENDERS, exist_ok=True)

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
STAGE = "preview"
for i, a in enumerate(ARGV):
    if a == "--stage" and i + 1 < len(ARGV):
        STAGE = ARGV[i + 1]

# ================================================================ spec coordinates (mm) -> Blender (m)
CX = 2117.0  # script x = (CX - X) / 1000  (spec X grows toward the rear, script x toward the nose)


def SX(X_mm):
    return (CX - X_mm) / 1000.0


def M(mm):
    return mm / 1000.0


def P(X, Y=0.0, Z=0.0):
    return Vector((SX(X), M(Y), M(Z)))


# ---- key dimensions from the prompt (mm)
L_TOTAL = 4234.0
NOSE_X, TAIL_X = 28.0, 4206.0
HALF_W = 797.0  # + fender flare 15 mm -> max width 1630 mm at the rear arches
SILL_Z, UNDER_Z = 260.0, 170.0
BELT_Z, SHOULDER_Z = 967.0, 985.0
HOOD_NOSE_Z, HOOD_COWL_Z = 800.0, 945.0
COWL_X, ROOF_FRONT_X, ROOF_REAR_X = 1420.0, 1920.0, 3950.0
ROOF_Z = 1450.0
GLASS_BOT_Z, GLASS_BOT_X = 1020.0, 4170.0
GH_ZB = 920.0
AX_F_X, AX_R_X = 670.0, 3176.0
TRACK_F, TRACK_R = 649.0, 638.0
WHEEL_R = 0.300
ARCH_R = 375.0
ARCH_TOP_Z = 675.0
WIN_TOP_Z = 1385.0


def rad(d):
    return d * math.pi / 180.0


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def smooth(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


# ================================================================ materials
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
    try:
        mat.surface_render_method = "BLENDED" if (blend or alpha < 1.0) else "DITHERED"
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
make_mat("lens_red", (0.38, 0.008, 0.006), rough=0.42, metal=0.0,
         emission=(1.0, 0.03, 0.01), emit_str=0.16)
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
    """Box (optionally bevelled); material is re-applied to every face touched by the bevel."""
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


def tube(bm, path, radius, z=0.0, segments=10, closed_path=False, mat_index=0, recalc=True):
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
    d = B - A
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
        faces.append(bm.faces.new((r0[k], r0[(k + 1) % seg], r1[(k + 1) % seg], r1[k])))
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


def super_path(cx, cy, hx, hy, N=48, p=0.30):
    pts = []
    for k in range(N):
        a = 2 * math.pi * k / N
        c, s = math.cos(a), math.sin(a)
        pts.append((cx + hx * math.copysign(abs(c) ** p, c), cy + hy * math.copysign(abs(s) ** p, s)))
    return pts


# ================================================================ body profile functions (spec mm)
def hw_at(X):
    return HALF_W - 34.0 * smooth(0.0, 1.0, (1500.0 - X) / (1500.0 - NOSE_X)) \
        - 26.0 * smooth(0.0, 1.0, (X - 3900.0) / (TAIL_X - 3900.0))


def arch_bump(X):
    """1 over the wheel arch centre, 0 beyond 620 mm from the axle (fender flare / arch lip)."""
    b = 0.0
    for wx in (AX_F_X, AX_R_X):
        dx = abs(X - wx)
        if dx < 620.0:
            b = max(b, 0.5 + 0.5 * math.cos(math.pi * dx / 620.0))
    return b


def side_y_mm(X, z_mm):
    """Half width (mm) of the lower body side at height z: tucked sill -> barrel -> crease -> shoulder."""
    hw = hw_at(X)
    z = z_mm / 1000.0
    if z <= 0.26:
        f = 0.964
    elif z < 0.60:
        f = 0.964 + 0.036 * smooth(0.26, 0.60, z)
    elif z < 0.855:
        f = 1.002 + 0.002 * math.sin(math.pi * (z - 0.60) / 0.255)
    elif z < 0.875:
        f = 1.002 - 0.006 * smooth(0.855, 0.875, z)
    else:
        f = 0.996
    return hw * f + 15.0 * arch_bump(X)


def top_at(X):
    if X < COWL_X:
        t = (COWL_X - X) / (COWL_X - NOSE_X)
        return HOOD_NOSE_Z + (HOOD_COWL_Z - HOOD_NOSE_Z) * (1.0 - t ** 1.15)
    if X < 1560.0:
        return HOOD_COWL_Z + (SHOULDER_Z - HOOD_COWL_Z) * smooth(COWL_X, 1560.0, X)
    return SHOULDER_Z


def bot_at(X):
    z = SILL_Z
    for wx in (AX_F_X, AX_R_X):
        dx = (X - wx) / ARCH_R
        if abs(dx) < 1.0:
            z = max(z, SILL_Z + (ARCH_TOP_Z - SILL_Z) * math.sqrt(1.0 - dx * dx))
    return z


def body_y(X, z_mm):
    """Half width (mm) of the lower body side at height z -- same function as lower_ring()."""
    return side_y_mm(X, z_mm)


SIDE_Z = [0.34, 0.43, 0.52, 0.60, 0.68, 0.76, 0.82, 0.855, 0.875]


def lower_ring(X):
    zt = top_at(X)
    zb = bot_at(X)
    ab = arch_bump(X)
    r_sh = min(58.0, 0.42 * (zt - zb))
    r_bt = 32.0 + 22.0 * ab          # rolled arch lip over the wheels
    z1 = zt - r_sh
    pts = []
    yb = side_y_mm(X, zb) - r_bt
    for k in range(5):               # floor
        t = k / 4.0
        pts.append((t * yb, zb))
    for k in range(1, 4):            # sill / arch lip rounding
        a = (k / 3.0) * (math.pi / 2)
        pts.append((yb + r_bt * math.sin(a), zb + r_bt * (1 - math.cos(a))))
    z0s = zb + r_bt                  # start of the side rows (sill or arch lip), mm
    n_side = 11
    zs = [z0s + (z1 - z0s) * k / n_side for k in range(1, n_side + 1)]
    for k in range(len(zs) - 1):     # snap two rows around the crease (z=855-875 mm)
        if zs[k] < 870.0 <= zs[k + 1]:
            zs[k] = min(zs[k], 850.0)
            zs[k + 1] = max(zs[k + 1], 884.0)
            break
    for z_abs in zs:
        pts.append((side_y_mm(X, z_abs), z_abs))
    y0 = side_y_mm(X, z1)
    for k in range(1, 4):            # shoulder rounding
        a = (k / 3.0) * (math.pi / 2)
        pts.append((y0 - r_sh + r_sh * math.cos(a), z1 + r_sh * math.sin(a)))
    y1 = y0 - r_sh
    y_edge = 0.72 * y1               # hood / fender shut line

    def crown(y):
        return 16.0 * (1.0 - (y / y1) ** 2) if y1 > 1e-6 else 0.0

    top_rows = [
        (y1, 0.0), (0.86 * y1, -6.0), (y_edge + 5.0, -12.0),
        (y_edge - 5.0, 2.0), (0.72 * y_edge, 3.0), (0.45 * y_edge, 3.0),
        (0.20 * y_edge, 3.0), (0.0, 3.0),
    ]
    for (y, dz) in top_rows:
        pts.append((y, zt + crown(max(y, 0.0)) + dz))
    ring = pts + [(-y, z) for (y, z) in reversed(pts[1:-1])]
    return [(M(y), M(z)) for (y, z) in ring]


def gh_zt(X):
    if X <= COWL_X:
        return 955.0
    if X < ROOF_FRONT_X:
        t = (X - COWL_X) / (ROOF_FRONT_X - COWL_X)
        return 955.0 + (1440.0 - 955.0) * (t ** 0.92)
    if X <= ROOF_REAR_X:
        t = (X - ROOF_FRONT_X) / (ROOF_REAR_X - ROOF_FRONT_X)
        return ROOF_Z + 10.0 * math.sin(math.pi * t)   # longitudinal roof arch
    t = (X - ROOF_REAR_X) / (GLASS_BOT_X - ROOF_REAR_X)
    return ROOF_Z + (GLASS_BOT_Z - ROOF_Z) * t


def gh_wt(X):
    hf = clamp((gh_zt(X) - 955.0) / (1440.0 - 955.0))
    return 790.0 - 90.0 * hf


def gh_rsh(X):
    return min(60.0, 0.45 * (gh_zt(X) - GH_ZB))


def gh_ring(X):
    zb = GH_ZB
    zt = gh_zt(X)
    wb = 790.0
    wt = gh_wt(X)
    r_sh = gh_rsh(X)
    pts = []
    for k in range(4):
        t = k / 3.0
        pts.append((wb * t * 0.5, zb))
    pts.append((wb, zb))
    n_side = 11
    z0, z1 = zb, zt - r_sh
    for k in range(1, n_side + 1):
        t = k / n_side
        z = z0 + (z1 - z0) * t
        y = wb + (wt - wb) * (t ** 1.30) + 4.0 * math.sin(math.pi * t)  # curved tumblehome
        pts.append((y, z))
    for k in range(1, 4):
        a = (k / 3.0) * (math.pi / 2)
        pts.append((wt - r_sh + r_sh * math.cos(a), z1 + r_sh * math.sin(a)))
    y1 = wt - r_sh
    n_top = 7
    cf = 1.0 - smooth(3900.0, 3990.0, X)  # roof crown, flat tailgate glass
    for k in range(1, n_top + 1):
        t = k / n_top
        y = y1 * (1 - t)
        crown = 12.0 * cf * (1 - (y / y1) ** 2) if y1 > 1e-6 else 0.0
        pts.append((y, zt + crown))
    ring = pts + [(-y, z) for (y, z) in reversed(pts[1:-1])]
    return [(M(y), M(z)) for (y, z) in ring]


def loft(bm, xs_scr, ring_fn_mm):
    rings = []
    for xs in xs_scr:
        X = CX - xs * 1000.0
        rings.append([bm.verts.new((xs, y, z)) for (y, z) in ring_fn_mm(X)])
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
n_st = int(round((TAIL_X - NOSE_X) / 35.0))
xs_scr = [SX(TAIL_X - (TAIL_X - NOSE_X) * i / n_st) for i in range(n_st + 1)]
rings, grid = loft(bm, xs_scr, lower_ring)
bm.faces.new(list(reversed(rings[0])))
bm.faces.new(rings[-1])
body_ob = add_bm_obj(bm, "body_shell", [MATS["paint"]], parent=body_chassis,
                     uv_scale=0.55, recalc=True, smooth_angle=44)
print("BODY verts:", len(body_ob.data.vertices), "polys:", len(body_ob.data.polygons))

# ================================================================ 2. greenhouse (cabin + tailgate glass)
bm = bmesh.new()
GH_N = int(round((GLASS_BOT_X - COWL_X) / 30.0))
gh_scr = [SX(COWL_X + (GLASS_BOT_X - COWL_X) * i / GH_N) for i in range(GH_N + 1)]
rings, grid = loft(bm, gh_scr, gh_ring)
bm.faces.new(list(reversed(rings[0])))
bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.normal_update()
for f in bm.faces:
    f.material_index = 0  # paint; 1 = glass, 2 = seal

windshield = []
for f in bm.faces:
    c = f.calc_center_median()
    n = f.normal
    Xc = CX - c.x * 1000.0
    zc = c.z * 1000.0
    if n.z > 0.35 and 1425.0 <= Xc <= 1918.0 and zc > 965.0 and \
            abs(c.y) * 1000.0 < gh_wt(Xc) - gh_rsh(Xc) - 75.0:
        windshield.append(f)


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


print("window faces: windshield", len(windshield))
recess(bm, windshield, 0.014, 1, 2, 0.022)

GH_MATS = [MATS["paint"], MATS["glass"], MATS["black"]]
gh_ob = add_bm_obj(bm, "greenhouse", GH_MATS, parent=body_chassis, uv_scale=0.55,
                   recalc=False, smooth_angle=40)
print("GH verts:", len(gh_ob.data.vertices), "polys:", len(gh_ob.data.polygons))

# ================================================================ 2b. glazing (side windows + tailgate glass)
# The greenhouse side wall is a ruled surface y(z) independent of X (tumblehome 90 mm over 465 mm),
# so each window is a clean strip of quads following that surface: black rubber frame + glass on top.


def gh_side_y_mm(z_mm):
    t = clamp((z_mm - GH_ZB) / 465.0)
    return 790.0 + (700.0 - 790.0) * (t ** 1.30) + 4.0 * math.sin(math.pi * t)


def win_strip(bm, side, z0, z1, xl0, xr0, xl1, xr1, off_m, mat_index, nz=3, nx=4):
    rows, cols = nz + 1, nx + 1
    verts = []
    for iz in range(rows):
        tz = iz / nz
        z = z0 + (z1 - z0) * tz
        xl = xl0 + (xl1 - xl0) * tz
        xr = xr0 + (xr1 - xr0) * tz
        y_mm = gh_side_y_mm(z) + off_m * 1000.0
        row = []
        for ix in range(cols):
            tx = ix / nx
            X = xl + (xr - xl) * tx
            row.append(bm.verts.new(P(X, side * y_mm, z)))
        verts.append(row)
    faces = []
    for iz in range(nz):
        for ix in range(nx):
            f = bm.faces.new((verts[iz][ix], verts[iz][ix + 1], verts[iz + 1][ix + 1], verts[iz + 1][ix]))
            f.material_index = mat_index
            f.smooth = True
            faces.append(f)
    for f in faces:
        f.normal_update()
        if f.normal.y * side < 0:
            bmesh.ops.reverse_faces(bm, faces=[f])
    return faces


bm = bmesh.new()
G_M = ["glass", "black"]
GI = {n: i for i, n in enumerate(G_M)}
SIDE_WINDOWS = [
    # (xl_bottom, xr_bottom, xl_top, xr_top)
    (1650.0, 2260.0, 1915.0, 2260.0),   # front door
    (2350.0, 2940.0, 2350.0, 2940.0),   # rear door
    (3100.0, 3850.0, 3100.0, 3800.0),   # cargo
]
for side in (1, -1):
    for (xlb, xrb, xlt, xrt) in SIDE_WINDOWS:
        win_strip(bm, side, BELT_Z - 22.0, WIN_TOP_Z + 22.0, xlb - 22.0, xrb + 22.0,
                  xlt - 22.0, xrt + 22.0, 0.005, GI["black"])
        win_strip(bm, side, BELT_Z + 4.0, WIN_TOP_Z - 4.0, xlb + 4.0, xrb - 4.0,
                  xlt + 4.0, xrt - 4.0, 0.009, GI["glass"])

# tailgate glass on the rear plane (X 3950/Z1450 -> X 4170/Z1020)
TG_N = Vector((-0.890, 0.0, 0.455)).normalized()


def tail_x(z_mm):
    return 3950.0 + 220.0 * (1450.0 - z_mm) / 430.0


def tail_strip(bm, z0, z1, y_half, off_m, mat_index, nz=3, nx=4):
    rows, cols = nz + 1, nx + 1
    verts = []
    for iz in range(rows):
        tz = iz / nz
        z = z0 + (z1 - z0) * tz
        x = SX(tail_x(z))
        row = []
        for ix in range(cols):
            tx = ix / nx
            y = (-y_half + 2.0 * y_half * tx) / 1000.0
            row.append(bm.verts.new(Vector((x, y, z / 1000.0)) + TG_N * off_m))
        verts.append(row)
    faces = []
    for iz in range(nz):
        for ix in range(nx):
            f = bm.faces.new((verts[iz][ix], verts[iz][ix + 1], verts[iz + 1][ix + 1], verts[iz + 1][ix]))
            f.material_index = mat_index
            f.smooth = True
            faces.append(f)
    for f in faces:
        f.normal_update()
        if f.normal.dot(TG_N) < 0:
            bmesh.ops.reverse_faces(bm, faces=[f])
    return faces


tail_strip(bm, 1005.0, 1430.0, 570.0, 0.005, GI["black"])
tail_strip(bm, 1032.0, 1403.0, 544.0, 0.009, GI["glass"])

glazing_ob = add_bm_obj(bm, "glazing", [MATS[n] for n in G_M], parent=body_chassis,
                        box_uv=False, recalc=False, smooth_angle=60)
print("GLAZING verts:", len(glazing_ob.data.vertices), "polys:", len(glazing_ob.data.polygons))

# ================================================================ 3. wheel wells
bm = bmesh.new()
for wxc in (AX_F_X, AX_R_X):
    wx = SX(wxc)
    for side in (1, -1):
        y_in, y_out = side * 0.430, side * 0.800
        R = 0.355
        segs = 14
        ring_in, ring_out = [], []
        for k in range(segs + 1):
            a = math.pi * (0.03 + 0.94 * k / segs)
            px = wx + R * math.cos(a)
            pz = WHEEL_R + R * math.sin(a)
            ring_in.append(bm.verts.new((px, y_in, pz)))
            ring_out.append(bm.verts.new((px, y_out, pz)))
        for k in range(segs):
            f = bm.faces.new((ring_in[k], ring_out[k], ring_out[k + 1], ring_in[k + 1]))
            f.material_index = 0
        c = bm.verts.new((wx, y_in, WHEEL_R))
        for k in range(segs):
            f = bm.faces.new((c, ring_in[k + 1], ring_in[k]))
            f.material_index = 0
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
wells_ob = add_bm_obj(bm, "wheel_wells", [MATS["interior"]], parent=body_chassis,
                      box_uv=False, smooth_angle=60)

# ================================================================ 4. details (multi-material)
D_M = ["chrome", "black", "interior", "lens_white", "lens_amber", "lens_red",
       "lens_rev", "mirror", "badge_red", "steel", "rack"]
DI = {n: i for i, n in enumerate(D_M)}
bm = bmesh.new()


def db_box(center, size, mat, yaw=0.0, bevel=0.0, segs=2):
    obox(bm, center, size, mat_index=DI[mat], yaw=yaw, bevel=bevel, segs=segs)


def db_quad(center, u, v, w, h, mat):
    return quad(bm, center, u, v, w, h, mat_index=DI[mat])


def body_strip(side, Xc, half_w_mm, z0, z1, y_off_mm, mat_index, nz=8):
    """Thin vertical strip (door seam) following the side surface y(z)."""
    verts = []
    for iz in range(nz + 1):
        z = z0 + (z1 - z0) * iz / nz
        y = body_y(Xc, z) + y_off_mm
        verts.append([bm.verts.new(P(Xc - half_w_mm, side * y, z)),
                      bm.verts.new(P(Xc + half_w_mm, side * y, z))])
    faces = []
    for iz in range(nz):
        f = bm.faces.new((verts[iz][0], verts[iz][1], verts[iz + 1][1], verts[iz + 1][0]))
        f.material_index = mat_index
        f.smooth = True
        faces.append(f)
    for f in faces:
        f.normal_update()
        if f.normal.y * side < 0:
            bmesh.ops.reverse_faces(bm, faces=[f])


# ---- underbody slab (ground clearance 170, dark)
obox(bm, P(2200, 0, 216), (3.700, 1.380, 0.092), mat_index=DI["interior"])

# ---- FRONT: grille, lamps, indicators, badge
db_box(P(38, 0, 640), (0.020, 1.020, 0.205), "black", bevel=0.014)
for z in (588, 636, 684, 732):
    db_box(P(48, 0, z), (0.008, 0.960, 0.010), "steel", bevel=0.004, segs=1)
db_box(P(52, 0, 655), (0.010, 0.065, 0.080), "badge_red", bevel=0.006, segs=1)
db_box(P(47, 0, 655), (0.006, 0.086, 0.100), "chrome", bevel=0.008, segs=1)

for side in (1, -1):
    for (ly, lr) in ((420.0, 0.085), (262.0, 0.073)):
        y = M(side * ly)
        prof = [(0.010 + 0.008 * math.cos(2 * math.pi * k / 8),
                 lr + 0.005 + 0.008 * math.sin(2 * math.pi * k / 8)) for k in range(8)]
        lathe(bm, prof, 28, origin=(SX(33), y, 0.640), axis="X", closed=True,
              mat_index=DI["chrome"])
        dome = [(0.0, lr * 0.88), (0.005, lr * 0.86), (0.009, lr * 0.78),
                (0.012, lr * 0.60), (0.014, lr * 0.34), (0.015, 0.0)]
        lathe(bm, dome, 24, origin=(SX(34), y, 0.640), axis="X", closed=False,
              mat_index=DI["lens_white"])
    db_box(P(42, side * 590, 600), (0.018, 0.130, 0.090), "chrome", bevel=0.012, segs=1)
    db_box(P(37, side * 590, 600), (0.028, 0.105, 0.070), "lens_amber", bevel=0.010, segs=2)


# ---- bumpers (front face X=0, rear face X=4234)
def bumper_path(front=True):
    prof = [(790, 230), (740, 120), (660, 60), (520, 30), (300, 27), (0, 27), (-300, 27),
            (-520, 30), (-660, 60), (-740, 120), (-790, 230)]
    if front:
        return [(SX(X), M(Y)) for (Y, X) in prof]
    return [(SX(L_TOTAL - X), M(-Y)) for (Y, X) in prof]


for front in (True, False):
    path = bumper_path(front)
    sweep(bm, path, rrect(0.029, 0.045, n=12, power=0.40), z_center=0.470,
          mat_index=DI["chrome"])
    sweep(bm, path, rrect(0.008, 0.016, n=8, power=0.6), z_center=0.470,
          mat_index=DI["black"], out_offset=0.026)
for px in (12, 4222):
    for side in (1, -1):
        db_box(P(px, side * 360, 520), (0.050, 0.048, 0.190), "chrome",
               bevel=0.018, segs=2)

# ---- REAR: tail lights, handle, fuel cap, exhaust, wiper
for side in (1, -1):
    db_box(P(4212, side * 655, 725), (0.030, 0.110, 0.270), "chrome", bevel=0.014)
    db_box(P(4231, side * 655, 830), (0.012, 0.085, 0.060), "lens_amber", bevel=0.006, segs=1)
    db_box(P(4231, side * 655, 737), (0.012, 0.085, 0.125), "lens_red", bevel=0.006, segs=1)
    db_box(P(4231, side * 655, 612), (0.012, 0.085, 0.050), "lens_rev", bevel=0.006, segs=1)

db_box(P(4213, 0, 885), (0.022, 0.320, 0.026), "chrome", bevel=0.010, segs=1)
db_box(P(4200, 0, 981), (0.020, 1.420, 0.010), "black", segs=1)
lathe(bm, [(0.0, 0.044), (-0.016, 0.044), (-0.020, 0.036), (-0.022, 0.0)], 20,
      origin=(SX(TAIL_X), M(-455), 0.615), axis="X", closed=False,
      mat_index=DI["chrome"])
cyl(bm, P(4150, -380, 290), P(4245, -380, 290), 0.023, seg=12, mat_index=DI["steel"])
db_box(P(4166, 60, 1045), (0.012, 0.360, 0.016), "black", segs=1)
db_box(P(4160, 230, 1050), (0.014, 0.060, 0.040), "black", bevel=0.006, segs=1)

# ---- SIDE trim, seams, handles
for side in (1, -1):
    s = side
    Xs = list(range(1060, 3981, 80))
    order = list(reversed(Xs)) if side > 0 else Xs
    path = [(SX(X), s * (M(body_y(X, 935.0)) + 0.004)) for X in order]
    sweep(bm, path, rrect(0.007, 0.013, n=8, power=0.5), z_center=0.935,
          mat_index=DI["chrome"])
    Xs2 = list(range(1690, 2791, 80))
    order2 = list(reversed(Xs2)) if side > 0 else Xs2
    path2 = [(SX(X), s * (M(body_y(X, 530.0)) + 0.004)) for X in order2]
    sweep(bm, path2, rrect(0.006, 0.014, n=8, power=0.5), z_center=0.530,
          mat_index=DI["black"])
    for (sx, zb) in ((1600.0, 260.0), (2300.0, 260.0), (3010.0, 640.0)):
        w = 22.0 if sx == 2300.0 else 9.0
        body_strip(s, sx, w / 2.0, zb, SHOULDER_Z, 2.0, DI["black"], nz=6)
    for hx in (2190.0, 2910.0):
        hy = body_y(hx, 880.0) + 13.0
        db_box(P(hx, s * hy, 880), (0.130, 0.030, 0.030), "chrome", bevel=0.012, segs=1)
        db_box(P(hx + 40, s * (hy + 7.0), 880), (0.052, 0.014, 0.016), "chrome", bevel=0.005, segs=1)

# ---- roof gutters
for s in (1, -1):
    db_box(P(2940, s * 648, 1436), (2.020, 0.016, 0.018), "rack", bevel=0.004, segs=1)

# ---- hood vents (2 x 5 slots)
for side in (1, -1):
    for i in range(5):
        Xv = 1063.0 + 52.0 * i
        zv = top_at(Xv) + 12.0 - 4.0
        db_box(P(Xv, side * 235, zv), (0.026, 0.300, 0.012), "black", bevel=0.004, segs=1)

# ---- wipers (lie on the windshield plane)
ws_dir = Vector((-0.5, 0, 0.485)).normalized()  # up the glass
ws_n = Vector((0.485, 0, 0.5)).normalized()     # outward normal


def glass_panel_box(center, along, length, thick, height, mat):
    a = Vector(along).normalized()
    n = ws_n
    z = a.cross(n).normalized()
    Mx = Matrix((a, n, z)).transposed().to_4x4()
    Mx.translation = Vector(center)
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=Mx @ Matrix.Diagonal((length, thick, height, 1.0)))
    fs = set()
    for v in ret["verts"]:
        for f in v.link_faces:
            fs.add(f)
    for f in fs:
        f.material_index = DI[mat]


blade_dir = Vector((-0.20, -1.0, 0.0)).normalized()
for (by, piv_y) in ((140.0, 330.0), (-160.0, 30.0)):
    glass_panel_box(P(1455, by, 989) + ws_n * 0.012, (blade_dir.x, blade_dir.y, 0),
                    0.360, 0.012, 0.014, "black")
    glass_panel_box(P(1455, piv_y, 989) + ws_n * 0.012, (blade_dir.x, blade_dir.y, 0),
                    0.050, 0.016, 0.028, "black")

# ---- antenna (left front wing)
cyl(bm, P(980, 715, 905), P(930, 730, 1350), 0.0038, seg=6, mat_index=DI["black"])
cyl(bm, P(981, 714, 900), P(975, 716, 940), 0.012, seg=8, mat_index=DI["chrome"])

# ---- driver mirror (left, total width with mirrors 1685)
cyl(bm, P(1620, 790, 965), P(1660, 812, 1005), 0.010, seg=8, mat_index=DI["black"])
db_box(P(1680, 826, 1030), (0.050, 0.034, 0.105), "chrome", bevel=0.014, segs=2)
db_quad(P(1654, 826, 1030), (0, -1, 0), (0, 0, 1), 0.026, 0.062, "mirror")

details_ob = add_bm_obj(bm, "details", [MATS[n] for n in D_M], parent=body_chassis,
                        box_uv=False, smooth_angle=42)
print("DETAILS verts:", len(details_ob.data.vertices), "polys:", len(details_ob.data.polygons))

# ================================================================ 5. plates + door decals
bm = bmesh.new()
f1 = quad(bm, P(-10, 0, 470), (0, 1, 0), (0, 0, 1), 0.42, 0.11, 0)     # front (+X)
f2 = quad(bm, P(4244, 0, 700), (0, -1, 0), (0, 0, 1), 0.42, 0.11, 0)   # rear (-X)
plates_ob = add_bm_obj(bm, "plates", [MATS["plate"]], parent=body_chassis,
                       box_uv=False, recalc=False, smooth=False,
                       face_uvs=[(f1, [(0, 0), (1, 0), (1, 1), (0, 1)]),
                                 (f2, [(0, 0), (1, 0), (1, 1), (0, 1)])])

bm = bmesh.new()
dcal_y = body_y(1930.0, 740.0) + 3.0
f3 = quad(bm, P(1930, dcal_y, 740), (-1, 0, 0), (0, 0, 1), 0.30, 0.30, 0)    # left (+Y)
f4 = quad(bm, P(1930, -dcal_y, 740), (1, 0, 0), (0, 0, 1), 0.30, 0.30, 0)   # right (-Y)
decals_ob = add_bm_obj(bm, "door_decals", [MATS["decal"]], parent=body_chassis,
                       box_uv=False, recalc=False, smooth=False,
                       face_uvs=[(f3, [(0, 0), (1, 0), (1, 1), (0, 1)]),
                                 (f4, [(0, 0), (1, 0), (1, 1), (0, 1)])])

# ================================================================ 6. wheels (Ø 600, 165 wide, 13" rim)
TIRE_PROFILE = [
    (-0.076, 0.165), (-0.083, 0.195), (-0.085, 0.228), (-0.081, 0.258), (-0.068, 0.280),
    (-0.046, 0.294), (-0.022, 0.2995), (-0.015, 0.2995), (-0.013, 0.293), (-0.007, 0.293),
    (-0.005, 0.2995), (0.005, 0.2995), (0.007, 0.293), (0.013, 0.293), (0.015, 0.2995),
    (0.022, 0.2995), (0.046, 0.294), (0.068, 0.280), (0.081, 0.258), (0.085, 0.228),
    (0.083, 0.195), (0.076, 0.165),
]
RIM_PROFILE = [(-0.072, 0.0), (-0.072, 0.165), (-0.050, 0.167), (0.054, 0.167),
               (0.068, 0.157), (0.056, 0.143), (0.037, 0.127), (0.028, 0.100),
               (0.026, 0.050), (0.026, 0.0)]
RING_PROFILE = [(0.066 + 0.011 * math.cos(2 * math.pi * k / 8),
                 0.153 + 0.011 * math.sin(2 * math.pi * k / 8)) for k in range(8)]
CAP_PROFILE = [(0.036, 0.0), (0.036, 0.118), (0.070, 0.118), (0.069, 0.110),
               (0.080, 0.098), (0.090, 0.076), (0.095, 0.050), (0.097, 0.024),
               (0.097, 0.0)]
W_M = ["rubber", "steel", "chrome"]


def build_wheel(name, parent, flip):
    bm = bmesh.new()
    lathe(bm, TIRE_PROFILE, 48, closed=True, mat_index=0)
    lathe(bm, RIM_PROFILE, 36, closed=True, mat_index=1)
    lathe(bm, RING_PROFILE, 36, closed=True, mat_index=2)
    lathe(bm, CAP_PROFILE, 32, closed=True, mat_index=2)
    ob = add_bm_obj(bm, name, [MATS[m] for m in W_M], parent=parent, box_uv=False,
                    smooth_angle=50)
    if flip:
        ob.rotation_euler = (0, 0, math.pi)
    return ob


for (wname, ax, tr) in (("wheel_front_L", AX_F_X, TRACK_F), ("wheel_front_R", AX_F_X, -TRACK_F),
                        ("wheel_rear_L", AX_R_X, TRACK_R), ("wheel_rear_R", AX_R_X, -TRACK_R)):
    emp = add_empty(wname, loc=(SX(ax), M(tr), WHEEL_R), parent=root)
    build_wheel(wname + "_mesh", emp, flip=(tr < 0))

# ================================================================ 7. roof rack + spotlights
rack = add_empty("roof_rack", parent=root)
bm = bmesh.new()
RACK_M = ["rack", "lens_white"]

tube(bm, super_path(SX(2875), 0.0, 0.725, 0.470), 0.014, z=1.540, segments=10,
     closed_path=True, mat_index=0)
for s in (1, -1):
    tube(bm, [(SX(2170), s * 0.400), (SX(3580), s * 0.400)], 0.011, z=1.540, segments=8,
         mat_index=0)
for bx in (2220.0, 2500.0, 2760.0, 3030.0, 3400.0):
    cyl(bm, P(bx, -470, 1540), P(bx, 470, 1540), 0.012, seg=10, mat_index=0)
for lx in (2200.0, 2760.0, 3360.0):
    for s in (1, -1):
        cyl(bm, P(lx, s * 472, 1455), P(lx, s * 472, 1535), 0.012, seg=8, mat_index=0)
for s in (1, -1):
    y = M(s * 420.0)
    cyl(bm, P(2200, s * 420, 1540), P(2190, s * 420, 1600), 0.009, seg=8, mat_index=0)
    lathe(bm, [(-0.020, 0.0), (-0.020, 0.042), (0.0, 0.060), (0.020, 0.065),
               (0.042, 0.065), (0.052, 0.058), (0.052, 0.0)], 24,
          origin=(SX(2200) + 0.010, y, 1.610), axis="X", closed=False, mat_index=0)
    lathe(bm, [(0.0, 0.056), (0.008, 0.053), (0.014, 0.044), (0.018, 0.024),
               (0.019, 0.0)], 20, origin=(SX(2200) + 0.062, y, 1.610), axis="X",
          closed=False, mat_index=1)
rack_ob = add_bm_obj(bm, "roof_rack_frame", [MATS[n] for n in RACK_M], parent=rack,
                     box_uv=False, smooth_angle=50)
print("RACK verts:", len(rack_ob.data.vertices), "polys:", len(rack_ob.data.polygons))

# ================================================================ 8. parcels (packages_group -> pkg_01..03)
packages_group = add_empty("packages_group", loc=(0, 0, 0), parent=rack)
PKG_M = ["cardboard", "string", "label"]
Z0 = 1560.0
# per package: (spec X of package origin, [boxes: (Xc, Yc, Zbot, dx, dy, dz, yaw_deg, label_face)])
PKGS = {
    "pkg_01": (2410.0, [
        (2405, -195, 1560, 380, 340, 270, 4, "+Y"),
        (2410, 190, 1560, 320, 350, 250, -5, "+X"),
        (2408, -5, 1830, 310, 290, 200, -8, "+Y"),
    ]),
    "pkg_02": (2835.0, [
        (2820, 170, 1560, 360, 380, 280, 5, "+Y"),
        (2840, -205, 1560, 300, 330, 270, -4, "+X"),
        (2835, 10, 1840, 310, 270, 200, 9, "+Y"),
    ]),
    "pkg_03": (3350.0, [
        (3340, -160, 1560, 380, 350, 275, -4, "+X"),
        (3355, 200, 1560, 300, 330, 250, 6, "+Y"),
        (3350, 30, 1835, 270, 250, 190, -10, "+Y"),
    ]),
}


def add_parcel(bm, cx, cy, cz_bot, w, d, h, yaw_deg, label_face, face_uvs):
    yaw = rad(yaw_deg)
    cz = cz_bot + h / 2
    obox(bm, (cx, cy, cz), (w, d, h), mat_index=0, yaw=yaw, bevel=0.010, segs=2)
    c, s = math.cos(yaw), math.sin(yaw)

    def R(lx, ly):
        return (cx + lx * c - ly * s, cy + lx * s + ly * c)

    px, py = R(0, -0.08 * d)
    obox(bm, (px, py, cz), (w * 1.012, 0.014, h * 1.012), mat_index=1, yaw=yaw)
    px, py = R(0.06 * w, 0)
    obox(bm, (px, py, cz), (0.014, d * 1.012, h * 1.012), mat_index=1, yaw=yaw)
    if label_face == "+Y":
        n = Vector((-s, c, 0))
        u = Vector((c, s, 0))
        cen = Vector((cx, cy, cz_bot + h * 0.52)) + n * (d / 2 + 0.003)
        f = quad(bm, cen, u, (0, 0, 1), min(0.13, w * 0.45), min(0.10, h * 0.42), mat_index=2)
        face_uvs.append((f, [(0, 0), (1, 0), (1, 1), (0, 1)]))
    elif label_face == "+X":
        n = Vector((c, s, 0))
        u = Vector((s, -c, 0))
        cen = Vector((cx, cy, cz_bot + h * 0.52)) + n * (w / 2 + 0.003)
        f = quad(bm, cen, u, (0, 0, 1), min(0.13, d * 0.45), min(0.10, h * 0.42), mat_index=2)
        face_uvs.append((f, [(0, 0), (1, 0), (1, 1), (0, 1)]))


for pname, (Xpkg, boxes) in PKGS.items():
    bm = bmesh.new()
    face_uvs = []
    for (Xc, Yc, Zb, dx, dy, dz, yaw, lf) in boxes:
        lx = (Xpkg - Xc) / 1000.0
        ly = Yc / 1000.0
        lz = (Zb - Z0) / 1000.0
        add_parcel(bm, lx, ly, lz, dx / 1000.0, dy / 1000.0, dz / 1000.0, yaw, lf, face_uvs)
    ob = add_bm_obj(bm, pname, [MATS[n] for n in PKG_M], parent=packages_group,
                    box_uv=True, uv_scale=1.6, face_uvs=face_uvs, smooth_angle=44)
    ob.location = P(Xpkg, 0, Z0)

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

# ================================================================ studio, lights, camera
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.002))
ground = bpy.context.active_object
ground.name = "studio_ground"
ground.data.materials.append(MATS["ground"])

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
                print("BBOX %-18s x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]" % (
                    ob.name, min(v.x for v in ws), max(v.x for v in ws),
                    min(v.y for v in ws), max(v.y for v in ws),
                    min(v.z for v in ws), max(v.z for v in ws)))
                low = [v for v in ws if v.z < -0.01]
                if low:
                    print("   LOW VERTS:", len(low),
                          [(round(v.x, 2), round(v.y, 2), round(v.z, 2)) for v in low[:6]])
elif STAGE == "preview":
    shoot("preview_hero", (6.1, 6.95, 3.05), (0.0, 0, 0.80), ortho=None, res=(900, 680),
          samples=20, lens=56)
    shoot("preview_front", (9, 0, 1.00), (math.pi / 2, 0, math.pi / 2), ortho=2.35,
          res=(680, 700), samples=16)
    shoot("preview_rear", (-9, 0, 1.00), (math.pi / 2, 0, -math.pi / 2), ortho=2.35,
          res=(680, 700), samples=16)
    shoot("preview_side", (0, 9, 1.00), (math.pi / 2, 0, math.pi), ortho=2.16,
          res=(1100, 520), samples=16)
else:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "fiat125p_kombi.blend"))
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
    shoot("front", (9, 0, 1.01), (math.pi / 2, 0, math.pi / 2), ortho=2.45,
          res=(620, 760), samples=S)
    shoot("side", (0, 9, 1.00), (math.pi / 2, 0, math.pi), ortho=2.16,
          res=(1300, 600), samples=S)
    shoot("rear", (-9, 0, 1.01), (math.pi / 2, 0, -math.pi / 2), ortho=2.45,
          res=(620, 760), samples=S)
    shoot("top", (0, 0, 9), (0, 0, 0), ortho=2.32, res=(1300, 640), samples=S)
    shoot("hero", (6.1, 6.95, 3.05), (0.0, 0, 0.80), ortho=None, res=(1200, 900),
          samples=56, lens=56)

print("SCRIPT_OK")
