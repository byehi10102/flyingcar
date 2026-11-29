import * as THREE from 'three';

/** shared, live-updated uniforms (time of day, clock) */
export const G = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
  uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
  uSkyColor: { value: new THREE.Color(0.55, 0.7, 0.9) },
  uHorizon: { value: new THREE.Color(0.75, 0.82, 0.9) },
};

export const NOISE_GLSL = /* glsl */ `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return vnoise(p)*.5+vnoise(p*2.03)*.25+vnoise(p*4.1)*.125+vnoise(p*8.3)*.0625; }
`;

const lin = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
export { lin as srgb };

// ------------------------------------------------------------------ buildings
export function makeBuildingMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0 });
  m.customProgramCacheKey = () => 'bld-v2';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = G.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aStyle; varying vec4 vStyle; varying vec2 vWUv; varying vec3 vWPos; varying float vNY;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vStyle = aStyle; vWUv = uv; vNY = normal.y; vWPos = (modelMatrix*vec4(position,1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight; varying vec4 vStyle; varying vec2 vWUv; varying vec3 vWPos; varying float vNY;
        ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bGlass = 0.0; vec3 bEmis = vec3(0.0);
        {
          float dist = length(vViewPosition);
          float detail = 1.0 - smoothstep(160.0, 850.0, dist);
          float brickD = 1.0 - smoothstep(22.0, 95.0, dist);
          vec3 srgbC = pow(diffuseColor.rgb, vec3(2.2));
          vec3 base = srgbC;
          if (vNY > 0.6) {
            float n = h21(floor(vWPos.xz*0.8)); float big = vnoise(vWPos.xz*0.05);
            base *= (0.86 + 0.22*n*detail + 0.18*big);
            if (vNY > 0.95) { // roof membrane / gravel; lighter parapet seams
              float seam = step(0.97, fract(vWPos.x*0.33)) + step(0.97, fract(vWPos.z*0.33));
              base *= 1.0 - 0.12*min(seam,1.0)*detail;
            }
          } else if (vNY > -0.6) {
            float type = floor(vStyle.x + 0.5); float fh = vStyle.y*0.1; float bw = vStyle.z*0.1; float seed = vStyle.w;
            float u = vWUv.x, v = vWUv.y;
            float sf = vColor.a;
            float gH = sf > 0.5 ? 4.7 : 0.0;
            // window parameters per architectural type: (uw, uh, y0, brick)
            vec4 wp = vec4(0.44,0.58,0.2,1.0);
            if (type < 0.5) wp = vec4(0.42,0.58,0.22,1.0);        // tenement
            else if (type < 1.5) wp = vec4(0.46,0.60,0.20,0.6);   // prewar apartment
            else if (type < 2.5) wp = vec4(0.58,0.56,0.22,0.0);   // art deco / stone commercial
            else if (type < 3.5) wp = vec4(0.96,0.80,0.10,0.0);   // curtain wall
            else if (type < 4.5) wp = vec4(1.00,0.50,0.25,0.0);   // mid-century ribbon
            else if (type < 5.5) wp = vec4(0.78,0.74,0.12,0.8);   // loft / cast iron / warehouse
            else if (type < 6.5) wp = vec4(0.40,0.68,0.14,0.0);   // brownstone / townhouse
            else if (type < 7.5) wp = vec4(1.00,0.34,0.30,0.0);   // parking structure
            else if (type < 8.5) wp = vec4(0.90,0.90,0.05,0.0);   // concrete grid tower
            else if (type < 9.5) wp = vec4(0.96,0.82,0.08,0.0);   // diagrid / glass
            else wp = vec4(0.30,0.80,0.08,0.3);                   // church / institutional
            float rowStart = gH;
            float vv = v - rowStart;
            bool store = v < gH;
            vec2 g = vec2(u/bw, vv/fh);
            vec2 cell = floor(g); vec2 f = fract(g);
            vec3 glassCol = mix(vec3(0.035,0.06,0.09), vec3(0.06,0.10,0.11), h11(seed*7.1));
            float litP = h21(cell + seed*13.0);
            float win = 0.0, frame = 0.0;
            if (!store) {
              vec2 wMin = vec2((1.0-wp.x)*0.5, wp.z); vec2 wMax = wMin + vec2(wp.x, wp.y);
              win = step(wMin.x,f.x)*step(f.x,wMax.x)*step(wMin.y,f.y)*step(f.y,wMax.y);
              float ex = min(f.x-wMin.x, wMax.x-f.x)*bw, ey = min(f.y-wMin.y, wMax.y-f.y)*fh;
              frame = win*(1.0-step(0.1, min(ex,ey)));
              if (type > 2.5 && type < 3.5 || type > 8.5 && type < 9.5) { // mullions
                float mu = fract(u/1.5); frame = max(frame, win*step(mu, 0.04));
                if (type > 8.5) { float dg = fract((u + vv)/ (bw*2.0)); frame = max(frame, win*step(dg, 0.035)); }
              }
              if (type > 3.5 && type < 4.5) { win *= 1.0 - step(0.97, fract(u/ (bw*3.0))); }
              if (type > 6.5 && type < 7.5) { win = step(0.3,f.y)*step(f.y,0.64); frame = 0.0; }
              // lintels / sills on masonry
              float lint = step(wMax.y, f.y)*step(f.y, wMax.y+0.05)*step(wMin.x-0.03,f.x)*step(f.x,wMax.x+0.03) + step(wMin.y-0.04,f.y)*step(f.y,wMin.y)*step(wMin.x-0.03,f.x)*step(f.x,wMax.x+0.03);
              if (wp.w > 0.2 && type < 5.5) base = mix(base, min(base*1.45+0.08, vec3(0.92)), lint*detail);
              // deco piers & spandrels
              if (type > 1.5 && type < 2.5) { float sp = step(wMax.y, f.y)+step(f.y,wMin.y); base *= 1.0 - 0.1*sp*detail; }
              if (type > 2.5 && type < 3.5) { float sp = step(0.9, f.y) + step(f.y, 0.1); base = mix(base, base*0.55+vec3(0.02,0.03,0.04), sp*detail); }
              // fire escapes on tenements / walk-ups
              if ((type < 0.5 || type > 5.5 && type < 6.5) && seed > 115.0 && cell.y >= 1.0 && detail > 0.25) {
                float col2 = mod(cell.x, 5.0);
                if (col2 < 2.0) {
                  float plat = step(f.y, 0.07);
                  float rail = step(f.y, 0.4)*step(0.3, f.y) * step(fract(u*5.0), 0.12) ;
                  float topRail = step(0.36,f.y)*step(f.y,0.4);
                  float lad = step(0.45, f.x)*step(f.x, 0.55)*step(0.05,fract(vv*3.0))*step(fract(vv*3.0),0.5);
                  float fe = max(max(plat, rail), max(topRail, lad*step(0.5,h11(cell.y+seed))));
                  base = mix(base, vec3(0.015), fe*detail);
                  win *= 1.0 - fe*0.0;
                }
              }
              // doors on ground floor of residential
              if (cell.y < 0.5 && type != 3.0 && type != 4.0 && type != 7.0 && sf < 0.5) {
                float door = step(0.18,f.x)*step(f.x,0.82)*step(f.y,0.62)*step(0.7, h21(cell + seed)) ;
                base = mix(base, vec3(0.04,0.03,0.03), door*detail);
                win *= 1.0 - door;
              }
            } else {
              // storefront
              float sx = u/3.4; float sc = floor(sx); float sfx = fract(sx);
              float sh = h21(vec2(sc, seed*3.0));
              float inGlass = step(0.05,sfx)*step(sfx,0.95)*step(0.45,v)*step(v,3.45);
              vec3 signRaw = 0.35 + 0.45*cos(6.2831*(h21(vec2(sc+seed, 4.0)) + vec3(0.0,0.33,0.67)));
              // Muted NYC signage: desaturate the random palette instead of neon bands
              float signLum = dot(signRaw, vec3(0.3333));
              vec3 signC = mix(vec3(signLum), signRaw, 0.32)*0.8 + vec3(0.06);
              float signB = step(3.55,v)*step(v,4.45);
              float awn = step(0.62, sh)*step(3.0,v)*step(v,3.9);
              float gate = step(sh, 0.18)*inGlass;
              win = inGlass*(1.0-gate);
              frame = step(sfx,0.07)+step(0.93,sfx)+step(v,0.55)*0.0;
              frame = min(frame,1.0)*inGlass;
              base = mix(base, base*0.7, 0.5*step(v,0.45));
              base = mix(base, signC*0.75, signB*detail);
              base = mix(base, signC*vec3(1.0,0.5,0.45)*(0.55+0.45*step(0.5,fract(u*2.0))), awn*step(0.2,detail)*(1.0-signB));
              base = mix(base, vec3(0.38,0.38,0.40)*(0.75+0.25*step(0.5,fract(u*6.0))), gate*detail);
              float ln = h21(vec2(sc, seed)); glassCol = mix(glassCol, vec3(0.28,0.22,0.12), step(0.5,ln)*0.7); // lit interiors
              if (sh > 0.25 && sh < 0.62) { litP = 0.0; }
            }
            // masonry texture
            float bAmt = wp.w;
            if (bAmt > 0.01 && !store && brickD > 0.01) {
              float row = floor(v/0.0762); float off = mod(row,2.0)*0.5;
              vec2 bu = vec2(u/0.2032 + off, v/0.0762); vec2 bf = fract(bu);
              float mortar = min(step(bf.x,0.07)+step(bf.y,0.14),1.0);
              float tone = h21(floor(bu) + seed);
              base *= mix(1.0, 0.82 + 0.34*tone, brickD*bAmt);
              base = mix(base, base*0.5 + vec3(0.1), mortar*0.55*brickD*bAmt);
            } else if (!store && wp.w < 0.05 && type < 2.5 + 0.0 + 4.5) {
              float course = step(0.96, fract(v/0.75)); base *= 1.0 - 0.08*course*detail;
            }
            // weathering
            float streak = vnoise(vec2(u*0.9, v*0.04) + seed);
            base *= 0.9 + 0.2*streak;
            base *= mix(0.72, 1.0, smoothstep(0.0, 5.0, v));
            // cornice shadow line near roof is geometry; soften with height-based tint
            // compose window / glass
            float showGlass = win*(1.0-frame);
            vec3 winCol = glassCol;
            base = mix(base, winCol, showGlass);
            base = mix(base, base*0.35, frame*0.6*step(0.5, wp.w + 0.5));
            float avgGlass = wp.x*wp.y*(store?0.4:1.0);
            vec3 farCol = mix(base, glassCol*1.2 + vec3(0.04), avgGlass*0.5);
            // far/near blend (keeps colour continuity across LOD changes)
            vec3 farBase = srgbC * (0.8 - 0.1*avgGlass) + glassCol*avgGlass*0.45;
            base = mix(farBase, base, detail);
            bGlass = showGlass * detail + avgGlass*0.55*(1.0-detail);
            float lit = step(litP, 0.34 + 0.2*h11(seed));
            bEmis = mix(vec3(0.0), vec3(1.0,0.82,0.55)*(0.55+0.7*h21(cell+7.0)), showGlass*lit)*detail;
            bEmis += (1.0-detail)*vec3(1.0,0.8,0.55)*avgGlass*0.22*h11(seed*1.7+3.0);
            bEmis *= uNight;
            float glassN = bGlass; bGlass = clamp(glassN,0.0,1.0);
          }
          diffuseColor.rgb = base;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.08, bGlass);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.55, bGlass);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += bEmis;`);
  };
  return m;
}

// ------------------------------------------------------------------ roads (asphalt)
export function makeAsphaltMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 });
  m.customProgramCacheKey = () => 'asphalt-v2';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos=(modelMatrix*vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float dist = length(vViewPosition);
          vec2 p = vWPos.xz;
          float fade = 1.0 - smoothstep(60.0, 260.0, dist);
          float n1 = fbm(p*0.11), n2 = vnoise(p*2.1), n3 = vnoise(p*11.0);
          float tone = 0.82 + 0.34*n1 + (0.1*n2 + 0.1*n3)*fade;
          vec2 cell = floor(p/6.5); float hc = h21(cell);
          vec2 lp = fract(p/6.5);
          float patchR = step(0.86, hc)*step(0.15,lp.x)*step(lp.x,0.85)*step(0.2,lp.y)*step(lp.y,0.7);
          tone *= 1.0 - 0.12*patchR*(0.5+0.5*h21(cell+3.0)) ;
          float crack = 1.0 - smoothstep(0.0, 0.018, abs(vnoise(p*1.3+vec2(n1*3.0))-0.5));
          tone *= 1.0 - 0.2*crack*fade*step(0.55, n1);
          // No procedural potholes: they read as random black blobs on the road.
          diffuseColor.rgb *= tone;
        }`);
  };
  return m;
}

