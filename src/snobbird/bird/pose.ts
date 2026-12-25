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
}

export const restPose = (): Pose => ({
  yaw: 0, pitch: 0, roll: 0, lean: 0, bow: 0, gazeX: 0, gazeY: 0,
  leftLid: 0.64, rightLid: 0.64, squint: 0.3, pupil: 0.435,
  dragX: 0, dragY: 0, breath: 0,
});
