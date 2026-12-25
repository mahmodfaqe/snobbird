import { DataTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';
import { random } from '../../shared/random.ts';

const SIZE = 256;

/** Random values that the shaders blend into smooth noise with one lookup. */
export function noiseTexture(): DataTexture {
  const rand = random(3);
  const data = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(rand() * 256);
  const texture = new DataTexture(data, SIZE, SIZE, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export const NOISE = /* glsl */ `
uniform sampler2D uNoise;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return textureLod(uNoise, (i + f + 0.5) / ${SIZE.toFixed(1)}, 0.0).r;
}
float fbm(vec2 p) {
  const mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  float s = 0.5 * noise(p);
  p = m * p + 17.3;
  s += 0.25 * noise(p);
  p = m * p + 17.3;
  s += 0.125 * noise(p);
  p = m * p + 17.3;
  s += 0.0625 * noise(p);
  p = m * p + 17.3;
  s += 0.03125 * noise(p);
  return s;
}
`;
