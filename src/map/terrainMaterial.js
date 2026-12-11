import * as THREE from 'three';

// Shared GLSL helpers: cheap value noise + fbm, used for snow micro-relief and rock strata.
const NOISE_GLSL = /* glsl */ `
float jhHash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float jhNoise(vec2 p){
  vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(jhHash(i),jhHash(i+vec2(1,0)),u.x), mix(jhHash(i+vec2(0,1)),jhHash(i+vec2(1,1)),u.x), u.y);
}
float jhFbm(vec2 p){ float a=0.5, s=0.0; for(int k=0;k<4;k++){ s+=a*jhNoise(p); p=p*2.03+vec2(17.1,9.3); a*=0.5; } return s; }
// snow surface height (metres) - soft wind-packed undulation, no grain
float jhSnowH(vec2 p){ vec2 q = vec2(p.x*0.8+p.y*0.6, p.y*0.8-p.x*0.6); return 0.35*jhNoise(p*0.09) + 0.05*jhNoise(vec2(q.x*0.35,q.y*0.6)+3.1) + 0.015*jhNoise(p*1.9); }
`;

/**
 * Terrain material: MeshStandardMaterial patched so normals/albedo come from baked,
 * smoothed DEM textures (world-space normal map + rock/tree/AO masks).
 * opts: { normalTex, maskTex, x0, z0, sizeX, sizeZ, far:boolean }
 */
