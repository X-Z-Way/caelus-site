# -*- coding: utf-8 -*-
"""按命途渲染持械定帧：角色层 + 道具层（同画布、逐像素对齐）。

用法：
  blender -b -P tools/blender/render_path.py -- --preset bat --out tools/_render/bat [--preview]

输出：
  <out>/A.png   角色 + 道具
  <out>/B.png   角色（不含道具）
  <out>/C.png   道具（含遮挡在道具前面的手指）
  <out>/meta.json  握点（画布内 %）等
"""
import bpy, sys, os, json, math, addon_utils
import mathutils
from mathutils import Vector, Matrix

PKG = r"E:\users\桌面\桌面文件夹\个人\个人网站\hsr_caelus\MMD模型_获取包\按命途整理"

# ---------------------------------------------------------------- 姿势
BASE = {
    "腰": (0, 0, -0.1047),
    "足.R": (-0.3142, 0, 0.0698), "ひざ.R": (0.8029, 0, 0), "足首.R": (-0.6981, 0, 0),
    "上半身": (-0.0349, 0, 0.1745), "上半身2": (-0.0349, 0, 0.1047),
    "首": (0.1396, 0, -0.1047), "頭": (0.0524, 0, 0.0524),
}
FIST = {
    "中指１": (0.8727, 0, 0), "中指２": (0.9076, 0, 0), "中指３": (0.6632, 0, 0),
    "人指１": (0.8727, 0, 0), "人指２": (0.9076, 0, 0), "人指３": (0.6632, 0, 0),
    "薬指１": (0.8727, 0, 0), "薬指２": (0.9076, 0, 0), "薬指３": (0.6632, 0, 0),
    "小指１": (0.8727, 0, 0), "小指２": (0.9076, 0, 0), "小指３": (0.6632, 0, 0),
    "親指１": (0.6632, 0, 0), "親指２": (0.5585, 0, 0),
}
RELAX = {
    "中指１": (-0.1396, 0, 0), "中指２": (-0.1396, 0, 0), "中指３": (-0.1396, 0, 0),
    "人指１": (-0.1396, 0, -0.1745), "人指２": (-0.1396, 0, -0.1745), "人指３": (-0.1396, 0, -0.1745),
    "薬指１": (-0.1396, 0, 0.1571), "薬指２": (-0.1396, 0, 0.1571), "薬指３": (-0.1396, 0, 0.1571),
    "小指１": (-0.1396, 0, 0.2967), "小指２": (-0.1396, 0, 0.2967), "小指３": (-0.1396, 0, 0.2967),
    "親指１": (-0.1047, 0, -0.2443), "親指２": (-0.1047, 0, -0.2443),
}


def side(fingers, s):
    """手指姿势套到某一侧；左侧取镜像。"""
    out = {}
    for k, (rx, ry, rz) in fingers.items():
        out[k + s] = (rx, ry, rz) if s == ".R" else (rx, -ry, -rz)
    return out


