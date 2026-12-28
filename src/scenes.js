// 3D scenes. Source of js/scenes.js: see src/build.mjs.
import {
  ACESFilmicToneMapping, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, DataTexture,
  DirectionalLight, DoubleSide, BackSide, ExtrudeGeometry, Group, InstancedMesh, LinearFilter, Matrix4, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, Path, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Points, RGBAFormat, Scene, ShaderMaterial,
  Shape, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, AdditiveBlending,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function makeRenderer(canvas, alpha) {
  const renderer = new WebGLRenderer({ canvas, alpha, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  return renderer;
}
function addRoom(renderer, scene, strength) {
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = strength;
  pmrem.dispose();
}
// Draws only while the element is on screen and the tab is visible.
function loop(el, frame) {
  let id = 0, last = 0, seen = false;
  const tick = (now) => { id = requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000); last = now; frame(dt, now / 1000); };
  const update = () => {
    const run = seen && !document.hidden;
    if (run && !id) { last = performance.now(); id = requestAnimationFrame(tick); }
    if (!run && id) { cancelAnimationFrame(id); id = 0; }
  };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; update(); }).observe(el);
  document.addEventListener('visibilitychange', update);
}

/* ---------- The CareFree bracelet ---------- */
function roundedRect(shape, w, h, r) {
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r); shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h); shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}
function makeBracelet() {
  const plastic = new MeshStandardMaterial({ color: '#d8d0c0', roughness: 0.48 });
  const dark = new MeshPhysicalMaterial({ color: '#141615', roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const metal = new MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.28, metalness: 1 });
  const gold = new MeshStandardMaterial({ color: '#d8b36a', roughness: 0.3, metalness: 1 });
  const chip = new MeshStandardMaterial({ color: '#0b0c0f', roughness: 0.45 });
  const strapMat = new MeshStandardMaterial({ color: '#1d5c42', roughness: 0.85, transparent: true });
  const box = (w, h, d, mat, x, y, z, r = 0.012) => { const m = new Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat); m.position.set(x, y, z); return m; };
  const board = (w, h, color) => box(w, h, 0.05, new MeshStandardMaterial({ color, roughness: 0.5 }), 0, 0, 0, 0.02);
  const pins = (count, x, y0, gap, mat = gold) => {
    const mesh = new InstancedMesh(new CylinderGeometry(0.016, 0.016, 0.16, 8).rotateX(Math.PI / 2), mat, count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, y0 + i * gap, 0));
    return mesh;
  };

  // Case: open box, cable slot on top and a strap clip on each side, as in the CAD drawing
  const shell = new Group();
  const wall = roundedRect(new Shape(), 1.6, 1.6, 0.12);
  wall.holes.push(roundedRect(new Path(), 1.42, 1.42, 0.07));
  const bevel = { bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 10 };
  const sides = new Mesh(new ExtrudeGeometry(wall, { depth: 0.66, ...bevel }), plastic); sides.position.z = -0.36;
  const back = new Mesh(new ExtrudeGeometry(roundedRect(new Shape(), 1.6, 1.6, 0.12), { depth: 0.05, ...bevel }), plastic); back.position.z = -0.4;
  const slot = new Mesh(new CapsuleGeometry(0.045, 0.2, 4, 12).rotateZ(Math.PI / 2), chip); slot.position.set(0, 0.8, 0);
  slot.scale.set(1, 0.5, 1);
  shell.add(sides, back, slot);
  const clipMat = plastic.clone(); clipMat.side = DoubleSide;
  for (const side of [-1, 1]) {
    const clip = new Mesh(new CylinderGeometry(0.13, 0.13, 1.1, 24, 1, true, side > 0 ? 0.5 : Math.PI + 0.5, Math.PI * 1.25), clipMat);
    clip.position.set(side * 0.88, 0, -0.05); shell.add(clip);
  }
  const strapShape = new Shape();
  const arc = (rx, rz, from, to) => Array.from({ length: 49 }, (_, i) => { const a = mix(from, to, i / 48); return new Vector2(Math.cos(a) * rx, Math.sin(a) * rz - 1.05); });
  strapShape.setFromPoints([...arc(1.0, 1.15, 1.0, Math.PI - 1.0 - 2 * Math.PI).map((p) => p), ...arc(0.93, 1.08, Math.PI - 1.0 - 2 * Math.PI, 1.0)]);
  const strap = new Mesh(new ExtrudeGeometry(strapShape, { depth: 0.94, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, 0.47, 0), strapMat);
  shell.add(strap);

  const lid = new Group();
  lid.add(new Mesh(new ExtrudeGeometry(roundedRect(new Shape(), 1.5, 1.5, 0.12), { depth: 0.05, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 8, curveSegments: 12 }), dark));

  const esp = new Group();
  esp.add(board(0.62, 1.26, '#15171c'), box(0.46, 0.56, 0.09, metal, 0, 0.27, 0.06), box(0.5, 0.14, 0.02, chip, 0, 0.57, 0.03),
    box(0.13, 0.16, 0.08, metal, -0.15, -0.58, 0.05), box(0.13, 0.16, 0.08, metal, 0.15, -0.58, 0.05), box(0.16, 0.16, 0.04, chip, 0, -0.24, 0.045),
    pins(18, -0.275, -0.57, 0.067), pins(18, 0.275, -0.57, 0.067));
  const mpu = new Group();
  mpu.add(board(0.56, 0.74, '#164a92'), box(0.18, 0.18, 0.05, chip, 0.04, 0.03, 0.045), pins(8, -0.22, -0.28, 0.08), box(0.06, 0.1, 0.04, gold, 0.17, -0.2, 0.04), box(0.1, 0.06, 0.03, chip, 0.12, 0.25, 0.04));
  const pulse = new Group();
  const led = new MeshStandardMaterial({ color: '#3a0508', emissive: '#ff2a2a', emissiveIntensity: 2 });
  pulse.add(board(0.6, 0.6, '#1d6b45'), box(0.26, 0.17, 0.08, chip, 0, 0, 0.06), box(0.05, 0.08, 0.02, led, -0.07, 0, 0.1, 0.005), box(0.05, 0.08, 0.02, led, 0.0, 0, 0.1, 0.005), pins(6, -0.24, -0.2, 0.08));
  const ledLight = new PointLight('#ff3a30', 0, 2.2); ledLight.position.z = 0.3; pulse.add(ledLight);

  const group = new Group();
  group.add(shell, lid, esp, mpu, pulse);
  // rest position and opened position of every part along the lid axis
  const parts = { case: [shell, 0, -0.6], pulse: [pulse, -0.22, 0.12], motion: [mpu, -0.08, 0.72], esp: [esp, 0.1, 1.32], lid: [lid, 0.36, 1.98] };
  return {
    group, led, ledLight,
    open(t) {
      for (const [part, rest, out] of Object.values(parts)) part.position.z = mix(rest, out, t);
      strapMat.opacity = 1 - clamp(t * 2.5); strap.visible = strapMat.opacity > 0.01;
    },
    anchor(name, v) { const p = parts[name][0]; return p.localToWorld(v); },
  };
}

