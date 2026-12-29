import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, LinearFilter, Mesh, OrthographicCamera,
  PlaneGeometry, Points, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderer, WebGLRenderTarget,
  type IUniform,
} from 'three';
import { random } from '../../shared/random.ts';
import type { TreeParts } from './arrange.ts';
import { NOISE, noiseTexture } from './noise.ts';
import { HORIZON, SKY, skyRamp } from './sky.ts';
import { paintTree, PLOT } from './tree.ts';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** uView: frame x and y of the top left corner, then frame pixels across and down. */
const FRAME = /* glsl */ `
uniform vec4 uView;
varying vec2 vUv;
vec2 framePoint() {
  return uView.xy + vec2(vUv.x, 1.0 - vUv.y) * uView.zw;
}
`;

const EMBERS = 90;
/** seconds until the last spark of a name has gone out */
const NAME_LASTS = 7.5;

export class Grove {
  private readonly renderer: WebGLRenderer;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly skyScene = new Scene();
  private readonly mainScene = new Scene();
  private readonly skyTarget: WebGLRenderTarget;
  private readonly view = new Vector4(0, 0, 1920, 1080);
  private readonly uniforms: Record<string, IUniform>;
  private readonly dots: Points[] = [];
  private name: Points<BufferGeometry, ShaderMaterial> | null = null;
  private nameAge = 0;
  private pan = 0;
  private panTo = 0;
  private gust = 0;
  private wide = 1;
  private high = 1;

  constructor(canvas: HTMLCanvasElement) {
    // without a graphics card a picture takes seconds, and the page is better off with the still one
    this.renderer = new WebGLRenderer({
      canvas, antialias: false, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true,
    });
    this.renderer.autoClear = false;
    this.skyTarget = new WebGLRenderTarget(8, 8, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.uniforms = {
      uView: { value: this.view },
      uNoise: { value: noiseTexture() },
      uRamp: { value: skyRamp() },
      uHour: { value: 0 },
      uTime: { value: 0 },
      uSky: { value: this.skyTarget.texture },
      uTree: { value: null },
      uPlot: { value: new Vector4(PLOT.x, PLOT.y, PLOT.width, PLOT.height) },
      uPan: { value: 0 },
      uGrown: { value: 0 },
      uGust: { value: 0 },
      uPixel: { value: new Vector2(1, 1) },
    };
    const plane = new PlaneGeometry(2, 2);
    const sky = new Mesh(plane, new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      depthTest: false,
      depthWrite: false,
      fragmentShader: /* glsl */ `
        ${NOISE}
        ${FRAME}
        ${SKY}
        uniform float uPan;
        void main() {
          vec2 p = framePoint();
          p.x += uPan * 10.0;
          p.y = min(p.y, ${HORIZON.toFixed(1)});
          gl_FragColor = sky(p);
        }
      `,
    }));
    sky.frustumCulled = false;
    this.skyScene.add(sky);