PRESETS = {
    "bat": {
        "body": PKG + r"\01_毁灭_物理\穹_本体_神帝宇v1.0.pmx",
        "arms": {
            "腕.R": (-1.15, 0, -0.35), "ひじ.R": (-2.15, 0, 0),
            "腕.L": (0.05, 0, -0.62), "ひじ.L": (-0.20, 0, 0),
        },
        "fingers": {"R": "fist", "L": "relax"},
        "weapons": [{
            "file": PKG + r"\01_毁灭_物理\武器_球棒_毁灭.pmx",
            "hand": "R", "axis": "Y", "grip_end": "max", "frac": 0.10,
            "dir": (0.15, 0.75, 0.55), "scale": 1.0,
        }],
        "cam": {"yaw": -35, "scale": 2.2, "z": 1.06},
    },
    "lance": {
        "body": PKG + r"\02_存护_火\穹_本体_神帝宇v1.0.pmx",
        "arms": {
            "腕.R": (-0.10, 0, -0.62), "ひじ.R": (-0.25, 0, 0),
            "腕.L": (0.05, 0, -0.62), "ひじ.L": (-0.25, 0, 0),
        },
        "fingers": {"R": "fist", "L": "relax"},
        "weapons": [{
            "file": PKG + r"\02_存护_火\武器_炎枪(骑枪)_存护.pmx",
            "hand": "R", "axis": "Z", "grip_end": "min", "frac": 0.55,
            "dir": (-0.08, -0.10, 1.0), "scale": 1.0,
        }],
        "cam": {"yaw": -35, "scale": 2.2, "z": 1.06},
    },
    "sticks": {
        "body": PKG + r"\04_欢愉_雷\穹_本体_流云景_欢愉包.pmx",
        "arms": {
            "腕.R": (-0.50, 0, -0.45), "ひじ.R": (-1.05, 0, 0),
            "腕.L": (0.50, 0, 0.45), "ひじ.L": (-1.05, 0, 0),
        },
        "fingers": {"R": "fist", "L": "fist"},
        "weapons": [
            {"file": PKG + r"\04_欢愉_雷\武器_双荧光棒_欢愉.pmx", "hand": "R", "axis": "Z", "grip_end": "min",
             "frac": 0.12, "dir": (-0.34, -0.10, 0.93), "scale": 0.9, "keep": "x<0"},
            {"file": PKG + r"\04_欢愉_雷\武器_双荧光棒_欢愉.pmx", "hand": "L", "axis": "Z", "grip_end": "min",
             "frac": 0.12, "dir": (0.34, -0.10, 0.93), "scale": 0.9, "keep": "x<0"},
        ],
        "cam": {"yaw": -35, "scale": 2.2, "z": 1.06},
    },
    "quill": {
        "body": PKG + r"\05_记忆\穹_本体_流云景_记忆包.pmx",
        "arms": {
            "腕.R": (-0.60, 0, -0.40), "ひじ.R": (-1.70, 0, 0),
            "腕.L": (0.30, 0, -0.35), "ひじ.L": (-1.30, 0, 0),
        },
        "fingers": {"R": "fist", "L": "relax"},
        "weapons": [{
            "file": PKG + r"\05_记忆\武器_笔_记忆.pmx",
            "hand": "R", "axis": "Z", "grip_end": "min", "frac": 0.25,
            "dir": (0.25, -0.10, 0.96), "scale": 1.0,
        }],
        "extras": [{
            "file": PKG + r"\05_记忆\武器_书_记忆.pmx",
            "hand": "L", "rot": (-60, 0, 20), "scale": 1.6, "offset": (0.0, -0.03, 0.03),
        }],
        "cam": {"yaw": -35, "scale": 2.2, "z": 1.06},
    },
    "hat": {
        "body": PKG + r"\03_同谐_虚数\穹_本体_流云景.pmx",
        "arms": {
            "肩.R": (0, 0, -0.1745), "腕.R": (-2.2689, 0, 0.6981), "ひじ.R": (-0.9599, 0, 0),
            "肩.L": (0, 0, 0.1396), "腕.L": (1.0123, 0, -0.5585), "ひじ.L": (-0.7854, 0, 0),
        },
        "quat": {"手首.R": (0.6606, -0.4026, 0.0, -0.6337), "手首.L": (0.8605, 0.4655, 0.0, -0.2071)},
        "fingers": {"R": "fist", "L": "relax"},
        "hat": PKG + r"\03_同谐_虚数\配件_礼帽_同谐.pmx",
        "cam": {"yaw": 58, "scale": 2.2, "z": 1.06},
    },
}


# ---------------------------------------------------------------- 工具
def parse():
    argv = sys.argv[sys.argv.index("--") + 1:]
    opt = {"preset": "bat", "out": "tools/_render/bat", "preview": False, "size": (1200, 1500)}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--preset":
            opt["preset"] = argv[i + 1]; i += 2
        elif a == "--out":
            opt["out"] = argv[i + 1]; i += 2
        elif a == "--preview":
            opt["preview"] = True; i += 1
        else:
            i += 1
    if opt["preview"]:
        opt["size"] = (480, 600)
    return opt


def enable_mmd():
    for n in ("bl_ext.user_default.mmd_tools", "mmd_tools"):
        try:
            addon_utils.enable(n, default_set=False, persistent=True)
        except Exception:
            pass


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    enable_mmd()
    sc = bpy.context.scene
    engines = [e.identifier for e in sc.render.bl_rna.properties["engine"].enum_items]
    sc.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    w = bpy.data.worlds.new("W"); w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.05, 0.05, 0.05, 1)
    bg.inputs[1].default_value = 1.0
    sc.world = w