export function createTerrainMaterial(opts) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0 });
  const uniforms = {
    uNormalTex: { value: opts.normalTex },
    uRunsTex: { value: opts.runsTex },
    uGroundTex: { value: opts.groundTex || null },
    uMaskTex: { value: opts.maskTex },
    uOrigin: { value: new THREE.Vector2(opts.x0, opts.z0) },
    uSize: { value: new THREE.Vector2(opts.sizeX, opts.sizeZ) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uFar: { value: opts.far ? 1 : 0 },
    uCamPos: { value: new THREE.Vector3() },
  };
  mat.userData.uniforms = uniforms;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vJhW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvJhW = (modelMatrix * vec4(transformed,1.0)).xyz;');

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vJhW;
uniform sampler2D uNormalTex, uMaskTex, uRunsTex, uGroundTex;
uniform vec2 uOrigin, uSize;
uniform vec3 uSunDir, uCamPos;
uniform float uFar;
${NOISE_GLSL}
vec3 jhN; vec4 jhM; vec4 jhR; vec4 jhG; float jhRock; float jhDist;`)
      // ---------- albedo ----------
      .replace('#include <map_fragment>', `
  vec2 jhUv = (vJhW.xz - uOrigin) / uSize;
  jhN = normalize(texture2D(uNormalTex, jhUv).xyz*2.0-1.0);
  jhM = texture2D(uMaskTex, jhUv);
  jhR = uFar > 0.5 ? vec4(0.0) : texture2D(uRunsTex, jhUv);
  jhG = uFar > 0.5 ? vec4(0.0) : texture2D(uGroundTex, jhUv);
  jhDist = length(vJhW - uCamPos);
  // break up mask edges with world noise so rock/snow borders look natural, not blurry
  float n1 = jhFbm(vJhW.xz*0.035);
  float n2 = jhNoise(vJhW.xz*0.21 + vJhW.y*0.05);
  float rockRaw = jhM.r + (n1-0.5)*0.3 + (n2-0.5)*0.15*(1.0-uFar);
  jhRock = smoothstep(0.42, 0.62, rockRaw) * 0.92;
  // snow clings to ledges and gentler facets inside rock bands (large soft patches, no speckle)
  // face-aligned coords on steep ground so noise doesn't smear into vertical streaks
  // (fixed axes: per-pixel rotated axes cause moire on large world coordinates)
  vec2 rpA = abs(jhN.x) > abs(jhN.z) ? vec2(vJhW.z, vJhW.y*1.3) : vec2(vJhW.x, vJhW.y*1.3);
  vec2 rp = jhN.y < 0.6 ? rpA : vJhW.xz;
  float ledgeN = jhFbm(rp*0.06);
  float ledge = smoothstep(0.62, 0.86, jhN.y + (ledgeN-0.5)*0.35);
  jhRock *= 1.0 - ledge*0.8;
  // rock colour: layered limestone/quartzite strata, warm grey to brown
  float strata = jhNoise(vec2(vJhW.y*0.35 + n1*5.0, n1*2.0));
  float rd = jhFbm(rp*0.25);
  vec3 rockCol = mix(vec3(0.19,0.18,0.17), vec3(0.38,0.36,0.33), clamp(strata*0.6 + rd*0.55 - 0.1, 0.0, 1.0));
  rockCol = mix(rockCol, vec3(0.09,0.085,0.08), smoothstep(0.7,1.0,n2)*0.6);
  // soft powder dusting on the rock
  rockCol = mix(rockCol, vec3(0.78,0.82,0.88), smoothstep(0.55,0.78, jhFbm(rp*0.11))*0.6);
  // snow: brilliant white with blue in hollows (subtle cold subsurface look)
  float hollow = 1.0 - jhM.b;
  vec3 snowCol = mix(vec3(0.95,0.965,0.99), vec3(0.80,0.87,0.97), smoothstep(0.45,0.9,hollow)*0.8);
  snowCol *= 0.97 + 0.03*n1;
  // forest floor reads darker from a distance (trees thin out with LOD)
  float forestFar = jhM.g * (uFar > 0.5 ? 1.0 : smoothstep(1800.0, 4200.0, jhDist));
  snowCol = mix(snowCol, vec3(0.97,0.975,0.99), jhR.r*0.6);   // groomed: fresh, even, bright
  jhRock *= 1.0 - jhR.b;                                         // cat tracks are always snow
  jhRock *= 1.0 - max(jhG.r, jhG.b);
  vec3 col = mix(snowCol, rockCol, jhRock);
  // village ground: plowed roads (packed snow over asphalt, tyre tracks), lots, packed footpaths
  {
    float tn = jhNoise(vJhW.xz*0.9), tn2 = jhNoise(vJhW.xz*0.13);
    vec3 plowed = mix(vec3(0.34,0.335,0.33), vec3(0.72,0.73,0.76), smoothstep(0.35,0.85, tn*0.6 + tn2*0.5));
    col = mix(col, plowed, jhG.r*0.85);
    col = mix(col, mix(vec3(0.42,0.41,0.40), vec3(0.78,0.8,0.83), tn2), jhG.b*0.7);
    col = mix(col, vec3(0.86,0.86,0.86), jhG.g*0.6);
  }
  col = mix(col, vec3(0.03,0.05,0.04), clamp(forestFar*(uFar > 0.5 ? 1.1 : 0.9),0.0,0.88));
  diffuseColor.rgb *= col;
`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(mix(mix(0.62, 0.5, jhR.r), 0.92, jhRock), 0.75, max(jhG.r, jhG.b));`)
      // ---------- normal ----------
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 nW = jhN;
    // close-range snow micro relief (wind packing) via finite-difference bump
    float fade = (1.0-uFar) * (1.0 - smoothstep(80.0, 600.0, jhDist));
    if (fade > 0.001) {
      vec2 p = vJhW.xz; float e = 0.35;
      float h0 = jhSnowH(p), hx = jhSnowH(p+vec2(e,0.0)), hz = jhSnowH(p+vec2(0.0,e));
      vec3 bump = vec3(-(hx-h0)/e, 0.0, -(hz-h0)/e) * fade * 1.4 * (1.0 - jhR.r*0.85);
      // corduroy on groomed runs: ridges run down the fall line
      if (jhR.r > 0.01 && jhDist < 70.0) {
        vec2 fall = normalize(jhN.xz + vec2(1e-4));
        vec2 crossDir = vec2(-fall.y, fall.x);
        float ph = dot(p, crossDir) * 6.2831 / 0.32;
        bump += vec3(crossDir.x, 0.0, crossDir.y) * cos(ph) * 0.12 * jhR.r * (1.0 - jhDist/70.0);
      }
      float r2 = jhFbm(p*0.6+vJhW.y*0.2), r2x = jhFbm((p+vec2(e,0.0))*0.6+vJhW.y*0.2), r2z = jhFbm((p+vec2(0.0,e))*0.6+vJhW.y*0.2);
      bump += vec3(-(r2x-r2)/e, 0.0, -(r2z-r2)/e) * jhRock * 1.6 * (1.0 - smoothstep(60.0, 300.0, jhDist));
      nW = normalize(nW + bump);
    }
    normal = normalize((viewMatrix * vec4(nW,0.0)).xyz);
    nonPerturbedNormal = normal;
  }`)
      // ---------- glints (only where the sun actually hits: scales shadowed direct light) ----------
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float terminator = smoothstep(-0.02, 0.12, dot(jhN, uSunDir));
    reflectedLight.directDiffuse *= terminator; reflectedLight.directSpecular *= terminator; }
  if (uFar < 0.5 && jhDist < 90.0 && jhN.y > 0.6) {
    vec2 cell = floor(vJhW.xz*6.0);
    float g = jhHash(cell + floor(vJhW.y*2.0));
    vec3 V = normalize(uCamPos - vJhW);
    vec3 H = normalize(V + uSunDir);
    float spec = pow(max(dot(jhN, H),0.0), 16.0);
    float glint = step(0.996, g) * spec * (1.0-jhRock) * (1.0 - jhDist/90.0);
    reflectedLight.directDiffuse *= 1.0 + glint*14.0;
  }`);
  };
  mat.customProgramCacheKey = () => 'jh-terrain-v9';
  return mat;
}
