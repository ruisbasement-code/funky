import * as THREE from 'three';

/**
 * Wire ropes as camera-facing ribbons with a fake round cross-section.
 * Width is the real rope diameter up close and never thinner than ~1.1 px far away
 * (fading out instead), so cables read clearly at any distance without aliasing.
 */
export function createCableMaterial() {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uRes: { value: new THREE.Vector2(1920, 1080) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uColor: { value: new THREE.Color(0x1e2125) },
      uMinPx: { value: 1.15 },
    },
  ]);
  const mat = new THREE.ShaderMaterial({
    uniforms, fog: true, transparent: true, depthWrite: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 tangent3;
      attribute float side;
      attribute float radius;
      uniform vec2 uRes; uniform float uMinPx;
      varying float vSide; varying float vAlpha; varying vec3 vT; varying vec3 vView;
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 t = normalize((modelViewMatrix * vec4(tangent3, 0.0)).xyz);
        vec3 off = normalize(cross(t, normalize(mv.xyz)));
        float depth = max(-mv.z, 0.01);
        float pxWorld = 2.0 * depth / (projectionMatrix[1][1] * uRes.y);
        float w = max(radius, uMinPx * 0.5 * pxWorld);
        vAlpha = clamp(radius / w, 0.0, 1.0);
        vAlpha = 0.35 + 0.65 * sqrt(vAlpha);
        mv.xyz += off * side * w;
        vSide = side; vT = (viewMatrix * vec4(tangent3, 0.0)).xyz; vView = mv.xyz;
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        vec4 mvPosition = mv;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform vec3 uSunDir;
      varying float vSide; varying float vAlpha; varying vec3 vT; varying vec3 vView;
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        // round-rope shading: normal sweeps across the ribbon
        vec3 t = normalize(vT); vec3 v = normalize(-vView);
        vec3 b = normalize(cross(t, v));
        vec3 n = normalize(v * sqrt(max(0.0, 1.0 - vSide*vSide)) + b * vSide);
        vec3 l = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        float diff = max(dot(n, l), 0.0);
        vec3 h = normalize(l + v);
        float spec = pow(max(dot(n, h), 0.0), 24.0) * 0.6;
        vec3 sky = vec3(0.55, 0.65, 0.8) * (0.5 + 0.5 * n.y);
        vec3 col = uColor * (0.35 * sky + 1.6 * diff) + vec3(1.0, 0.95, 0.88) * spec;
        gl_FragColor = vec4(col, vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  return mat;
}

/** Build one ribbon geometry from many polylines: [{ points: Vector3[], radius }] */
export function buildCableGeometry(lines) {
  let n = 0; for (const l of lines) n += l.points.length * 2;
  const pos = new Float32Array(n * 3), tan = new Float32Array(n * 3), side = new Float32Array(n), rad = new Float32Array(n);
  const idx = []; let v = 0; const t = new THREE.Vector3();
  for (const l of lines) {
    const P = l.points;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      t.subVectors(b, a).normalize();
      for (let s = 0; s < 2; s++) {
        const k = v + i * 2 + s;
        pos[k * 3] = P[i].x; pos[k * 3 + 1] = P[i].y; pos[k * 3 + 2] = P[i].z;
        tan[k * 3] = t.x; tan[k * 3 + 1] = t.y; tan[k * 3 + 2] = t.z;
        side[k] = s ? 1 : -1; rad[k] = l.radius;
      }
      if (i < P.length - 1) { const a0 = v + i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    v += P.length * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('tangent3', new THREE.BufferAttribute(tan, 3));
  g.setAttribute('side', new THREE.BufferAttribute(side, 1));
  g.setAttribute('radius', new THREE.BufferAttribute(rad, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
