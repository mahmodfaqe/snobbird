import { Euler, Quaternion, Vector3, type Object3D } from 'three';
import { facing, type ArmPose, type Triple } from './pose.ts';

type Bend = ArmPose['bend'];

/** How a hand lies on a thing. Directions and places are those of the thing, x to the viewer's right. */
export interface Hold {
  /** The place on the thing, and the place in the hand that lies on it. */
  at: Triple;
  inHand: Triple;
  along: Triple;
  back: Triple;
  bend: Bend;
  fan?: number;
  elbow?: Triple;
  /** The hand keeps its own direction and does not turn with the thing. */
  steady?: boolean;
}

const spot = new Vector3();
const way = new Vector3();
const turn = new Quaternion();
const euler = new Euler();

/** The pose of the arm, 0 on the viewer's left and 1 on the right, whose hand holds the thing where it is now. */
export function grasp(which: number, thing: Object3D, hold: Hold): ArmPose {
  const side = which ? 1 : -1;
  thing.updateWorldMatrix(true, false);
  turn.setFromEuler(hold.steady ? euler.set(0, 0, 0) : euler.setFromRotationMatrix(thing.matrixWorld));
  const seen = (v: Triple): Triple => {
    way.set(...v).applyQuaternion(turn);
    return [way.x * side, way.y, way.z];
  };
  const hand = facing(seen(hold.along), seen(hold.back));
  spot.set(...hold.at).applyMatrix4(thing.matrixWorld);
  way.set(...hold.inHand).applyQuaternion(turn.set(...hand));
  return {
    wrist: [spot.x * side - way.x, spot.y - way.y, spot.z - way.z],
    turn: hand,
    elbow: hold.elbow ?? [0.9, -1, 0],
    bend: hold.bend,
    fan: hold.fan ?? 0.1,
    onHead: 0,
  };
}
