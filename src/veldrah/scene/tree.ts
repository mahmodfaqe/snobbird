import {
  CanvasTexture, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera,
  PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type IUniform, type Texture,
  type WebGLRenderer,
} from 'three';
import { random } from '../../shared/random.ts';
import type { TreeParts } from './arrange.ts';
import { NOISE } from './noise.ts';

/** Part of the 1920 x 1080 frame that the baked picture covers. */
export const PLOT = { x: 120, y: 84, width: 1480, height: 840 };

/** Little sprays of flowers, sixteen of them, in shades of grey for tinting. */
function flowerAtlas(): CanvasTexture {
  const cell = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cell * 4;
  const c = canvas.getContext('2d')!;
  const rand = random(5);
  for (let i = 0; i < 16; i++) {
    c.save();
    c.beginPath();
    c.rect((i % 4) * cell, Math.floor(i / 4) * cell, cell, cell);
    c.clip();
    c.translate((i % 4) * cell + cell / 2, Math.floor(i / 4) * cell + cell / 2);
    const flowers = 3 + Math.floor(rand() * 3);
    for (let f = 0; f < flowers; f++) {
      const a = (f / flowers) * Math.PI * 2 + rand();
      const away = f === 0 ? 0 : 15 + rand() * 11;
      const size = 9 + rand() * 6;
      c.save();
      c.translate(Math.cos(a) * away, Math.sin(a) * away);
      c.rotate(rand() * Math.PI);
      c.scale(1, 0.62 + rand() * 0.38);
      for (let p = 0; p < 5; p++) {
        c.save();
        c.rotate((p / 5) * Math.PI * 2);
        const shade = 150 + rand() * 105;
        c.fillStyle = `rgb(${shade} ${shade} ${shade})`;
        c.beginPath();
        c.ellipse(size * 0.72, 0, size * 0.62, size * 0.42, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      c.fillStyle = 'rgb(92 92 92)';
      c.beginPath();
      c.arc(0, 0, size * 0.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    c.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  return texture;
}

function branches(parts: TreeParts, noise: IUniform<Texture>): Mesh {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('from', new InstancedBufferAttribute(parts.from, 3));
  g.setAttribute('to', new InstancedBufferAttribute(parts.to, 3));
  g.setAttribute('girth', new InstancedBufferAttribute(parts.girth, 4));
  g.instanceCount = parts.from.length / 3;
  const mesh = new Mesh(g, new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uNoise: noise },
    vertexShader: /* glsl */ `
      attribute vec3 from;
      attribute vec3 to;
      attribute vec4 girth;
      varying vec2 vAcross;
      varying vec2 vFrame;
      varying vec2 vDir;
      varying float vRadius;
      void main() {
        vec2 dir = normalize(to.xy - from.xy + vec2(1e-4));
        float t = position.y;
        float r = mix(girth.x, girth.y, t);
        vec3 p = mix(from, to, t);
        p.xy += dir * (t * 2.0 - 1.0) * r * 0.42;
        p.xy += vec2(-dir.y, dir.x) * position.x * r;
        vAcross = vec2(position.x, mix(girth.z, girth.w, t));
        vFrame = p.xy;
        vDir = dir;
        vRadius = r;
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, -p.y, p.z, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vAcross;
      varying vec2 vFrame;
      varying vec2 vDir;
      varying float vRadius;
      ${NOISE}
      void main() {
        float s = clamp(vAcross.x, -1.0, 1.0);
        vec3 n = vec3(vec2(-vDir.y, vDir.x) * s, sqrt(max(0.0, 1.0 - s * s)));
        float thick = smoothstep(2.0, 14.0, vRadius);
        float grain = fbm(vec2(s * vRadius * 0.24, vAcross.y * 0.035)) ;
        float ridge = 1.0 - abs(2.0 * fbm(vec2(s * vRadius * 0.17 + 7.0, vAcross.y * 0.018)) - 1.0);
        n = normalize(n + vec3((grain - 0.5) * 1.1, (ridge - 0.6) * 0.8, 0.0) * thick);
        float left = max(0.0, dot(n, normalize(vec3(-0.92, 0.12, 0.36))));
        float right = max(0.0, dot(n, normalize(vec3(0.94, 0.05, 0.3))));
        float top = max(0.0, dot(n, normalize(vec3(-0.1, -0.85, 0.5))));
        vec3 bark = mix(vec3(0.012, 0.003, 0.003), vec3(0.085, 0.019, 0.011), ridge * 0.75 + grain * 0.3);
        float low = smoothstep(600.0, 790.0, vFrame.y);
        float away = smoothstep(70.0, 260.0, abs(vFrame.x - 915.0));
        vec3 c = bark * (0.5 + 0.6 * top);
        c += vec3(0.5, 0.12, 0.035) * left * left * mix(0.1, 0.42, low) * (0.25 + ridge * 0.85);
        c += vec3(0.4, 0.085, 0.03) * right * right * mix(0.07, 0.3, low) * (0.25 + ridge * 0.75);
        c += vec3(0.16, 0.035, 0.014) * low * away * ridge * 0.5;
        c *= mix(1.0, (0.4 + 0.9 * smoothstep(0.38, 0.82, ridge)) * (0.3 + 0.7 * n.z), thick);
        gl_FragColor = vec4(pow(c, vec3(0.6)), 1.0);
      }
    `,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

function blossoms(parts: TreeParts): Mesh {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('spot', new InstancedBufferAttribute(parts.spot, 3));
  g.setAttribute('look', new InstancedBufferAttribute(parts.look, 3));
  g.setAttribute('tint', new InstancedBufferAttribute(parts.tint, 3));
  g.instanceCount = parts.spot.length / 3;
  const mesh = new Mesh(g, new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uAtlas: { value: flowerAtlas() } },
    vertexShader: /* glsl */ `
      attribute vec3 spot;
      attribute vec3 look;
      attribute vec3 tint;
      varying vec2 vUv;
      varying vec3 vTint;
      void main() {
        float s = sin(look.y);
        float c = cos(look.y);
        vec2 corner = mat2(c, s, -s, c) * position.xy * look.x;
        vUv = (vec2(mod(look.z, 4.0), floor(look.z / 4.0)) + position.xy * 0.48 + 0.5) / 4.0;
        vTint = tint;
        gl_Position = projectionMatrix * viewMatrix * vec4(spot.x + corner.x, -spot.y + corner.y, spot.z, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying vec3 vTint;
      void main() {
        vec4 t = texture2D(uAtlas, vUv);
        if (t.a < 0.42) discard;
        gl_FragColor = vec4(vTint * (0.42 + t.r * 0.8), 1.0);
      }
    `,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

/** Bank of earth and rock under the roots. */
function bank(noise: IUniform<Texture>): Mesh {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { uNoise: noise, uPlot: { value: [PLOT.x, PLOT.y, PLOT.width, PLOT.height] } },
    vertexShader: /* glsl */ `
      uniform vec4 uPlot;
      varying vec2 vFrame;
      void main() {
        vFrame = uPlot.xy + vec2(uv.x, 1.0 - uv.y) * uPlot.zw;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vFrame;
      ${NOISE}
      void main() {
        vec2 p = vFrame;
        float dx = p.x - 905.0;
        float swell = exp(-dx * dx / 66000.0);
        float far = exp(-pow(abs(dx) / 560.0, 4.0));
        float bumps = (fbm(vec2(p.x * 0.021, 3.5)) - 0.47) * 40.0 + (fbm(vec2(p.x * 0.085, 9.5)) - 0.47) * 13.0;
        float top = 884.0 - 74.0 * swell - 20.0 * far - bumps * (0.3 + 0.7 * far);
        float low = 868.0 + 26.0 * far + (fbm(vec2(p.x * 0.03, 30.5)) - 0.5) * 12.0;
        float a = smoothstep(-0.8, 0.8, p.y - top) * smoothstep(0.8, -0.8, p.y - low);
        if (a < 0.02) discard;
        float rock = fbm(p * vec2(0.045, 0.09) + 3.0);
        float crest = smoothstep(11.0, 0.0, p.y - top);
        vec3 c = mix(vec3(0.05, 0.014, 0.012), vec3(0.24, 0.075, 0.045), smoothstep(0.3, 0.75, rock));
        c += vec3(0.55, 0.19, 0.08) * crest * smoothstep(0.35, 0.7, rock) * 0.5;
        gl_FragColor = vec4(c * a, a);
      }
    `,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/** Paints the tree once into a picture that the scene then moves and lights. */
export async function paintTree(
  renderer: WebGLRenderer, noise: IUniform<Texture>, parts: TreeParts, width: number,
): Promise<Texture> {
  const scene = new Scene();
  const meshes = [bank(noise), branches(parts, noise), blossoms(parts)];
  scene.add(...meshes);
  const camera = new OrthographicCamera(
    PLOT.x, PLOT.x + PLOT.width, -PLOT.y, -(PLOT.y + PLOT.height), 0.1, 1200,
  );
  camera.position.z = 600;
  const target = new WebGLRenderTarget(width, Math.round((width * PLOT.height) / PLOT.width), {
    samples: 4,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });
  target.texture.anisotropy = 4;
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  for (const m of meshes) {
    m.geometry.dispose();
    (m.material as ShaderMaterial).dispose();
  }
  return target.texture;
}
