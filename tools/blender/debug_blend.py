# -*- coding: utf-8 -*-
"""调试：打印 .blend 里描边修改器与脸部材质的关键设置。"""
import bpy
print("=== MODIFIERS")
for o in bpy.data.objects:
    if o.type == "MESH" and len(o.data.vertices) > 1000:
        for m in o.modifiers:
            if m.type == "SOLIDIFY":
                print("  %s / %s" % (o.name, m.name))
                for k in ("thickness", "offset", "use_flip_normals", "use_rim", "use_even_offset", "use_quality_normals",
                          "material_offset", "material_offset_rim", "use_rim_only"):
                    print("    %-22s %s" % (k, getattr(m, k, "?")))
print("=== FACE MATERIALS")
for m in bpy.data.materials:
    if not any(k in m.name for k in ("顏", "體", "髪")):
        continue
    print("  %-10s blend=%s method=%s backface=%s" % (m.name, getattr(m, "blend_method", "?"), getattr(m, "surface_render_method", "?"), m.use_backface_culling))
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == "GROUP" and n.node_tree:
                print("    GROUP", n.node_tree.name)
                for inp in n.inputs:
                    if inp.is_linked:
                        src = inp.links[0].from_node
                        label = src.image.name if src.type == "TEX_IMAGE" and src.image else (src.node_tree.name if src.type == "GROUP" and src.node_tree else src.type)
                        print("      in  %-14s <- %s" % (inp.name, label))
                    elif hasattr(inp, "default_value") and inp.type in ("VALUE", "BOOLEAN"):
                        print("      in  %-14s = %s" % (inp.name, inp.default_value))
print("=== MESH NORMALS CHECK")
for o in bpy.data.objects:
    if o.type == "MESH" and len(o.data.vertices) > 1000:
        me = o.data
        print("  %s verts=%d polys=%d" % (o.name, len(me.vertices), len(me.polygons)))
