import bpy, math, mathutils, os

NEW = '/Users/tomek-mac/Downloads/fiat_125p/scene.gltf'
OLD = '/Users/tomek-mac/Developer/nocna-poczta/public/models/fiat125p_kombi.glb'
OUT = '/Users/tomek-mac/Developer/nocna-poczta/public/models/fiat125p_scene.glb'

def world_bbox(objs):
    mn = mathutils.Vector((1e9, 1e9, 1e9)); mx = mathutils.Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != 'MESH': continue
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            for i in range(3):
                mn[i] = min(mn[i], w[i]); mx[i] = max(mx[i], w[i])
    return mn, mx

# ---- import old model, keep only wheels ----
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=OLD)
old_objs = list(bpy.context.scene.objects)
wheels = [o for o in old_objs if o.name.startswith('wheel_') and not o.name.endswith('_mesh') and o.name != 'wheel_wells']
wheel_meshes = [o for o in old_objs if o.name.endswith('_mesh') and o.name.startswith('wheel_')]
keep = set(wheels) | set(wheel_meshes)
for o in old_objs:
    if o not in keep:
        bpy.data.objects.remove(o, do_unlink=True)
print('KEPT wheels', [o.name for o in bpy.context.scene.objects])

# ---- import new model ----
before = set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=NEW)
new_objs = [o for o in bpy.context.scene.objects if o not in before and o.type == 'MESH']
new_roots = [o for o in bpy.context.scene.objects if o not in before and o.parent is None]
mn, mx = world_bbox(new_objs)
new_len = mx.x - mn.x
scale = 4.26 / new_len
print('NEW bbox before', [round(v,4) for v in mn], [round(v,4) for v in mx], 'len', round(new_len,4), 'scale', round(scale,6))

# ---- transform new model: center X/Y, put bottom at z=0, scale ----
root = bpy.data.objects.new('fiat125p_root', None)
bpy.context.collection.objects.link(root)
for o in new_roots:
    if o.parent is None:
        o.parent = root
# apply scale on root and set position
root.scale = (scale, scale, scale)
root.location = (-((mn.x + mx.x) / 2) * scale, -((mn.y + mx.y) / 2) * scale, -mn.z * scale)
bpy.context.view_layer.update()
mn2, mx2 = world_bbox([o for o in new_objs])
print('NEW bbox after', [round(v,4) for v in mn2], [round(v,4) for v in mx2], 'size', [round(mx2[i]-mn2[i],4) for i in range(3)])

# ---- parent old wheels to new root, keep their world transforms ----
for w in wheels:
    if w.parent is None:
        w.parent = root
        w.matrix_parent_inverse = root.matrix_world.inverted()
bpy.context.view_layer.update()
print('WHEELS world', [(o.name, [round(v,3) for v in o.matrix_world.translation]) for o in wheels])

# ---- export ----
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True,
                          export_apply=True, export_cameras=False, export_lights=False,
                          export_animations=False, export_yup=True)
print('OUT', OUT, os.path.getsize(OUT))
print('SCRIPT_OK')
