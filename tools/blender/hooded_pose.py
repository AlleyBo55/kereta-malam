"""Non-destructive poses for the imported hooded character's native FBX rig.

Armature space uses metres, Z up, and a forward vector of -Y. Leave the
object transform and both boots untouched for the game's export transform.
"""

from math import radians

import bpy
from mathutils import Matrix, Quaternion, Vector


def pose(armature, kind):
    """Set the supplied armature to 'guide' or 'ghost' and update its skin."""
    if kind not in ("guide", "ghost"):
        raise ValueError("Expected guide or ghost")
    guide = kind == "guide"
    bones = armature.pose.bones
    update = bpy.context.view_layer.update
    for bone in bones:
        bone.matrix_basis = Matrix.Identity(4)
    update()

    def rotate(name, rotation):
        # Work in the armature frame so FBX bone roll and mirrored axes are
        # respected. Keep each joint fixed to its parent through the turn.
        joint = bones[name]
        matrix = rotation.to_matrix().to_4x4() @ joint.matrix
        matrix.translation = joint.head
        joint.matrix = matrix
        update()

    def turn(name, pitch=0.0, roll=0.0, yaw=0.0):
        rotation = Quaternion()
        for axis, angle in [((1, 0, 0), pitch), ((0, 1, 0), roll), ((0, 0, 1), yaw)]:
            rotation = Quaternion(axis, radians(angle)) @ rotation
        rotate(name, rotation)

    def aim(name, direction):
        joint = bones[name]
        rotate(name, (joint.tail - joint.head).rotation_difference(Vector(direction)))

    def frame(along, normal):
        forward = Vector(along).normalized()
        side = Vector(normal).cross(forward).normalized()
        return Matrix((forward, side, forward.cross(side))).transposed().to_quaternion()

    def palm(hand, direction, normal):
        # Use the knuckle plane to determine palm roll, independent of
        # local bone axes. Distribute the turn into the forearm and wrist.
        middle = bones[hand + "Middle1"].head - bones[hand].head
        radial = bones[hand + "Index1"].head - bones[hand + "Pinky1"].head
        inside = middle.cross(radial)
        start = frame(middle, inside)
        desired = frame(direction, normal)
        return desired @ start.inverted()

    def relax(side, sign):
        hand = side + "Hand"
        for digit, bend in [("Index", 7.0), ("Middle", 10.0), ("Ring", 13.0), ("Pinky", 17.0)]:
            for joint, amount in enumerate((0.44, 1, 0.66), 1):
                turn(hand + digit + str(joint), roll=sign * bend * amount)
        turn(hand + "Thumb1", roll=-sign * 24, pitch=-5)
        turn(hand + "Thumb2", roll=sign * 4)

    # The short lower spine carries the lateral shift. The ribcage
    # counterbalances it, leaving the original sole contact untouched.
    if guide:
        turn("Spine", roll=-4.3)
        turn("Spine1", pitch=1.5, roll=1.6, yaw=2.3)
        turn("Spine2", pitch=-0.7, roll=3.5, yaw=2.0)
        turn("Neck", pitch=-2.0, roll=-1.3, yaw=-2.2)
        turn("Head", pitch=0.2, roll=-3.8, yaw=-2.8)
        turn("LeftShoulder", roll=-2.2, yaw=6.0)
        turn("RightShoulder", roll=-2.0, yaw=2.0)
        aim("RightArm", (-0.155, 0.083, -1))
        aim("RightForeArm", (-0.119, -0.265, -1))
        turn("RightHand", pitch=-5, roll=1.5, yaw=-9)
        relax("Right", -1)

        # Rotate the upper arm outward before flexing the elbow. The wrist
        # stays lower than her shoulders and the open hand indicates the aisle.
        turn("LeftArm", yaw=47)
        aim("LeftArm", (0.51, 0.1, -1))
        aim("LeftForeArm", (1, 0.19, 0.12))
        direction = Vector((1, 0.19, 0.35))
        normal = Vector((-0.14, -0.61, 0.91))
        delta = palm("LeftHand", direction, normal)
        lower = bones["LeftForeArm"]
        axis = (lower.tail - lower.head).normalized()
        # Measure twist around the actual forearm direction.
        axis_frame = Vector((1, 0, 0)).rotation_difference(axis)
        _, twist = (axis_frame.inverted() @ delta @ axis_frame).to_swing_twist("X")
        rotate("LeftForeArm", Quaternion(axis, 0.71 * twist))
        rotate("LeftHand", palm("LeftHand", direction, normal))
        across = (bones["LeftHandIndex1"].head - bones["LeftHandPinky1"].head).normalized()
        # Slightly stagger the fingers instead of holding them rigidly flat.
        for digit, spread, flex in [
            ("Index", 4.0, 1.0),
            ("Middle", 1.0, -2.0),
            ("Ring", -2.0, 2.0),
            ("Pinky", -6.0, 6.0),
        ]:
            rotate("LeftHand" + digit + "1", Quaternion(normal.normalized(), radians(spread)))
            rotate("LeftHand" + digit + "2", Quaternion(across, radians(-flex)))
        rotate("LeftHandThumb1", Quaternion(normal.normalized(), radians(-8)))
        rotate("LeftHandThumb2", Quaternion(across, radians(-5)))
    else:
        turn("Spine", roll=1.5)
        turn("Spine1", pitch=2.1, roll=-0.9)
        turn("Spine2", pitch=1.6, roll=-1.1, yaw=-2.1)
        turn("Neck", pitch=1.4, roll=3.2, yaw=1.2)
        turn("Head", pitch=1.2, roll=5.1, yaw=2.2)
        turn("LeftShoulder", roll=2, yaw=-4)
        turn("RightShoulder", roll=-1.4, yaw=3)
        for side, sign in [("Left", 1), ("Right", -1)]:
            aim(side + "Arm", (0.246 * sign, 0.060, -1))
            aim(side + "ForeArm", (0.152 * sign, -0.226 - 0.04 * sign, -1))
            turn(side + "Hand", pitch=2 * sign, roll=2.5 * sign, yaw=13 * sign)
            relax(side, sign)
    update()
