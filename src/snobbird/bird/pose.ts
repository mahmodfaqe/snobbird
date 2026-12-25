export interface Pose {
  /** Head on the neck, radians. */
  yaw: number;
  pitch: number;
  roll: number;
  /** Neck in the collar, radians. */
  lean: number;
  bow: number;
  /** Where the eyes point, radians away from straight ahead. */
  gazeX: number;
  gazeY: number;
  /** Eyelids, 0 shut to 1 wide, for the viewer's left and right eye. */
  leftLid: number;
  rightLid: number;
  squint: number;
  pupil: number;
  /** Pull on the tips of the down, sideways and upwards. */
  dragX: number;
  dragY: number;
  breath: number;
  /** How far the bill is open, 0 to 1, and how far the lower half is pushed aside while chewing. */
  gape: number;
  chew: number;
  /** Full cheeks, 0 to 1. */
  stuffed: number;
  /** Something on its way down the neck: its height in head units and its size, 0 to 1. */
  gulp: number;
  lump: number;
}

export const restPose = (): Pose => ({
  yaw: 0, pitch: 0, roll: 0, lean: 0, bow: 0, gazeX: 0, gazeY: 0,
  leftLid: 0.64, rightLid: 0.64, squint: 0.3, pupil: 0.435,
  dragX: 0, dragY: 0, breath: 0, gape: 0, chew: 0, stuffed: 0, gulp: -0.7, lump: 0,
});