    const main = new Mesh(plane, new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      depthTest: false,
      depthWrite: false,
      fragmentShader: /* glsl */ `
        ${NOISE}
        ${FRAME}
        uniform sampler2D uSky;
        uniform sampler2D uTree;
        uniform vec4 uPlot;
        uniform float uHour;
        uniform float uTime;
        uniform float uPan;
        uniform float uGrown;
        uniform vec2 uPixel;
        uniform float uGust;

        float hourly(float night, float sunset, float day) {
          return uHour < 1.0 ? mix(night, sunset, uHour) : mix(sunset, day, uHour - 1.0);
        }
        vec3 hourly(vec3 night, vec3 sunset, vec3 day) {
          return uHour < 1.0 ? mix(night, sunset, uHour) : mix(sunset, day, uHour - 1.0);
        }
        vec4 skyAt(vec2 p) {
          vec2 t = (p - uView.xy) / uView.zw;
          return texture2D(uSky, vec2(t.x, 1.0 - t.y));
        }

        float starLayer(vec2 p, float size, float density, float bright) {
          vec2 q = p / size;
          vec2 cell = floor(q);
          float seed = hash(cell + size);
          if (seed > density) return 0.0;
          vec2 at = cell + 0.2 + 0.6 * vec2(hash(cell + 3.7), hash(cell + 9.1));
          float d = length(q - at) * size;
          float r = 0.75 + bright * hash(cell + 5.3);
          float shimmer = 0.72 + 0.28 * sin(uTime * (0.6 + 2.2 * hash(cell + 1.9)) + seed * 900.0);
          return smoothstep(r + 0.7, r - 0.5, d) * shimmer * (0.45 + 0.55 * hash(cell + 7.7));
        }

        vec4 treeAt(vec2 p, float blur) {
          vec2 t = (p - uPlot.xy) / uPlot.zw;
          vec2 e = smoothstep(vec2(0.0), vec2(0.006), t) * smoothstep(vec2(1.0), vec2(0.994), t);
          vec2 q = clamp(t, 0.0, 1.0);
          return texture2D(uTree, vec2(q.x, 1.0 - q.y), blur) * e.x * e.y;
        }

        /** Rocks that break the surface, denser at both sides. */
        float stones(vec2 p, float depth) {
          float slope = max(depth, 0.0) / 234.0;
          float x = p.x + uPan * 8.0;
          float side = smoothstep(330.0, 1000.0, abs(x - 860.0));
          vec2 k = vec2(x * 0.0105 / (0.62 + slope * 0.5), depth * 0.062 / (0.42 + slope));
          float f = fbm(k + 31.0) + 0.42 * (noise(vec2(x * 0.0031, depth * 0.021 / (0.4 + slope)) + 9.0) - 0.5);
          f += side * 0.17 - 0.17 - smoothstep(0.6, 1.0, slope) * 0.08;
          return smoothstep(0.545, 0.565, f) * smoothstep(1.0, 9.0, depth);
        }

        vec3 relight(vec3 c) {
          vec3 lit = c * hourly(vec3(1.0, 0.8, 0.7), vec3(1.0), vec3(1.03, 1.04, 1.12));
          float grey = dot(lit, vec3(0.32, 0.5, 0.18));
          return mix(lit, vec3(grey), hourly(-0.04, 0.0, 0.2)) * hourly(0.96, 1.0, 1.06);
        }

        void main() {
          vec2 p = framePoint();
          vec3 c;
          float near = uPan * 4.0;
          // starts a few pixels above the waterline, under the sky: at the edge of a branch the
          // graphics card guesses how blurred the reflection is, and that guess is a dark line
          if (p.y > ${HORIZON.toFixed(1)} - 3.0 / uPixel.x) {
            float depth = p.y - ${HORIZON.toFixed(1)};
            float slope = depth / 234.0;
            float wave = fbm(vec2(p.x * 0.0052, depth * 0.075 / (0.35 + slope) - uTime * 0.22)) - 0.5;
            float ripple = noise(vec2(p.x * 0.016 / (0.4 + slope), depth * 0.32 / (0.3 + slope) - uTime * 0.75)) - 0.5;
            float shift = wave * (10.0 + 90.0 * slope) + ripple * (3.0 + 26.0 * slope);
            vec2 m = vec2(p.x + ripple * (8.0 + 46.0 * slope), ${HORIZON.toFixed(1)} - depth * 1.42 - 5.0 + shift);
            m.y = min(m.y, ${HORIZON.toFixed(1)} - 1.0);
            c = skyAt(m).rgb;
            float trunk = smoothstep(300.0, 120.0, abs(p.x - 912.0));
            vec4 t = treeAt(vec2(m.x + near, m.y + 18.0), 3.2) * uGrown * mix(0.62, 1.0, trunk);
            c = relight(t.rgb) * mix(0.34, 0.5, trunk) + c * (1.0 - t.a);
            c *= mix(vec3(0.94, 0.9, 0.88), vec3(0.56, 0.42, 0.36), slope);
            c = mix(c, c * vec3(0.86, 0.6, 0.55), smoothstep(700.0, 1700.0, p.x) * 0.6);
            c += hourly(vec3(0.7, 0.24, 0.05), vec3(0.8, 0.42, 0.14), vec3(0.22, 0.13, 0.09)) * smoothstep(0.16, 0.5, ripple + wave * 0.6) * 0.2 * (1.0 - slope * 0.5);

            // wet stones, denser at both sides
            float rock = stones(p, depth);
            float above = stones(p - vec2(2.0, 4.0 + 5.0 * slope), depth - 4.0 - 5.0 * slope);
            float crest = clamp(rock - above, 0.0, 1.0);
            float grit = fbm(p * vec2(0.05, 0.11));
            vec3 stone = vec3(0.028, 0.008, 0.01) + hourly(vec3(0.2, 0.055, 0.02), vec3(0.17, 0.06, 0.035), vec3(0.13, 0.08, 0.065)) * smoothstep(0.42, 0.72, grit);
            stone += hourly(vec3(0.75, 0.27, 0.08), vec3(0.62, 0.26, 0.13), vec3(0.5, 0.33, 0.25)) * crest * (0.1 + grit * 0.55);
            c = mix(c, stone, rock);
          }
          if (p.y < ${HORIZON.toFixed(1)}) {
            vec4 s = skyAt(p);
            c = s.rgb;
            vec2 q = p + vec2(uPan * 10.0 - uHour * 420.0 - uTime * 1.5, uHour * 26.0);
            float a = 0.24;
            q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
            float star = starLayer(q, 15.0, 0.34, 0.35) * 0.6
              + starLayer(q + 40.0, 31.0, 0.42, 0.9) * 0.9
              + starLayer(q + 90.0, 88.0, 0.4, 1.7);
            c += vec3(1.0, 0.93, 0.88) * star * s.a;

            // the ring that hangs over the crown
            vec2 ring = p - vec2(mix(1752.0, 1300.0, smoothstep(0.0, 1.0, uHour)), mix(154.0, 236.0, smoothstep(0.0, 1.0, uHour)));
            float rd = abs(length(ring) - 70.0);
            float turn = atan(ring.y, ring.x);
            float glowRing = exp(-rd * 0.62) + exp(-rd * 0.085) * 0.22;
            float beads = 0.62 + 0.38 * sin(turn * 2.0 + 0.8) + 1.5 * exp(-pow((turn - 1.75) * 9.0, 2.0)) + 1.2 * exp(-pow((turn + 0.15) * 12.0, 2.0));
            c += vec3(1.0, 0.62, 0.28) * glowRing * beads * 0.82 * (1.0 - smoothstep(1.0, 1.35, uHour));
          }

          // crown sways, trunk stands
          float loose = smoothstep(120.0, 640.0, length((p - vec2(915.0, 760.0)) * vec2(1.0, 0.92)));
          float breeze = 1.0 + uGust * 2.6;
          vec2 sway = vec2(
            sin(uTime * 0.9 + p.x * 0.011 + p.y * 0.017) * 1.5 + sin(uTime * 1.7 + p.x * 0.031) * 0.7,
            sin(uTime * 1.2 + p.x * 0.019) * 0.8) * loose * breeze;
          vec4 t = treeAt(p + vec2(near, 0.0) + sway, 0.0);
          vec2 origin = (p - vec2(915.0, 700.0)) / vec2(760.0, 620.0);
          float grown = smoothstep(0.0, 0.16, uGrown * 1.3 - length(origin) - (fbm(p * 0.02) - 0.5) * 0.24);
          t *= grown;
          c = relight(t.rgb) + c * (1.0 - t.a);

          // light spilling over the crown from the sun
          vec2 sunAt = vec2(hourly(905.0, 280.0, -240.0), hourly(800.0, 792.0, 640.0));
          float spill = exp(-length((p - sunAt) * vec2(1.0, 1.25)) / hourly(210.0, 230.0, 420.0));
          c += hourly(vec3(0.9, 0.42, 0.06), vec3(0.95, 0.5, 0.16), vec3(0.4, 0.26, 0.18)) * spill * hourly(0.16, 0.3, 0.2);

          vec2 e = (vUv - 0.5) * vec2(1.0, 0.92);
          c *= 1.0 - dot(e, e) * 0.5;
          c += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 160.0;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    }));
    main.frustumCulled = false;
    this.mainScene.add(main);
  }

  /**
   * Heavy part: a worker arranges the tree while the shaders compile. Done once, and
   * again when the browser has taken the graphics memory back and returned it.
   */
  async plant(width: number, dense: number): Promise<void> {
    this.dots.splice(0).forEach((points) => {
      points.removeFromParent();
      points.geometry.dispose();
    });
    const worker = new Worker(new URL('./tree.worker.ts', import.meta.url), { type: 'module' });
    const arranged = new Promise<TreeParts>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<TreeParts>) => resolve(e.data);
      worker.onerror = (e) => reject(new Error(e.message));
      worker.postMessage(dense);
    });
    const [parts] = await Promise.all([
      arranged,
      this.renderer.compileAsync(this.skyScene, this.flat),
      this.renderer.compileAsync(this.mainScene, this.flat),
    ]);
    worker.terminate();
    const most = Math.min(width, this.renderer.capabilities.maxTextureSize);
    this.uniforms.uTree.value = await paintTree(this.renderer, this.uniforms.uNoise, parts, most);
    this.addDots(parts.sparks);
    await this.renderer.compileAsync(this.mainScene, this.flat);
  }

  private addDots(sparks: Float32Array): void {
    const rand = random(77);
    const place: number[] = [];
    const trait: number[] = [];
    const push = (x: number, y: number, size: number, kind: number): void => {
      place.push(x, y, 0);
      trait.push(rand(), size, kind);
    };
    for (let i = 0; i < sparks.length; i += 2) push(sparks[i], sparks[i + 1], 2.2 + rand() * rand() * 7, 0);
    for (let i = 0; i < EMBERS; i++) push(rand() * 1920, rand() * 1000, 3 + rand() * rand() * 15, 1);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(place, 3));
    g.setAttribute('trait', new Float32BufferAttribute(trait, 3));
    const points = new Points(g, new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 trait;
        uniform vec4 uView;
        uniform float uTime;
        uniform float uHour;
        uniform float uPan;
        uniform float uGrown;
        uniform float uGust;
        uniform vec2 uPixel;
        varying float vGlow;
        varying float vKind;
        void main() {
          vec2 p = position.xy;
          float glow;
          if (trait.z < 0.5) {
            p.x -= uPan * 4.0;
            float beat = sin(uTime * (0.7 + trait.x * 1.9) + trait.x * 640.0);
            glow = smoothstep(0.1, 1.0, beat) * smoothstep(0.55, 1.0, uGrown) * mix(1.0, 0.35, smoothstep(1.2, 2.0, uHour));
          } else {
            float life = fract(trait.x * 7.0 + uTime * (0.011 + trait.x * 0.02) * (1.0 + uGust * 2.0));
            p.x += sin(uTime * 0.32 + trait.x * 60.0) * 46.0 + life * 230.0 - 115.0 - uPan * 16.0;
            p.y = mix(position.y + 260.0, position.y - 300.0, life);
            glow = smoothstep(0.0, 0.2, life) * smoothstep(1.0, 0.65, life) * (0.35 + uGust);
            glow *= mix(1.0, 0.5, smoothstep(1.2, 2.0, uHour));
          }
          vGlow = glow;
          vKind = trait.z;
          vec2 t = (p - uView.xy) / uView.zw;
          gl_Position = vec4(t.x * 2.0 - 1.0, 1.0 - t.y * 2.0, 0.0, 1.0);
          gl_PointSize = max(1.5, trait.y * 2.6 * uPixel.x);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        varying float vKind;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-d * d * 9.0) + exp(-d * d * 2.4) * 0.28 * (1.0 - d);
          vec3 c = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.5, 0.17), vKind);
          gl_FragColor = vec4(c * max(0.0, a) * vGlow, 1.0);
        }
      `,
    }));
    points.frustumCulled = false;
    points.renderOrder = 2;
    this.dots.push(points);
    this.mainScene.add(points);
  }

  layout(width: number, height: number, pixelRatio: number): void {
    this.wide = width;
    this.high = height;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    const portrait = width / height < 1.1;
    const scale = portrait
      ? Math.max(width / 1130, height / 1750)
      : Math.max(width / 1920, height / 1080);
    const w = width / scale;
    const h = height / scale;
    const x = portrait ? 905 - w / 2 : (1920 - w) / 2;
    const y = portrait ? HORIZON - h * 0.56 : Math.min(0, 1080 - h) + Math.max(0, 1080 - h) * 0.35;
    this.view.set(x, y, w, h);
    (this.uniforms.uPixel.value as Vector2).set(scale * pixelRatio, 1);
    const small = Math.min(1, 900 / Math.max(width, height)) * Math.min(1.25, pixelRatio);
    this.skyTarget.setSize(Math.round(width * small), Math.round(height * small));
  }

  /** Pointer position across the window, -1 to 1. */
  lean(x: number): void {
    this.panTo = x;
  }

  blow(): void {
    this.gust = 1;
  }

  /** Whether the graphics card is given many sparks at once. */
  get fine(): boolean {
    return this.wide > 900;
  }

  /** Sparks at the given places, x and y in pixels of the canvas, that light up and rise into the crown. */
  burn(places: Float32Array): void {
    this.endName();
    const { x, y, z: across, w: down } = this.view;
    const many = places.length / 2;
    const place = new Float32Array(many * 3);
    const trait = new Float32Array(many * 2);
    for (let i = 0; i < many; i++) {
      place[i * 3] = x + (places[i * 2] / this.wide) * across;
      place[i * 3 + 1] = y + (places[i * 2 + 1] / this.high) * down;
      place[i * 3 + 2] = places[i * 2] / this.wide;
      trait[i * 2] = Math.random();
      trait[i * 2 + 1] = 0.8 + Math.random() ** 3 * 2.6;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(place, 3));
    g.setAttribute('trait', new Float32BufferAttribute(trait, 2));
    const name = new Points(g, new ShaderMaterial({
      uniforms: { ...this.uniforms, uAge: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 trait;
        uniform vec4 uView;
        uniform vec2 uPixel;
        uniform float uAge;
        varying float vGlow;
        varying float vHeat;
        void main() {
          float own = trait.x;
          float lit = smoothstep(0.0, 0.5, uAge - position.z * 0.7 - own * 0.3);
          float fly = max(0.0, uAge - 1.9 - position.z * 1.5 - own * 0.8);
          float t = clamp(fly / (2.0 + own), 0.0, 1.0);
          vec2 p = position.xy;
          vec2 crown = vec2(uView.x + uView.z * 0.5 + (fract(own * 91.0) - 0.5) * 860.0, 330.0 + (fract(own * 53.0) - 0.5) * 380.0);
          p = mix(p, crown, t * t * 0.9);
          p.x += sin(fly * (1.7 + own * 2.2) + own * 50.0) * 34.0 * t;
          p.y -= sin(fly * (1.3 + own) + own * 20.0) * 20.0 * t + 40.0 * t;
          float shimmer = 0.74 + 0.26 * sin(uAge * (5.0 + own * 9.0) + own * 300.0);
          vGlow = lit * shimmer * (1.0 - smoothstep(0.55, 1.0, t));
          vHeat = t;
          vec2 at = (p - uView.xy) / uView.zw;
          gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
          gl_PointSize = max(2.0, (2.6 + trait.y * (1.6 + t * 3.0)) * uPixel.x * 1.5);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        varying float vHeat;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-d * d * 5.0) * (1.0 - d * 0.6);
          vec3 c = mix(vec3(1.0, 0.8, 0.52), vec3(1.0, 0.36, 0.1), smoothstep(0.0, 0.7, vHeat));
          gl_FragColor = vec4(c * max(0.0, a) * vGlow, 1.0);
        }
      `,
    }));
    name.frustumCulled = false;
    name.renderOrder = 3;
    this.name = name;
    this.nameAge = 0;
    this.mainScene.add(name);
  }

  private endName(): void {
    if (!this.name) return;
    this.name.removeFromParent();
    this.name.geometry.dispose();
    this.name.material.dispose();
    this.name = null;
  }

  render(time: number, dt: number, hour: number, grown: number): void {
    this.pan += (this.panTo - this.pan) * (1 - Math.exp(-dt * 2.4));
    this.gust *= Math.exp(-dt * 0.55);
    this.uniforms.uTime.value = time;
    this.uniforms.uHour.value = hour;
    this.uniforms.uPan.value = this.pan;
    this.uniforms.uGrown.value = grown;
    this.uniforms.uGust.value = this.gust;
    if (this.name) {
      this.nameAge += dt;
      this.name.material.uniforms.uAge.value = this.nameAge;
      if (this.nameAge > NAME_LASTS) this.endName();
    }
    this.renderer.setRenderTarget(this.skyTarget);
    this.renderer.render(this.skyScene, this.flat);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.mainScene, this.flat);
  }

  get size(): { width: number; height: number } {
    return { width: this.wide, height: this.high };
  }
}