/* ---------- The sea ---------- */
const SKY = /* glsl */`
  uniform vec3 uLight;
  vec3 sky(vec3 d){
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(.125,.150,.145), vec3(.009,.013,.012), smoothstep(0.0, .42, h));
    float g = max(dot(normalize(vec3(d.x, d.y * 2.2, d.z)), normalize(vec3(uLight.x, uLight.y * 2.2, uLight.z))), 0.0);
    c += vec3(.50,.54,.50) * (pow(g, 26.0) * .42 + pow(g, 220.0) * .55);
    return c;
  }`;
function makeSea(light, segments) {
  const uniforms = { uTime: { value: 0 }, uLight: { value: light }, uHit: { value: new Vector2() }, uSince: { value: -1 } };
  const sky = new Mesh(new SphereGeometry(80, 32, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vDir; ${SKY}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){ vec3 d = normalize(vDir); vec3 c = sky(d);
        vec2 q = vec2(atan(d.x, -d.z), d.y) * 95.0; vec2 cell = floor(q); float r = hash(cell);
        vec2 o = fract(q) - .5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - .5) * .6;
        c += vec3(.95,.93,.86) * step(.975, r) * smoothstep(.11, .0, length(o)) * smoothstep(.06, .3, d.y) * (.25 + .6 * hash(cell + 1.3));
        gl_FragColor = vec4(c, 1.); #include <colorspace_fragment>
      }`.replace('#include', '\n#include').replace('fragment>', 'fragment>\n'),
  }));
  const waves = /* glsl */`
    uniform float uTime, uSince; uniform vec2 uHit;
    vec3 wave(vec2 p){
      vec3 s = vec3(0.); float t = uTime;
      #define W(dx,dy,k,a,sp) { vec2 d = vec2(dx,dy); float f = dot(d,p)*k + t*sp; s.x += a*sin(f); s.yz += d*k*a*cos(f); }
      W(.80,.60,.9,.045,.7) W(-.60,.80,1.4,.028,.9) W(.20,.98,2.3,.018,1.3) W(-.92,.39,3.7,.009,1.7) W(.55,-.83,5.9,.005,2.3) W(.98,-.20,9.1,.0028,3.1) W(-.35,-.94,14.3,.0015,4.0)
      if (uSince >= 0.) { vec2 r = p - uHit; float l = length(r) + .001; float front = uSince * 1.5;
        float env = exp(-pow((l - front) * .9, 2.)) * exp(-uSince * .42) * .13 + exp(-l * 1.6) * exp(-uSince * 1.1) * .12;
        float f = l * 7. - uSince * 10.5; s.x += env * sin(f); s.yz += r / l * env * 7. * cos(f); }
      return s; }`;
  const water = new Mesh(new PlaneGeometry(90, 60, segments, segments).rotateX(-Math.PI / 2).translate(0, 0, -20), new ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vPos; ${waves} void main(){ vec3 p = position; p.y += wave(p.xz).x; vPos = p; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }`,
    fragmentShader: `varying vec3 vPos; ${SKY} ${waves}
      void main(){
        vec3 toEye = cameraPosition - vPos; float dist = length(toEye); vec3 v = toEye / dist;
        vec2 g = wave(vPos.xz).yz * mix(1.0, .22, smoothstep(6., 32., dist));
        vec3 n = normalize(vec3(-g.x, 1., -g.y)); vec3 r = reflect(-v, n); r.y = abs(r.y);
        float f = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.);
        vec3 c = mix(vec3(.007,.022,.018), sky(r), clamp(f, 0., 1.));
        c += vec3(.92,1.,.95) * pow(max(dot(r, normalize(uLight)), 0.), 420.) * 1.5;
        c = mix(c, sky(vec3(-v.x, 0., -v.z)), smoothstep(18., 48., dist));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  // Drops thrown up when the bracelet hits the water
  const count = 140, speed = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const a = Math.random() * 6.283, s = 0.35 + Math.random() * 1.1; speed.set([Math.cos(a) * s, 1.4 + Math.random() * 2.4, Math.sin(a) * s], i * 3); }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(speed, 3));
  const drops = new Points(geo, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `uniform float uSince; uniform vec2 uHit; varying float vA; void main(){ float t = max(uSince, 0.);
      vec3 p = position * t - vec3(0., 3.4 * t * t, 0.); p.xz += uHit; vA = uSince < 0. || p.y < 0. ? 0. : 1. - smoothstep(.7, 1.3, t);
      vec4 m = viewMatrix * vec4(p,1.); gl_PointSize = 26. / -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (vA <= 0. || d > .5) discard; gl_FragColor = vec4(vec3(.85,.82,.74), vA * (1. - d * 2.) * .8); }',
  }));
  drops.frustumCulled = false;
  return { uniforms, objects: [sky, water, drops] };
}

