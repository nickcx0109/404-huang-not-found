/**
 * Where the crosshair points (yaw, pitch in radians): the lying view's when a viewPose has one (DownedCamera), else the
 * controller's own look. Roll turns the picture around the crosshair, and the shake never moved the aim, so both are left out.
 */
export function shownLook(controller) {
  return controller.viewPose?.shownLook?.(controller) ?? controller;
}
