"""Author an editable Rani in UE 5.9 MetaHuman Creator.

Run via Unreal Editor's Execute Python Script in a project with MetaHuman
Character, Creator Core Data and the Python plugin. No cloud rig is required.
Pass a fresh name to create_rani() when iterating to preserve previous work.
"""
import math
from contextlib import contextmanager

import unreal


LIB = "/MetaHumanCharacter/Optional/"
PRESETS = ("Tuya", "Aera", "Sunita", "Celeste")
BODY = {"Height": 164.5, "Masculine/Feminine": .68, "Fat": -.67,
        "Muscularity": -.19, "Neck": 31, "Chest": 85, "Hip": 91, "Waist": 68}
WARDROBE = {
    "Hair": "Grooms/Bindings/Hair/WI_Hair_L_MessyClumps",
    "Eyebrows": "Grooms/Bindings/Eyebrows/WI_Eyebrows_M_SlightArch",
    "Eyelashes": "Grooms/Bindings/Eyelashes/WI_Eyelashes_L_SlightCurl",
    "Outfits": "Clothing/WI_DefaultGarment",
}

# Creator's 22 identity patches. The percentages correspond to PRESETS above.
# Each pair gets the same weighting, preserving the source asymmetry.
PATCHES = [
    ((0, 1, 2, 3, 11, 12, 19), (38, 32, 20, 10)),  # cranium, ears, neck
    ((4,),                     (28, 40, 24, 8)),   # forehead
    ((5, 6),                   (32, 26, 32, 10)),  # brow
    ((7, 8),                   (41, 22, 30, 7)),   # eyes
    ((9, 10),                  (38, 36, 18, 8)),   # cheekbones
    ((13,),                    (42, 24, 25, 9)),   # nose
    ((14, 15),                 (31, 42, 19, 8)),   # lower cheek
    ((16,),                    (28, 22, 34, 16)),  # lips
    ((17, 18, 20, 21),         (25, 32, 30, 13)),  # jaw and chin
]

# Pairs are (negative X, positive X). Offsets in mm point outward,
# forward and up. The Creator solver propagates these to the surrounding face.
SCULPT = [
    ((1, 28), -1.55, .05, .25),   # soften gonial angle
    ((63, 43), -1.15, .25, .40),
    ((3, 30), -.65, .15, .30),
    ((62,), 0, .30, .40),
    ((2, 29), -.60, .15, .40),
    ((66, 23), .55, 1.20, .85),   # high cheek
    ((70, 74), .05, .42, .28),
    ((11, 17), .20, .50, .42),
    ((22, 18), .78, .02, .62),    # outer canthi
    ((33, 19), -.12, 0, -.08),
    ((44, 20), 0, .05, .27),
    ((53, 37), 0, .03, -.12),
    ((10, 26), .18, .05, .92),    # brow arch
    ((78, 25), -.32, 0, .38),
    ((77, 24), 0, .05, .10),
    ((67, 45), -.36, .18, 0),     # alar wings
    ((64,), 0, .30, .25),
    ((48, 32), .48, .04, .24),    # relaxed corners
    ((5,), 0, .38, .08),
    ((4,), 0, .45, -.05),
]


@contextmanager
def editing(editor, character):
    if not editor.try_add_object_to_edit(character):
        raise RuntimeError("Cannot begin edit for " + character.get_path_name())
    try:
        yield
    finally:
        editor.remove_object_to_edit(character)


def blend_regions(samples):
    """Read UE 5.9's patch header and preserve exact counts and unit rotations."""
    weights = {i: w for patches, w in PATCHES for i in patches}
    out = list(samples[0])
    if len(out) != 1397 or out[0] != 22 or any(len(s) != len(out) for s in samples):
        raise ValueError("Unexpected face model. Use UE 5.9 with Creator Core Data.")
    start = 1
    for patch in range(22):
        count = int(out[start+8])
        stop = start + 9 + count
        if count <= 0 or stop > len(out) or any(s[start+8] != count for s in samples):
            raise ValueError("Incompatible coefficient layout")
        for i in range(start, stop):
            if i != start+8:
                out[i] = sum(w * s[i] for w, s in zip(weights[patch], samples)) / 100
        rotation = out[start+1:start+5]
        length = math.hypot(*rotation)
        if length < .99:
            raise ValueError("Incompatible rotations")
        out[start+1:start+5] = [v / length for v in rotation]
        start = stop
    if start != len(out):
        raise ValueError("Unexpected trailing coefficients")
    return out