// Film: the bracelet floats over a night sea, falls in, and the alert appears
function startFilm() {
  const root = document.querySelector('.film');
  const stage = root.querySelector('.film-stage');
  const renderer = makeRenderer(root.querySelector('canvas'), false);
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 200);
  addRoom(renderer, scene, 0.42);
  const key = new DirectionalLight('#fff0d8', 2.6); key.position.set(-3, 4, 5);
  const rim = new DirectionalLight('#d8ffe9', 3.2); rim.position.set(-2, 1.2, -6);
  const sea = makeSea(new Vector3(-0.2, 0.075, -1).normalize(), innerWidth < 768 ? 140 : 220);
  const { group } = makeBracelet();
  scene.add(key, rim, group, ...sea.objects);
  let wide = true, p = 0, since = -1;
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight; wide = w / h > 1.1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage); resize();
  const START = 0.3, HIT = 0.58;
  const target = () => { const r = root.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - stage.clientHeight)); };
  p = target();
  function frame(dt, time) {
    p = mix(p, target(), 1 - Math.exp(-dt * 7));
    const fall = clamp((p - START) / (HIT - START)), wet = fall >= 1, lying = step(0, 1, fall);
    since = wet ? (since < 0 ? 0 : since + dt) : -1;
    const bob = wet ? Math.sin(time * 1.6) * 0.035 - 0.5 * Math.exp(-since * 2.2) * Math.abs(Math.cos(since * 4)) : 0;
    group.position.set(0, mix(2.05 + Math.sin(time * 0.9) * 0.05 * (1 - fall), 0.13, fall * fall) + bob, 0);
    group.scale.setScalar(wide ? 0.95 : 0.68);
    group.rotation.set(
      mix(0.2, -1.32 - Math.PI * 2 * (1 - lying) * (fall > 0 ? 1 : 0), fall > 0 ? 1 : 0) + (fall > 0 ? 0.2 * (1 - lying) : 0),
      mix(0.45 + Math.sin(time * 0.35) * 0.2, 0.35, lying),
      wet ? 0.16 + Math.sin(time * 1.1) * 0.05 : 1.2 * Math.sin(fall * Math.PI) + 0.16 * fall,
    );
    const after = step(HIT - 0.04, HIT + 0.1, p);
    camera.position.set(0, mix(1.0, 1.7, after), wide ? 7 : 7.6);
    camera.lookAt(0, mix(1.3, 0.25, after), 0);
    sea.uniforms.uTime.value = time; sea.uniforms.uSince.value = since; sea.uniforms.uHit.value.set(0, 0);
    root.classList.toggle('is-hit', since > 0.6);
    root.classList.toggle('is-falling', fall > 0.15 && !(since > 0.6));
    renderer.render(scene, camera);
  }
  frame(0, 0);
  root.classList.add('is-drawn');
  loop(stage, frame);
}

