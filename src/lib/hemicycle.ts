export type SeatPoint = { x: number; y: number };

/**
 * Lays out n seats as a parliament hemicycle on a unit half-circle (x in [-1, 1], y in [-1, 0]).
 * Seats are ordered left to right by angle, so consecutive seats form wedge-shaped blocks.
 */
export function hemicycle(n: number): { points: SeatPoint[]; dot: number } {
  const rows = Math.max(3, Math.min(9, Math.round(Math.sqrt(n) / 1.65)));
  const r0 = 0.42;
  const radii = Array.from({ length: rows }, (_, i) => r0 + ((1 - r0) * i) / (rows - 1));
  const sum = radii.reduce((a, b) => a + b, 0);

  const counts = radii.map(r => Math.max(1, Math.round((n * r) / sum)));
  let diff = n - counts.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; diff !== 0; i = (i - 1 + rows) % rows) {
    const step = diff > 0 ? 1 : -1;
    if (counts[i] + step < 1) continue;
    counts[i] += step;
    diff -= step;
  }

  const seats: { a: number; r: number }[] = [];
  radii.forEach((r, i) => {
    const k = counts[i];
    for (let j = 0; j < k; j++) seats.push({ a: k === 1 ? Math.PI / 2 : Math.PI * (1 - j / (k - 1)), r });
  });
  seats.sort((p, q) => q.a - p.a || p.r - q.r);

  const radial = (1 - r0) / (rows - 1);
  const arc = Math.min(...radii.map((r, i) => (Math.PI * r) / Math.max(1, counts[i] - 1)));

  return {
    points: seats.map(({ a, r }) => ({ x: r * Math.cos(a), y: -r * Math.sin(a) })),
    dot: Math.min(radial, arc) * 0.42,
  };
}
