import * as THREE from 'three';

export interface WorldTextureSet {
  envMap: THREE.CubeTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function createEnvCubeTexture(): THREE.CubeTexture {
  const size = 256;
  const canvases: HTMLCanvasElement[] = [];

  for (let face = 0; face < 6; face++) {
    const [canvas, ctx] = makeCanvas(size, size);

    if (face === 2) {
      // +Y Top zenith sky
      const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.7);
      grad.addColorStop(0, '#1e64b4');
      grad.addColorStop(1, '#3b82d6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    } else if (face === 3) {
      // -Y Bottom ground bounce
      ctx.fillStyle = '#20262e';
      ctx.fillRect(0, 0, size, size);
    } else {
      // Side horizon faces (+X, -X, +Z, -Z)
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0.0, '#1e64b4');
      grad.addColorStop(0.42, '#5aa0e6');
      grad.addColorStop(0.53, '#b8d8f8');
      grad.addColorStop(0.56, '#dcebf7');
      grad.addColorStop(0.57, '#343d48');
      grad.addColorStop(1.0, '#181d24');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Add subtle city skyline silhouette on the horizon for realistic car body reflections
      ctx.fillStyle = '#26303d';
      for (let x = 0; x < size; x += 14) {
        const h = 12 + ((x * 37 + face * 53) % 38);
        ctx.fillRect(x, size * 0.56 - h, 12, h + 10);
      }
    }
    canvases.push(canvas);
  }

  const cubeTexture = new THREE.CubeTexture(canvases);
  cubeTexture.needsUpdate = true;
  return cubeTexture;
}

let cachedWorldTextures: WorldTextureSet | null = null;

/**
 * The game is a car overlay in every real city (Manhattan, San Francisco, Toronto, D.C.), so the
 * car only needs the 6-face reflection cube. The old facade/road canvas textures belonged to a
 * local Manhattan fallback that nothing uses any more; they were deleted so startup paints no
 * extra canvases and keeps no extra texture memory.
 */
export function generateWorldTextures(): WorldTextureSet {
  cachedWorldTextures ??= { envMap: createEnvCubeTexture() };
  return cachedWorldTextures;
}