// Card: the bracelet opens into its parts while the card scrolls into view
function startDevice() {
  const root = document.querySelector('.device');
  const card = root.querySelector('.device-card'), stage = root.querySelector('.device-stage');
  const tags = [...root.querySelectorAll('[data-part]')];
  const renderer = makeRenderer(root.querySelector('canvas'), true);
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  addRoom(renderer, scene, 0.7);
  const key = new DirectionalLight('#ffffff', 2.4); key.position.set(-3, 4, 5);
  const rim = new DirectionalLight('#d8ffe9', 2.4); rim.position.set(3, 1, -4);
  const bracelet = makeBracelet(), g = bracelet.group;
  scene.add(key, rim, g);
  let wide = true, open = 0;
  const pointer = new Vector2(), eased = new Vector2(), v = new Vector3();
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight; wide = w / h > 1.1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.set(0, 0, wide ? 7 : 8); camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage); resize();
  if (matchMedia('(hover: hover)').matches) card.addEventListener('pointermove', (e) => pointer.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1));
  function frame(dt, time) {
    const r = stage.getBoundingClientRect();
    open = mix(open, step(0.35, 0.95, (innerHeight - r.top) / r.height), 1 - Math.exp(-dt * 6));
    eased.lerp(pointer, 1 - Math.exp(-dt * 4));
    bracelet.open(open);
    const beat = Math.pow(Math.max(0, Math.sin(time * 4.6)), 8);
    bracelet.led.emissiveIntensity = 1 + beat * 6; bracelet.ledLight.intensity = open * (0.4 + beat * 1.6);
    g.rotation.set(mix(0.2, wide ? 0.2 : -0.95, open) + eased.y * 0.08, mix(-0.5, wide ? 1.02 : 0.4, open) + eased.x * 0.15, 0);
    g.scale.setScalar(wide ? mix(1, 1.12, open) : mix(0.9, 0.78, open));
    // keep the opened parts centred
    v.set(0, 0, 0.72 * open).applyEuler(g.rotation).multiplyScalar(g.scale.x); g.position.copy(v).negate();
    g.updateMatrixWorld(true); camera.updateMatrixWorld();
    if (innerWidth >= 900) for (const [i, tag] of tags.entries()) {
      const up = i % 2 ? -1 : 1;
      bracelet.anchor(tag.dataset.part, v.set(0, up * (+tag.dataset.edge + 0.22), 0)).project(camera);
      tag.style.transform = `translate(${((v.x + 1) / 2 * stage.clientWidth).toFixed(1)}px, ${(stage.offsetTop + (1 - v.y) / 2 * stage.clientHeight).toFixed(1)}px)`;
      tag.style.opacity = step(0.6, 0.95, open);
    } else for (const tag of tags) tag.style.transform = tag.style.opacity = '';
    renderer.render(scene, camera);
  }
  frame(0, 0);
  root.classList.add('is-drawn');
  loop(stage, frame);
}