def sculpt(editor, character, coefficients):
    constraints = list(editor.get_body_constraints(character, False))
    for item in constraints:
        key = str(item.name)
        item.is_active = key in BODY
        if item.is_active:
            item.target_measurement = BODY[key]
    editor.set_body_constraints(character, constraints)
    editor.commit_body_state(character)
    editor.set_face_model_coefficients(character, coefficients)
    points = editor.get_face_landmarks(character)
    indices, offsets = [], []
    for pair, dx, dy, dz in SCULPT:
        if len(pair) == 2 and not (points[pair[0]].x < 0 < points[pair[1]].x):
            raise ValueError("Unexpected landmark ordering")
        for i in pair:
            side = -1 if points[i].x < 0 else 1
            indices.append(i)
            offsets.append(unreal.Vector(side * dx / 10, dy / 10, dz / 10))
    editor.translate_face_landmarks(character, indices, offsets)
    editor.commit_face_state(character)
    delta = [math.dist(a.to_tuple(), b.to_tuple()) * 10 for a, b in
             zip(points, editor.get_face_landmarks(character))]
    if not .1 < max(delta) < 5:
        raise RuntimeError("Unexpected sculpt displacement")
    unreal.log(f"Rani sculpted at {len(indices)} landmarks, peak {max(delta):.2f} mm")


def complexion(editor, character):
    skin = character.skin_settings
    skin.skin.face_texture_index = 92
    skin.skin.body_texture_index = 1
    skin.skin.u, skin.skin.v = .443, .36
    skin.skin.show_top_underwear = True
    skin.skin.roughness = 1.04
    skin.accents.cheeks.redness = .537
    skin.accents.lips.saturation = .526
    skin.freckles.density, skin.freckles.strength = .075, .115
    editor.commit_skin_settings(character, skin)
    eyes = character.eyes_settings
    for eye, angle in [(eyes.eye_left, .04), (eyes.eye_right, .18)]:
        iris = eye.iris
        iris.primary_color_u, iris.primary_color_v = .93, .49
        iris.secondary_color_u, iris.secondary_color_v = .88, .24
        iris.color_blend, iris.rotation = .63, angle
        iris.limbal_ring_size, iris.limbal_ring_softness = .74, .17
        iris.global_saturation = 1.23
        eye.pupil.dilation = .97
        eye.sclera.vascularity_intensity = .235
    editor.commit_eyes_settings(character, eyes)
    makeup = character.makeup_settings
    makeup.eyes.type = unreal.MetaHumanCharacterEyeMakeupType.THIN_LINER
    makeup.eyes.primary_color = unreal.LinearColor(.042, .016, .009, 1)
    makeup.eyes.opacity = .48
    makeup.blush.type = unreal.MetaHumanCharacterBlushMakeupType.HIGH_CURVE
    makeup.blush.color = unreal.LinearColor(.296, .058, .043, 1)
    makeup.blush.intensity = .125
    makeup.lips.type = unreal.MetaHumanCharacterLipsMakeupType.NATURAL
    makeup.lips.color = unreal.LinearColor(.303, .058, .049, 1)
    makeup.lips.metalness, makeup.lips.roughness = 0, .39
    makeup.lips.opacity = .24
    editor.commit_makeup_settings(character, makeup)


def dress(editor, character):
    palette = editor.get_preview_collection(character)
    for slot, path in WARDROBE.items():
        item = unreal.load_asset(LIB + path)
        key = palette.try_add_item_from_wardrobe_item(slot, item)
        if not key:
            raise RuntimeError("Could not assign " + path)
        palette.default_instance.set_single_slot_selection(slot, key)
    editor.on_edit_preview_collection(character)
    slots = character.internal_collection.default_instance.get_slot_selections()
    if not set(WARDROBE).issubset(str(s.slot_name) for s in slots):
        raise RuntimeError("A wardrobe item could not be saved")


def create_rani(name="Rani"):
    editor = unreal.get_editor_subsystem(unreal.MetaHumanCharacterEditorSubsystem)
    folder = "/Game/MetaHumans"
    if unreal.EditorAssetLibrary.does_asset_exist(folder + "/" + name):
        raise FileExistsError(name + " exists. Choose a new name to keep both versions.")
    samples = []
    for preset in PRESETS:
        source = unreal.load_asset(LIB + "Presets/" + preset)
        with editing(editor, source):
            samples.append(list(editor.get_face_model_coefficients(source)))
    coefficients = blend_regions(samples)
    character = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, folder, unreal.MetaHumanCharacter,
        unreal.new_object(type=unreal.MetaHumanCharacterFactoryNew))
    with editing(editor, character):
        sculpt(editor, character, coefficients)
        complexion(editor, character)
        dress(editor, character)
        if not unreal.EditorAssetLibrary.save_loaded_asset(character, False):
            raise RuntimeError("Save failed for " + character.get_path_name())
    return character


if __name__ == "__main__":
    create_rani()
