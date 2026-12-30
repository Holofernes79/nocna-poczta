import bpy, sys, json

def bbox(objs):
    import mathutils
    mn = mathutils.Vector((1e9, 1e9, 1e9)); mx = mathutils.Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != 'MESH': continue
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            for i in range(3):
                mn[i] = min(mn[i], w[i]); mx[i] = max(mx[i], w[i])
    return [round(v, 4) for v in mn], [round(v, 4) for v in mx], [round(mx[i]-mn[i], 4) for i in range(3)]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/Users/tomek-mac/Downloads/fiat_125p/scene.gltf')
new_objs = list(bpy.context.scene.objects)
print('NEW objects', len(new_objs))
print('NEW roots', [(o.name, o.type, [round(x,3) for x in o.rotation_euler]) for o in new_objs if o.parent is None][:6])
print('NEW bbox', bbox(new_objs))
for o in new_objs:
    if o.type == 'MESH':
        print('NEW mesh', o.name, 'verts', len(o.data.vertices), 'mats', [m.name if m else None for m in o.data.materials])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/Users/tomek-mac/Developer/nocna-poczta/public/models/fiat125p_kombi.glb')
old_objs = list(bpy.context.scene.objects)
print('OLD bbox all', bbox(old_objs))
for o in old_objs:
    if 'wheel' in o.name.lower():
        print('OLD wheel', o.name, o.type, 'loc', [round(x,4) for x in o.location], 'world', [round(x,4) for x in o.matrix_world.translation])
print('SCRIPT_OK')