export function makeMarkingMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.customProgramCacheKey = () => 'mark-v1';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos=(modelMatrix*vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p = vWPos.xz; float w = fbm(p*0.35); float chip = vnoise(p*9.0);
          float wear = smoothstep(0.30, 0.62, w) * (0.75 + 0.25*chip);
          diffuseColor.rgb *= mix(0.55, 1.0, wear); }`);
  };
  return m;
}

// ------------------------------------------------------------------ terrain / sidewalks / parks
export interface TerrainUniforms { uChunk: { value: THREE.Vector3 }; uCtrl: { value: THREE.Texture | null }; uRoad: { value: THREE.Texture | null } }
export function makeTerrainMaterial(ctrl: THREE.Texture, road: THREE.Texture | null, chunk: THREE.Vector3): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0.0 });
  m.customProgramCacheKey = () => 'terrain-v2' + (road ? 'r' : '');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uChunk = { value: chunk };
    sh.uniforms.uCtrl = { value: ctrl };
    if (road) sh.uniforms.uRoad = { value: road };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos=(modelMatrix*vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; uniform vec3 uChunk; uniform sampler2D uCtrl; ${road ? 'uniform sampler2D uRoad;' : ''}\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 cuv = (vWPos.xz - uChunk.xy)/uChunk.z;
          ${road ? 'if (texture2D(uRoad, cuv).r > 0.5) discard;' : ''}
          vec3 ctl = texture2D(uCtrl, cuv).rgb;
          float dist = length(vViewPosition);
          float fade = 1.0 - smoothstep(50.0, 300.0, dist);
          vec2 p = vWPos.xz;
          float c = 0.50, s = 0.866; vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y); // Manhattan grid is rotated ~29 deg
          vec2 sc = floor(q/1.55); vec2 sf = fract(q/1.55);
          float slabTone = 0.86 + 0.2*h21(sc) + 0.1*vnoise(p*0.3);
          float joint = (1.0 - step(0.012, sf.x*1.55)) + (1.0 - step(0.012, sf.y*1.55));
          vec3 concrete = vec3(0.50,0.49,0.47)*slabTone*(1.0 - 0.28*min(joint,1.0)*fade);
          concrete *= 0.92 + 0.1*vnoise(p*7.0)*fade + 0.1*fbm(p*0.2);
          // gum / stains
          concrete *= 1.0 - 0.18*step(0.93, vnoise(p*3.7))*fade;
          float gn = fbm(p*0.8), gb = vnoise(p*18.0);
          vec3 grass = mix(vec3(0.13,0.24,0.07), vec3(0.20,0.33,0.10), gn) * (0.82 + 0.3*gb*fade);
          vec3 path = mix(vec3(0.46,0.38,0.27), vec3(0.55,0.47,0.35), vnoise(p*5.0)) * (0.9+0.2*gb*fade);
          vec2 pq = floor(p/0.6); vec3 plaza = vec3(0.56,0.54,0.50)*(0.88+0.14*h21(pq));
          vec3 col = concrete;
          col = mix(col, grass, clamp(ctl.r*1.15,0.0,1.0));
          col = mix(col, path, clamp(ctl.g*1.4,0.0,1.0));
          col = mix(col, plaza, clamp(ctl.b*1.2,0.0,1.0));
          diffuseColor.rgb = col;
        }`);
  };
  return m;
}

