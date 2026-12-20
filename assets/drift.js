// Heights in dome radii. Leave a shallow saddle at the centre for the photo.
export function driftHeight(x, z) {
  const r = Math.hypot(x, z);
  const mound = (cx, cz, width) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (width * width));
  const banks = .066 * mound(-.49, .19, .21) + .044 * mound(.46, -.19, .23)
    + .047 * mound(.26, .48, .19) + .018 * mound(-.06, -.51, .24);
  const ripples = .006 * Math.sin(19 * x + 5 * z) * Math.cos(16 * z - 4 * x)
    + .0038 * Math.sin(41 * x - 27 * z) * Math.cos(35 * z)
    + .0024 * Math.sin(74 * x + 59 * z) * Math.cos(61 * x - 42 * z);
  const edge = Math.max(0, (r - .625) / .08);
  return .649 + banks + ripples - .019 * edge * edge;
}
