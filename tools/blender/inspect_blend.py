# -*- coding: utf-8 -*-
"""检查 .blend：渲染设置、相机、灯光、材质节点、骨骼、姿势。输出 JSON。
用法: blender -b <file.blend> -P inspect_blend.py -- <out.json>
"""
import bpy, sys, json

out_path = sys.argv[sys.argv.index("--") + 1]
sc = bpy.context.scene
out = {
    "blender": bpy.app.version_string,
    "engine": sc.render.engine,
    "res": [sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage],
    "film_transparent": sc.render.film_transparent,
    "view": [sc.view_settings.view_transform, sc.view_settings.look, round(sc.view_settings.exposure, 3), round(sc.view_settings.gamma, 3)],
    "samples": getattr(sc.eevee, "taa_render_samples", None),
    "objects": [],
    "materials": {},
    "world": None,
}
if sc.world and sc.world.use_nodes:
    bg = sc.world.node_tree.nodes.get("Background")
    if bg:
        out["world"] = [list(bg.inputs[0].default_value), bg.inputs[1].default_value]

KEY_BONES = ("全ての親", "センター", "上半身", "上半身2", "下半身", "首", "頭", "肩", "腕", "ひじ", "手首", "親指", "人指", "中指", "薬指", "小指", "足", "ひざ", "足首", "つま先", "足先", "目", "瞳", "前髪", "後髪", "横髪", "髪", "袖", "裾", "コート", "マント", "リボン", "羽", "帽子", "帽")

for o in bpy.data.objects:
    info = {"name": o.name, "type": o.type, "parent": o.parent.name if o.parent else None, "hide_render": o.hide_render}
    if o.type == "MESH":
        info["verts"] = len(o.data.vertices)
        info["mods"] = [[m.name, m.type, round(getattr(m, "thickness", 0) or 0, 5)] for m in o.modifiers]
        info["mats"] = [s.material.name if s.material else None for s in o.material_slots]
        info["shapekeys"] = [k.name for k in o.data.shape_keys.key_blocks] if o.data.shape_keys else None
        ws = [o.matrix_world @ __import__("mathutils").Vector(c) for c in o.bound_box]
        info["bbox_min"] = [round(min(v[i] for v in ws), 3) for i in range(3)]
        info["bbox_max"] = [round(max(v[i] for v in ws), 3) for i in range(3)]
    elif o.type == "ARMATURE":
        bones = o.data.bones
        info["bone_count"] = len(bones)
        info["key_bones"] = [b.name for b in bones if any(k in b.name for k in KEY_BONES)]
        info["all_bones_sample"] = [b.name for b in bones][:40]
        pose = {}
        for pb in o.pose.bones:
            m = pb.matrix_basis
            if any(abs(m[i][j] - (1.0 if i == j else 0.0)) > 1e-4 for i in range(4) for j in range(4)):
                pose[pb.name] = {
                    "mode": pb.rotation_mode,
                    "loc": [round(v, 4) for v in pb.location],
                    "rot": [round(v, 4) for v in (pb.rotation_quaternion if pb.rotation_mode == "QUATERNION" else pb.rotation_euler)],
                }
        info["posed_bones"] = pose
    elif o.type == "CAMERA":
        info["cam"] = [o.data.type, round(o.data.ortho_scale, 4), [round(v, 3) for v in o.location], [round(v, 3) for v in o.rotation_euler]]
    elif o.type == "LIGHT":
        info["light"] = [o.data.type, round(o.data.energy, 3), [round(v, 3) for v in o.rotation_euler]]
    out["objects"].append(info)

for m in bpy.data.materials:
    if m.use_nodes and m.node_tree:
        out["materials"][m.name] = sorted({n.type for n in m.node_tree.nodes})
    else:
        out["materials"][m.name] = None

with open(out_path, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print("INSPECT_OK", out_path)