def import_pmx(path):
    before = set(bpy.context.scene.objects)
    cwd = os.getcwd()
    os.chdir(os.path.dirname(os.path.abspath(path)))
    bpy.ops.mmd_tools.import_model(filepath=path, scale=0.08, clean_model=True)
    os.chdir(cwd)
    new = [o for o in bpy.context.scene.objects if o not in before]
    roots = [o for o in new if o.parent is None]
    meshes = [o for o in new if o.type == "MESH" and len(o.data.vertices) > 100]
    arms = [o for o in new if o.type == "ARMATURE"]
    return {"new": new, "roots": roots, "meshes": meshes, "arm": arms[0] if arms else None}


def neutral_face(meshes):
    for o in meshes:
        if not o.data.shape_keys:
            continue
        keys = o.data.shape_keys.key_blocks
        for k in keys[1:]:
            k.value = 0.0
        kb = keys.get("真面目")
        if kb:
            kb.value = 1.0


def apply_pose(arm, preset):
    pose = dict(BASE)
    pose.update(preset.get("arms", {}))
    for s, kind in preset.get("fingers", {}).items():
        pose.update(side(FIST if kind == "fist" else RELAX, "." + s))
    for name, rot in pose.items():
        pb = arm.pose.bones.get(name)
        if not pb:
            print("MISSING_BONE", name); continue
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = rot
    for name, q in preset.get("quat", {}).items():
        pb = arm.pose.bones.get(name)
        if pb:
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = q
    # 腿部 IK 会覆盖 FK 旋转，先关掉，站姿才生效
    for pb in arm.pose.bones:
        for c in pb.constraints:
            if c.type == "IK":
                c.mute = True
    # 风衣下摆：沿用同谐定帧里的张开角度
    for pb in arm.pose.bones:
        if pb.name.startswith("外套_"):
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = (0.1571, 0, 0) if pb.name.split("_")[1] == "0" else (0.0384, 0, 0)
    bpy.context.view_layer.update()


def fix_materials():
    """脸部红晕叠加层（顏+）导入后是不透明的，会把脸盖成黑色；按 .blend 里的做法把它的 Alpha 设为 0。"""
    for mat in bpy.data.materials:
        if not mat.use_nodes or "顏+" not in mat.name:
            continue
        for n in mat.node_tree.nodes:
            if n.type == "GROUP" and n.node_tree and n.node_tree.name.startswith("MMDShader"):
                n.inputs["Alpha"].default_value = 0.0


def outline_material():
    m = bpy.data.materials.get("Paper_Outline_Black")
    if m:
        return m
    m = bpy.data.materials.new("Paper_Outline_Black")
    m.use_nodes = True
    m.use_backface_culling = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = (0.02, 0.02, 0.025, 1)
    em.inputs[1].default_value = 1.0
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def add_outline(meshes):
    om = outline_material()
    for o in meshes:
        o.data.materials.append(om)
        idx = len(o.data.materials) - 1
        mod = o.modifiers.new("Paper_Outline_Solidify", "SOLIDIFY")
        mod.thickness = 0.001
        mod.offset = 0.0
        mod.use_flip_normals = True
        mod.use_rim = False
        mod.use_quality_normals = True
        mod.material_offset = idx
        mod.material_offset_rim = 0


def setup_lights():
    def sun(name, rot, energy):
        d = bpy.data.lights.new(name, "SUN")
        d.energy = energy
        d.angle = math.radians(2)
        o = bpy.data.objects.new(name, d)
        o.rotation_euler = tuple(math.radians(v) for v in rot)
        bpy.context.collection.objects.link(o)
    sun("Key", (55, 0, 35), 3.0)
    sun("Fill", (72, 0, -60), 0.9)
    sun("Rim", (115, 0, 180), 2.2)


def setup_camera(cfg, size):
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = cfg["scale"]
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    a = math.radians(cfg["yaw"])
    dist = 3.2
    cam.location = (math.sin(a) * dist, -math.cos(a) * dist, cfg["z"])
    cam.rotation_euler = (math.radians(90), 0, a)
    bpy.context.scene.camera = cam
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    return cam


def palm_position(arm, s):
    wrist = arm.pose.bones.get("手首" + s)
    mid = arm.pose.bones.get("中指１" + s)
    if not wrist or not mid:
        return None
    return arm.matrix_world @ ((wrist.head + mid.head) / 2)


def bbox_world(meshes):
    pts = []
    for o in meshes:
        pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))


