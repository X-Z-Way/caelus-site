# -*- coding: utf-8 -*-
"""调试：导入本体后打印材质与贴图状态。"""
import bpy, sys, os, addon_utils
path = sys.argv[sys.argv.index("--") + 1]
for n in ("bl_ext.user_default.mmd_tools", "mmd_tools"):
    try:
        addon_utils.enable(n, default_set=False, persistent=True)
    except Exception:
        pass
bpy.ops.wm.read_factory_settings(use_empty=True)
for n in ("bl_ext.user_default.mmd_tools", "mmd_tools"):
    try:
        addon_utils.enable(n, default_set=False, persistent=True)
    except Exception:
        pass
os.chdir(os.path.dirname(os.path.abspath(path)))
bpy.ops.mmd_tools.import_model(filepath=path, scale=0.08, clean_model=True)
print("=== IMAGES")
for img in bpy.data.images:
    fp = bpy.path.abspath(img.filepath)
    print("  %-28s size=%s has_data=%s exists=%s  %s" % (img.name, tuple(img.size), img.has_data, os.path.exists(fp) if fp else None, fp))
print("=== MATERIALS")
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    if not any(k in m.name for k in ("顏", "颜", "體", "体", "目", "瞳", "髪", "髪", "衣", "白")):
        continue
    info = []
    for n in m.node_tree.nodes:
        if n.type == "TEX_IMAGE":
            img = n.image
            info.append("TEX(%s,%s)" % (img.name if img else None, tuple(img.size) if img else None))
        elif n.type == "GROUP":
            info.append("GROUP(%s)" % (n.node_tree.name if n.node_tree else None))
            if n.node_tree:
                for gn in n.node_tree.nodes:
                    if gn.type == "TEX_IMAGE" and gn.image:
                        info.append("GTEX(%s,%s)" % (gn.image.name, tuple(gn.image.size)))
        else:
            info.append(n.type)
    print("  %-12s blend=%s method=%s backface=%s | %s" % (m.name, getattr(m, "blend_method", "?"), getattr(m, "surface_render_method", "?"), m.use_backface_culling, " ".join(info)))
