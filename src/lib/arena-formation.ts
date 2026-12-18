// Formation maths for the 3D lobby arena.
//
// Positions players so characters stay readable and never pile on top of each
// other, across 1 to 100 participants. Coordinates are in Three.js world space
// (x right, y up, z depth — negative z is further from the camera).

export type ArenaPosition = { x: number; y: number; z: number; scale: number };

type FormationOpts = { count: number; viewportWidth: number };

export function formationPositions({ count, viewportWidth }: FormationOpts): ArenaPosition[] {
  if (count <= 0) return [];

  // Mobile screens need smaller, tighter characters.
  const isMobile = viewportWidth < 640;

  if (count <= 8) {
    // 1–8: single arc facing the camera, large characters.
    const scale = isMobile ? 0.85 : 1;
    const radius = isMobile ? 2.6 : 3.4;
    const span = isMobile ? 1.4 : 1.7; // radians across the arc
    const start = -span / 2;
    return Array.from({ length: count }, (_, i) => {
      const t = count === 1 ? 0 : i / (count - 1);
      const angle = start + t * span;
      return {
        x: Math.sin(angle) * radius,
        y: 0,
        z: -Math.cos(angle) * (radius * 0.65),
        scale,
      };
    });
  }

  if (count <= 20) {
    // 9–20: two-row arc formation.
    const frontCount = Math.ceil(count * 0.55);
    const backCount = count - frontCount;
    const scale = isMobile ? 0.72 : 0.85;
    const frontRadius = isMobile ? 2.4 : 3.0;
    const backRadius = isMobile ? 3.6 : 4.6;
    const positions: ArenaPosition[] = [];
    const row = (n: number, radius: number, offset: number) =>
      Array.from({ length: n }, (_, i) => {
        const t = n === 1 ? 0 : i / (n - 1);
        const angle = -1.05 + t * 2.1 + offset;
        return {
          x: Math.sin(angle) * radius,
          y: 0,
          z: -Math.cos(angle) * (radius * 0.6) - 0.9,
          scale,
        };
      });
    positions.push(...row(frontCount, frontRadius, 0));
    positions.push(...row(backCount, backRadius, 0.15));
    return positions;
  }

  if (count <= 50) {
    // 21–50: multi-row grid, medium characters.
    const scale = isMobile ? 0.55 : 0.7;
    const cols = 8;
    const rows = Math.ceil(count / cols);
    const sx = isMobile ? 1.25 : 1.55;
    const sz = isMobile ? 1.45 : 1.85;
    return Array.from({ length: count }, (_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      return {
        x: (col - (cols - 1) / 2) * sx,
        y: 0,
        z: -row * sz,
        scale,
      };
    });
  }

  // 51–100: dense compact grid, small characters.
  const scale = isMobile ? 0.42 : 0.5;
  const cols = 10;
  const sx = isMobile ? 0.95 : 1.15;
  const sz = isMobile ? 1.1 : 1.35;
  return Array.from({ length: count }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      x: (col - (cols - 1) / 2) * sx,
      y: 0,
      z: -row * sz,
      scale,
    };
  });
}
