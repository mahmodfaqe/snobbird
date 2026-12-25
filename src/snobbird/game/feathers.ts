import {
  Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial,
  Shape, ShapeGeometry, Vector3,
} from 'three';
import { STUDIO } from '../bird/shaders.ts';

const MANY = 140;

interface Feather {
  at: Vector3;
  speed: Vector3;
  spin: Vector3;
  turn: Quaternion;
  size: number;
  life: number;
}

/** A pool of loose feathers that burst out of whatever was judged. */
export class Feathers {
  readonly mesh: InstancedMesh;
  private readonly pool: Feather[];
  private next = 0;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  private readonly step = new Quaternion();
  private readonly colour = new Color();

  constructor() {
    const s = new Shape();
    s.moveTo(0, -0.07);
    s.bezierCurveTo(0.028, -0.045, 0.03, 0.03, 0, 0.075);
    s.bezierCurveTo(-0.03, 0.03, -0.028, -0.045, 0, -0.07);
    const leaf = new ShapeGeometry(s, 8);
    const p = leaf.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getY(i) ** 2 * 3.4 - Math.abs(p.getX(i)) * 0.3);
    leaf.computeVertexNormals();
    this.mesh = new InstancedMesh(leaf, new ShaderMaterial({
      side: DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 tone;
        varying vec3 vNormal;
        varying vec3 vTone;
        void main() {
          vec4 world = instanceMatrix * vec4(position, 1.0);
          vNormal = normalize(mat3(instanceMatrix) * normal);
          vTone = tone;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vTone;
        ${STUDIO}
        void main() {
          vec3 n = normalize(vNormal);
          if (!gl_FrontFacing) n = -n;
          gl_FragColor = vec4(display(vTone * daylight(n, 0.5, 1.0) * 1.15), 1.0);
        }
      `,
    }), MANY);
    this.mesh.geometry.setAttribute('tone', new InstancedBufferAttribute(new Float32Array(MANY * 3).fill(1), 3));
    this.mesh.frustumCulled = false;
    // until something bursts they would all lie in one place, in full size
    this.mesh.visible = false;
    this.pool = Array.from({ length: MANY }, () => ({
      at: new Vector3(), speed: new Vector3(), spin: new Vector3(), turn: new Quaternion(), size: 1, life: 0,
    }));
  }

  burst(x: number, y: number, z: number, many: number, colours: number[]): void {
    const tone = this.mesh.geometry.getAttribute('tone') as InstancedBufferAttribute;
    for (let i = 0; i < many; i++) {
      const index = this.next;
      const f = this.pool[index];
      this.next = (this.next + 1) % MANY;
      const a = Math.random() * Math.PI * 2;
      const v = 0.6 + Math.random() * 1.7;
      f.at.set(x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06, z);
      f.speed.set(Math.cos(a) * v, Math.sin(a) * v + 0.7, (Math.random() - 0.4) * 0.8);
      f.spin.set(Math.random() * 9 - 4.5, Math.random() * 9 - 4.5, Math.random() * 9 - 4.5);
      f.turn.setFromAxisAngle(this.scale.set(Math.random(), Math.random(), Math.random()).normalize(), a);
      f.size = 0.75 + Math.random() * 0.85;
      f.life = 0.9 + Math.random() * 0.7;
      this.colour.setHex(colours[Math.floor(Math.random() * colours.length)]);
      tone.setXYZ(index, this.colour.r, this.colour.g, this.colour.b);
    }
    tone.needsUpdate = true;
  }

  update(dt: number): void {
    let any = false;
    this.pool.forEach((f, i) => {
      if (f.life > 0) {
        any = true;
        f.life -= dt;
        f.speed.multiplyScalar(Math.exp(-dt * 2.6));
        f.speed.y -= dt * 1.5;
        f.at.addScaledVector(f.speed, dt);
        this.step.set(f.spin.x * dt * 0.5, f.spin.y * dt * 0.5, f.spin.z * dt * 0.5, 1).normalize();
        f.turn.multiply(this.step);
      }
      this.scale.setScalar(f.life > 0 ? f.size * Math.min(1, f.life * 3) : 0);
      this.mesh.setMatrixAt(i, this.matrix.compose(f.at, f.turn, this.scale));
    });
    this.mesh.visible = any;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    for (const f of this.pool) f.life = 0;
  }
}