/* ---------- The Fessi Optic glasses ---------- */
const FINISHES = {
  gold: { metal: '#DFB061', top: [46, 46, 46, 0.82], bottom: [46, 46, 46, 0.82] },
  silver: { metal: '#D9DADD', top: [58, 61, 66, 0.9], bottom: [169, 172, 177, 0.35] },
  rose: { metal: '#E3AE97', top: [74, 48, 34, 0.9], bottom: [185, 138, 99, 0.35] },
};
async function startGlasses() {
  const root = document.querySelector('.eyewear');
  const stage = root.querySelector('.eyewear-stage');
  const canvas = root.querySelector('canvas');
  const gltf = await new GLTFLoader().loadAsync(root.dataset.model);
  const renderer = makeRenderer(canvas, true);
  renderer.toneMappingExposure = 1.05;
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 50);
  addRoom(renderer, scene, 0.9);
  const key = new DirectionalLight('#fff6e6', 2.2); key.position.set(2, 4, 4); scene.add(key);
  const model = gltf.scene; model.scale.setScalar(16); model.position.set(0, 0.25, 0.95);
  const pivot = new Group(); pivot.add(model); scene.add(pivot);
  const shade = new Mesh(new PlaneGeometry(4.6, 4.2).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; void main(){ float d = length((vUv - .5) * vec2(2., 2.2)); gl_FragColor = vec4(0.,0.,0., .5 * pow(1. - smoothstep(0., 1., d), 1.6)); }' }));
  shade.position.y = -0.62; pivot.add(shade);
  const mats = {};
  model.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats[m.name] = m; });
  const lensData = new Uint8Array(4 * 64);
  const lensMap = new DataTexture(lensData, 1, 64, RGBAFormat); lensMap.colorSpace = SRGBColorSpace; lensMap.magFilter = lensMap.minFilter = LinearFilter;
  Object.assign(mats.mat_lens, { map: lensMap, opacity: 1, transparent: true }); mats.mat_lens.color.set('#fff'); mats.mat_lens.needsUpdate = true;
  const metal = new Color(FINISHES.gold.metal), now = [...FINISHES.gold.top, ...FINISHES.gold.bottom];
  let goal = FINISHES.gold;
  const buttons = [...root.querySelectorAll('[data-finish]')];
  buttons.forEach((b) => b.addEventListener('click', () => { goal = FINISHES[b.dataset.finish]; buttons.forEach((o) => o.setAttribute('aria-pressed', o === b)); }));

  let drag = 0, velocity = 0, held = null, spin = 0;
  canvas.addEventListener('pointerdown', (e) => { held = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (held === null) return; velocity = (e.clientX - held) * 0.008; drag += velocity; held = e.clientX; });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { held = null; });
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.set(0, 0.7, Math.max(7.2, 7.6 / camera.aspect)); camera.lookAt(0, -0.32, 0); camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage); resize();
  function frame(dt) {
    const r = root.getBoundingClientRect(), seen = clamp((innerHeight - r.top) / (innerHeight + r.height));
    if (held === null) { drag += velocity; velocity *= Math.exp(-dt * 4); }
    spin = mix(spin, mix(-1.25, 0.75, seen), 1 - Math.exp(-dt * 6));
    pivot.rotation.y = spin + drag;
    const k = 1 - Math.exp(-dt * 6);
    metal.lerp(new Color(goal.metal), k); mats.mat_metal.color.copy(metal); mats.mat_logo?.color.copy(metal);
    [...goal.top, ...goal.bottom].forEach((n, i) => { now[i] = mix(now[i], n, k); });
    for (let y = 0; y < 64; y++) for (let c = 0; c < 4; c++) lensData[y * 4 + c] = mix(now[4 + c], now[c], y / 63) * (c === 3 ? 255 : 1);
    lensMap.needsUpdate = true;
    renderer.render(scene, camera);
  }
  frame(1);
  root.classList.add('is-drawn');
  loop(stage, frame);
}

// Each scene starts shortly before it is reached
const near = (selector, start) => {
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    Promise.resolve().then(start).catch((err) => console.warn('3D scene unavailable', err));
  }, { rootMargin: '1200px' });
  io.observe(document.querySelector(selector));
};
near('.film', startFilm);
near('.device', startDevice);
near('.eyewear', startGlasses);
