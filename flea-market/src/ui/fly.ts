/**
 * The mascot: a cartoon fly in a flat cap, the stallholder's helper, drawn pixel by pixel by us (no generated art).
 * 24×24 pixels, scaled up crisp. Letters: . empty, k outline, b body, g body light, W wing edge, w wing,
 * R eye rim, r eye, p pupil, h eye shine, c cap, C cap shade.
 */
const FLY = [
  '........................',
  '........................',
  '........kkkkkkk.........',
  '...WWWWkccCCccckWWWWW...',
  '..WwwwkccccccccckkkwwW..',
  '..WwwwkccccccccCCCCkwW..',
  '.WwwwwwkkbbbbbbkkwwwwwW.',
  '..WwwwkRRRRbbRRRRkwwwW..',
  '..WwwkRrhrrRRhrrrRkwwW..',
  '...WWkRrrprRrrprrRkWW...',
  '.....kRrrprRrrprrRk.....',
  '.....kRrrrrRRrrrrRk.....',
  '.....kbRrrRbbRrrRbk.....',
  '......kbRRbbbbRRbk......',
  '......kbbkbbbbkbbk......',
  '......kbbbkkkkbbbk......',
  '.......kkkbbbbkkk.......',
  '......kbgbbbbbbbbk......',
  '......kbgbbbbbbbbk......',
  '.......kbbbbbbbbk.......',
  '.......kbbbbbbbbk.......',
  '........kbbbbbbk........',
  '........kkkkkkkk........',
  '.......k..k..k..k.......',
];

const COLORS: Record<string, string> = {
  k: '#1b1b25',
  b: '#3f4656',
  g: '#6a7487',
  W: '#7fa8c9',
  w: '#d9efff',
  R: '#6e1820',
  r: '#d23b45',
  p: '#2a0d12',
  h: '#ffffff',
  c: '#5c8a43',
  C: '#34572a',
};

export const FLY_SIZE = FLY.length;

/** Draws the fly onto `ctx` at (x, y), `scale` screen pixels per fly pixel. */
export function drawFly(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  FLY.forEach((row, j) => {
    [...row].forEach((c, i) => {
      const color = COLORS[c];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
    });
  });
}

/** A canvas with the fly, `scale` times its pixel size. */
export function flyCanvas(scale: number, className = 'fly'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = FLY_SIZE * scale;
  c.className = className;
  drawFly(c.getContext('2d')!, 0, 0, scale);
  return c;
}

/** Every row the same width: a check for whoever redraws the fly. */
export function flyIsValid(): boolean {
  return FLY.every((r) => r.length === FLY_SIZE) && FLY.join('').split('').every((c) => c === '.' || c in COLORS);
}
