# -*- coding: utf-8 -*-
"""检查 pmx：对象结构、网格包围盒、关键骨骼与手部位置。输出 JSON。
用法: blender -b -P inspect_pmx.py -- out.json a.pmx b.pmx ...
"""
import bpy, sys, json, addon_utils
import mathutils

argv = sys.argv[sys.argv.index("--") + 1:]
out_path, files = argv[0], argv[1:]
for n in ("bl_ext.user_default.mmd_tools", "mmd_tools"):
    try:
        addon_utils.enable(n, default_set=False, persistent=True)
    except Exception:
        pass

KEY = ("腕", "ひじ", "手首", "中指１", "人指１", "親指０", "親指１", "足", "ひざ", "足首", "上半身", "下半身", "首", "頭", "肩", "腰", "センター", "全ての親", "兜帽", "外套_0_1")
result = {}
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in ("bl_ext.user_default.mmd_tools", "mmd_tools"):
        try:
            addon_utils.enable(n, default_set=False, persistent=True)
        except Exception:
            pass
    bpy.ops.mmd_tools.import_model(filepath=f, scale=0.08, clean_model=True)
    bpy.context.view_layer.update()
    info = {"objects": [], "armatures": []}
    for o in bpy.context.scene.objects:
        if o.type == "MESH" and not o.hide_render and len(o.data.vertices) > 100:
            ws = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
            info["objects"].append({
                "name": o.name, "parent": o.parent.name if o.parent else None,
                "verts": len(o.data.vertices),
                "min": [round(min(v[i] for v in ws), 3) for i in range(3)],
                "max": [round(max(v[i] for v in ws), 3) for i in range(3)],
                "mats": [s.material.name if s.material else None for s in o.material_slots],
            })
        elif o.type == "ARMATURE":
            bones = {}
            for b in o.data.bones:
                if any(k in b.name for k in KEY):
                    h = o.matrix_world @ b.head_local
                    t = o.matrix_world @ b.tail_local
                    bones[b.name] = {"head": [round(v, 3) for v in h], "tail": [round(v, 3) for v in t]}
            info["armatures"].append({"name": o.name, "bones": len(o.data.bones), "key": bones})
    result[f.split("\\")[-1]] = info

with open(out_path, "w", encoding="utf-8") as fp:
    json.dump(result, fp, ensure_ascii=False, indent=1)
print("INSPECT_PMX_OK", out_path)