def keep_part(meshes, rule):
    """只保留一部分几何（例如成对道具里的一根）。"""
    import bmesh
    for o in meshes:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        axis, op = rule[0], rule[1]
        idx = "xyz".index(axis)
        dead = [v for v in bm.verts if (v.co[idx] > 0 if op == "<" else v.co[idx] < 0)]
        bmesh.ops.delete(bm, geom=dead, context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()


def place_weapon(w, arm):
    imp = import_pmx(w["file"])
    if w.get("keep"):
        keep_part(imp["meshes"], w["keep"])
        bpy.context.view_layer.update()
    lo, hi = bbox_world(imp["meshes"])
    ax = "xyz".index(w["axis"].lower())
    grip_end = hi[ax] if w["grip_end"] == "max" else lo[ax]
    far_end = lo[ax] if w["grip_end"] == "max" else hi[ax]
    grip = lo.copy(); grip[ax] = grip_end
    far = lo.copy(); far[ax] = far_end
    grip = grip + (far - grip) * w["frac"]
    palm = palm_position(arm, "." + w["hand"])
    axis = (far - grip).normalized()
    target = Vector(w["dir"]).normalized()
    R = axis.rotation_difference(target).to_matrix().to_4x4()
    S = Matrix.Scale(w.get("scale", 1.0), 4)
    M = Matrix.Translation(palm) @ R @ S @ Matrix.Translation(-grip)
    for root in imp["roots"]:
        root.matrix_world = M @ root.matrix_world
    bpy.context.view_layer.update()
    return imp["meshes"], palm


def place_extra(e, arm):
    imp = import_pmx(e["file"])
    lo, hi = bbox_world(imp["meshes"])
    center = (lo + hi) / 2
    palm = palm_position(arm, "." + e["hand"]) + Vector(e.get("offset", (0, 0, 0)))
    rot = mathutils.Euler(tuple(math.radians(v) for v in e["rot"]), "XYZ").to_matrix().to_4x4()
    S = Matrix.Scale(e.get("scale", 1.0), 4)
    M = Matrix.Translation(palm) @ rot @ S @ Matrix.Translation(-center)
    for root in imp["roots"]:
        root.matrix_world = M @ root.matrix_world
    bpy.context.view_layer.update()
    return imp["meshes"]


def attach_hat(path, arm):
    imp = import_pmx(path)
    head = arm.pose.bones.get("頭")
    for root in imp["roots"]:
        world = root.matrix_world.copy()
        root.parent = arm
        root.parent_type = "BONE"
        root.parent_bone = "頭"
        root.matrix_world = world
    bpy.context.view_layer.update()
    return imp["meshes"]


def project(cam, point, size):
    from bpy_extras.object_utils import world_to_camera_view
    v = world_to_camera_view(bpy.context.scene, cam, point)
    return {"x": round(v.x * 100, 2), "y": round((1 - v.y) * 100, 2)}


def render(path, samples):
    sc = bpy.context.scene
    sc.eevee.taa_render_samples = samples
    sc.render.filepath = path
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)


def main():
    opt = parse()
    preset = PRESETS[opt["preset"]]
    out = os.path.abspath(opt["out"])
    os.makedirs(out, exist_ok=True)
    reset()
    body = import_pmx(preset["body"])
    neutral_face(body["meshes"])
    apply_pose(body["arm"], preset)
    prop_meshes = []
    grips = []
    for w in preset.get("weapons", []):
        meshes, palm = place_weapon(w, body["arm"])
        prop_meshes += meshes
        grips.append(palm)
    hat_meshes = []
    if preset.get("hat"):
        hat_meshes = attach_hat(preset["hat"], body["arm"])
        lo, hi = bbox_world(hat_meshes)
        grips.append((lo + hi) / 2)
    extra_meshes = []
    for e in preset.get("extras", []):
        extra_meshes += place_extra(e, body["arm"])
    fix_materials()
    all_meshes = body["meshes"] + prop_meshes + hat_meshes + extra_meshes
    add_outline(all_meshes)
    setup_lights()
    cam = setup_camera(preset["cam"], opt["size"])
    samples = 24 if opt["preview"] else 64

    render(os.path.join(out, "A.png"), samples)

    for o in prop_meshes + hat_meshes:
        o.hide_render = True
    render(os.path.join(out, "B.png"), samples)

    for o in prop_meshes + hat_meshes:
        o.hide_render = False
    for o in body["meshes"] + extra_meshes:
        o.hide_render = True
    render(os.path.join(out, "C.png"), samples)

    meta = {"preset": opt["preset"], "size": list(opt["size"]), "grips": [project(cam, g, opt["size"]) for g in grips]}
    with open(os.path.join(out, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print("RENDER_PATH_OK", out, meta)


if __name__ == "__main__":
    main()
