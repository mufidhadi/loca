let suppressed = false;

/**
 * Call right before launching an in-app system picker (camera / gallery) so the AppState
 * "background" transition it causes does not lock the app behind the LockScreen.
 */
export function suppressNextBackgroundLock() {
  suppressed = true;
}

/** Returns true once if the next background transition was caused by an in-app picker. */
export function consumeSuppressedBackgroundLock(): boolean {
  if (!suppressed) return false;
  suppressed = false;
  return true;
}

export function clearBackgroundLockSuppression() {
  suppressed = false;
}
