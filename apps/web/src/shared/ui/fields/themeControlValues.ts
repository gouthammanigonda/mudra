/** Values remain independent of the vendor UI and its display formatting. */
export function isOpaqueHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export function assertSliderValue(value: number, min: number, max: number, step: number): void {
  if (
    ![value, min, max, step].every(Number.isSafeInteger) ||
    step <= 0 ||
    min >= max ||
    value < min ||
    value > max ||
    (value - min) % step !== 0 ||
    (max - min) % step !== 0
  ) {
    throw new Error('Slider requires a bounded integer step and value');
  }
}
