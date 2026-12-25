import { DataTexture, LinearFilter, RGBAFormat } from 'three';

/** Height of the waterline in the 1080 px frame. */
export const HORIZON = 846;

/** Frame heights the sky colours below are given for. */
const ROWS = [20, 90, 180, 280, 380, 480, 580, 660, 730, 790, 846];

/** Night, sunset and day, each at the left and the right edge of the frame. */
const COLUMNS: string[] = [
  '1c0710 2a0a12 34101a 340c14 511210 78200f a03208 b93d08 d85a08 f8760c ff8a18',
  '0a0308 14060c 220a10 340c0e 4e120e 6e1b0b 8b2809 a83a0b d4500c f8740f ff8414',
  '130510 230a10 3d1318 7a3028 a2462c c95f2e f0822f fda53a ffc85a ffdc78 ffd268',
  '08030a 0e050c 200b10 321114 45191b 4f1c1c 662a20 88361e ac4a22 b8501f 9c3c18',
  'b87a72 c08068 c4845e c08460 c08864 c88f62 cf955f d39a62 dba56c dcab74 cf9c68',
  '8f6a6e a07070 b47866 b4705a b46c52 bd7a5a b86e4c b8704a ac6442 9c5a3e 84503a',
];

/** Six columns wide, one texel per few pixels of height. */
export function skyRamp(): DataTexture {
  const height = 128;
  const data = new Uint8Array(COLUMNS.length * height * 4);
  COLUMNS.forEach((column, x) => {
    const stops = column.split(' ').map((hex) => [0, 2, 4].map((o) => parseInt(hex.slice(o, o + 2), 16)));
    for (let y = 0; y < height; y++) {
      const at = (y / (height - 1)) * HORIZON;
      let i = 0;
      while (i < ROWS.length - 2 && ROWS[i + 1] < at) i++;
      const t = Math.min(1, Math.max(0, (at - ROWS[i]) / (ROWS[i + 1] - ROWS[i])));
      for (let c = 0; c < 3; c++) {
        data[(y * COLUMNS.length + x) * 4 + c] = stops[i][c] + (stops[i + 1][c] - stops[i][c]) * t;
      }
      data[(y * COLUMNS.length + x) * 4 + 3] = 255;
    }
  });
  const texture = new DataTexture(data, COLUMNS.length, height, RGBAFormat);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Colour of the sky at a point of the frame. hour runs from 0 (night) over 1
 * (sunset) to 2 (day). Alpha is how clearly the stars come through.
 */
export const SKY = /* glsl */ `
uniform sampler2D uRamp;
uniform float uHour;
uniform float uTime;

vec3 ramp(float column, float y) {
  return texture2D(uRamp, vec2((column + 0.5) / 6.0, clamp(y / ${HORIZON.toFixed(1)}, 0.004, 0.996))).rgb;
}
vec3 hourly(vec3 night, vec3 sunset, vec3 day) {
  return uHour < 1.0 ? mix(night, sunset, uHour) : mix(sunset, day, uHour - 1.0);
}
float hourly(float night, float sunset, float day) {
  return uHour < 1.0 ? mix(night, sunset, uHour) : mix(sunset, day, uHour - 1.0);
}
vec2 sun() {
  return vec2(hourly(905.0, 280.0, -240.0), hourly(842.0, 792.0, 640.0));
}

vec4 sky(vec2 p) {
  float across = smoothstep(120.0, 1640.0, p.x);
  float y = p.y;
  vec3 c = hourly(
    mix(ramp(0.0, y), ramp(1.0, y), across),
    mix(ramp(2.0, y), ramp(3.0, y), across),
    mix(ramp(4.0, y), ramp(5.0, y), across));
  float h = max(0.0, (${HORIZON.toFixed(1)} - y) / 1080.0);
  float day = smoothstep(1.15, 1.95, uHour);
  float stars = smoothstep(0.16, 0.5, h) * (1.0 - day);

  // drifting clusters of the galaxy; they swing back, or a page left open would lose them
  float drift = uHour * 610.0 + 300.0 * sin(uTime / 187.5);
  vec2 g = (p - vec2(255.0 + drift, 120.0)) / 1080.0;
  g = mat2(0.8, 0.6, -0.6, 0.8) * g;
  float veil = fbm(g * vec2(4.4, 9.0) + 2.0);
  float band = exp(-pow((g.y + (veil - 0.5) * 0.16) / 0.066, 2.0)) * smoothstep(0.62, 0.1, abs(g.x));
  float core = smoothstep(0.44, 0.7, fbm(g * vec2(9.0, 15.0) + 11.0));
  vec2 k = (p - vec2(1455.0 + drift * 0.36, 90.0)) / 1080.0;
  float second = exp(-dot(k * vec2(2.6, 1.5), k * vec2(2.6, 1.5)) * 26.0) * fbm(k * 13.0 + 5.0);
  float strength = (1.0 - day) * hourly(1.0, 0.72, 0.0);
  c += (vec3(0.46, 0.09, 0.2) * band * (0.35 + veil * 0.9) + vec3(0.72, 0.32, 0.4) * band * core) * strength;
  c += vec3(0.4, 0.1, 0.3) * second * strength * 1.1;

  // clouds on a flat layer overhead, so they close up towards the horizon
  float lean = 1.0 / (h + 0.17);
  vec2 q = vec2((p.x - 960.0) / 1080.0 * lean * 0.9 - uTime * 0.012 - uHour * 1.3, lean * 1.25);
  float body = fbm(q * vec2(1.0, 1.35) + fbm(q * 1.6) * 0.75);
  float fine = fbm(q * vec2(3.4, 4.6) + 4.0);
  float mass = body * 0.78 + fine * 0.3;
  float cover = smoothstep(hourly(0.55, 0.47, 0.46), hourly(0.72, 0.66, 0.62), mass);
  float reach = hourly(
    smoothstep(0.34, 0.02, h),
    mix(smoothstep(0.42, 0.05, h), smoothstep(0.7, 0.36, h), smoothstep(700.0, 1500.0, p.x)),
    smoothstep(0.0, 0.2, h) * 0.95 + 0.25);
  cover *= clamp(reach, 0.0, 1.0);
  float toSun = exp(-length((p - sun()) / vec2(1300.0, 620.0)) * 1.5);
  float edge = smoothstep(0.7, 0.44, mass);
  vec3 shade = hourly(vec3(0.33, 0.07, 0.04), vec3(0.24, 0.06, 0.06), vec3(0.62, 0.4, 0.37));
  vec3 lit = hourly(vec3(0.98, 0.44, 0.08), vec3(0.86, 0.38, 0.17), vec3(1.0, 0.76, 0.55));
  vec3 cloud = mix(shade, lit, clamp(edge * 0.75 + toSun * 0.8 + (fine - 0.46) * 1.3, 0.0, 1.0));
  c = mix(c, cloud, cover * hourly(0.72, 0.8, 0.78));
  stars *= 1.0 - cover;

  // the sun and the light around it
  vec2 s = p - sun();
  float d = length(s * vec2(1.0, 1.12));
  float low = smoothstep(900.0, 500.0, y);
  vec3 halo = hourly(vec3(1.0, 0.62, 0.1), vec3(1.0, 0.72, 0.26), vec3(1.0, 0.8, 0.6));
  c += halo * exp(-d / hourly(200.0, 165.0, 260.0)) * hourly(0.8, 0.66, 0.2) * low;
  c = mix(c, vec3(1.0, 0.97, 0.84), smoothstep(74.0, 16.0, d) * hourly(0.0, 0.98, 0.0));

  // hills far off to the right
  float ridge = 838.0 - 34.0 * fbm(vec2(p.x * 0.0042 + 3.0, 1.5)) * smoothstep(1040.0, 1560.0, p.x)
    - 12.0 * fbm(vec2(p.x * 0.014, 7.5)) * smoothstep(1000.0, 1500.0, p.x);
  float hill = smoothstep(-1.5, 1.5, y - ridge) * smoothstep(1000.0, 1180.0, p.x);
  c = mix(c, hourly(vec3(0.42, 0.09, 0.03), vec3(0.4, 0.13, 0.07), vec3(0.45, 0.27, 0.2)), hill * 0.72);
  return vec4(c, stars * (1.0 - hill));
}
`;