// ------------------------------------------------------------------ water
export function makeWaterMaterial(opts: { ocean?: boolean } = {}): THREE.ShaderMaterial {
  const ocean = opts.ocean ?? false;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: G.uTime, uSunDir: G.uSunDir, uSunColor: G.uSunColor, uSky: G.uSkyColor, uHorizon: G.uHorizon, uNight: G.uNight,
    uWaveAmp: { value: ocean ? 1.0 : 0.0 },
  }]);
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      uniform float uTime; uniform float uWaveAmp;
      varying vec3 vWPos;
      varying float vWaveH;
      // large ocean swells (vertex displacement)
      float swell(vec2 p, float t){
        float h = 0.0;
        h += sin(dot(p, vec2(0.0018, 0.0012)) + t*0.55) * 1.8;
        h += sin(dot(p, vec2(-0.0011, 0.0023)) + t*0.42) * 1.2;
        h += sin(dot(p, vec2(0.0035, -0.0008)) - t*0.70) * 0.55;
        h += sin(dot(p, vec2(0.0007, 0.0042)) + t*0.35) * 0.45;
        h += sin(dot(p, vec2(-0.005, 0.003)) + t*0.9) * 0.18;
        return h;
      }
      void main(){
        vec4 wp = modelMatrix*vec4(position,1.0);
        float wh = swell(wp.xz, uTime) * uWaveAmp;
        wp.y += wh;
        vWPos = wp.xyz; vWaveH = wh;
        vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime; uniform vec3 uSunDir, uSunColor, uSky, uHorizon; uniform float uNight; uniform float uWaveAmp;
      varying vec3 vWPos; varying float vWaveH;
      ${NOISE_GLSL}
      vec2 wv(vec2 p, float t){ return vec2(vnoise(p*0.09+vec2(t*0.05,t*0.03)) + 0.5*vnoise(p*0.31-vec2(t*0.11,t*0.07)) + 0.25*vnoise(p*1.3+vec2(t*0.3,-t*0.2)) + 0.1*vnoise(p*4.7+t*0.6),
                                  vnoise(p*0.11-vec2(t*0.04,t*0.06)+7.0) + 0.5*vnoise(p*0.29+vec2(t*0.09,-t*0.1)+3.0) + 0.25*vnoise(p*1.1+vec2(-t*0.25,t*0.3)) + 0.1*vnoise(p*5.3-t*0.5)); }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 V = normalize(cameraPosition - vWPos);
        float dist = length(cameraPosition - vWPos);
        vec2 p = vWPos.xz; float e = 0.6;
        vec2 w0 = wv(p, uTime), wx = wv(p+vec2(e,0.0), uTime), wz = wv(p+vec2(0.0,e), uTime);
        float amp = (0.38*(1.0 - smoothstep(300.0, 4500.0, dist)) + 0.08) * (0.6 + 0.4*uWaveAmp);
        vec3 N = normalize(vec3(-(wx.x-w0.x)/e*amp*2.2, 1.0, -(wz.y-w0.y)/e*amp*2.2));
        // blend in large-swell normal from vertex displacement
        if (uWaveAmp > 0.5) {
          float ee = 2.5;
          float hx = (sin(dot(p+vec2(ee,0.0), vec2(0.0018,0.0012))+uTime*0.55)*1.8 + sin(dot(p+vec2(ee,0.0), vec2(-0.0011,0.0023))+uTime*0.42)*1.2 + sin(dot(p+vec2(ee,0.0), vec2(0.0035,-0.0008))-uTime*0.70)*0.55 + sin(dot(p+vec2(ee,0.0), vec2(0.0007,0.0042))+uTime*0.35)*0.45 + sin(dot(p+vec2(ee,0.0), vec2(-0.005,0.003))+uTime*0.9)*0.18);
          float hz = (sin(dot(p+vec2(0.0,ee), vec2(0.0018,0.0012))+uTime*0.55)*1.8 + sin(dot(p+vec2(0.0,ee), vec2(-0.0011,0.0023))+uTime*0.42)*1.2 + sin(dot(p+vec2(0.0,ee), vec2(0.0035,-0.0008))-uTime*0.70)*0.55 + sin(dot(p+vec2(0.0,ee), vec2(0.0007,0.0042))+uTime*0.35)*0.45 + sin(dot(p+vec2(0.0,ee), vec2(-0.005,0.003))+uTime*0.9)*0.18);
          vec3 Ns = normalize(vec3(-(hx-vWaveH)/ee, 1.0, -(hz-vWaveH)/ee));
          N = normalize(mix(Ns, N, 0.45));
        }
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        float fres = 0.02 + 0.98*pow(1.0 - clamp(dot(N,V),0.0,1.0), 5.0);
        vec3 sky = mix(uHorizon, uSky, pow(clamp(R.y,0.0,1.0), 0.45));
        vec3 deep = mix(vec3(0.008,0.045,0.075), vec3(0.02,0.09,0.12), w0.x*0.5 + w0.y*0.15) * (0.4 + 0.6*(1.0-uNight*0.85));
        vec3 shallow = vec3(0.04,0.16,0.18) * (0.5 + 0.5*(1.0-uNight*0.7));
        float shore = smoothstep(0.0, 120.0, dist);
        vec3 waterCol = mix(shallow, deep, clamp(shore*0.7 + 0.2, 0.0, 1.0));
        float sp = pow(max(dot(R, normalize(uSunDir)), 0.0), 900.0) * 8.0;
        float sp2 = pow(max(dot(R, normalize(uSunDir)), 0.0), 120.0) * 0.35;
        vec3 col = mix(waterCol, sky, clamp(fres*1.15, 0.0, 1.0)) + uSunColor*(sp + sp2)*(1.0-uNight);
        // foam / chop highlights
        float foam = smoothstep(1.28, 1.55, w0.x+w0.y*0.35) * 0.14 * (1.0-smoothstep(250.0,2200.0,dist));
        foam += smoothstep(1.5, 2.2, vWaveH*0.25 + w0.x*0.6) * 0.08 * uWaveAmp;
        col = mix(col, vec3(0.72,0.78,0.82), clamp(foam, 0.0, 1.0));
        col *= 1.0 - 0.75*uNight*0.6;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** simple lit vertex-colour material for structures, props etc. */
export function makeVertexColorMaterial(opts: { roughness?: number; metalness?: number; emissiveNight?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: opts.roughness ?? 0.7, metalness: opts.metalness ?? 0.1 });
  if (opts.emissiveNight) {
    m.customProgramCacheKey = () => 'vcol-night';
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = G.uNight;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*vGlow*(0.15+uNight*2.2);');
    };
  }
  return m;
}
