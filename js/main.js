import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARButton } from 'three/addons/webxr/ARButton.js';
import { createRecorder } from './record.js';
import { setupLighting, applyLightEstimation } from './lighting.js';
import { normalizeModelScale } from './ar-controls.js';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 20);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const { dirLight, shadowCatcher } = setupLighting(scene, renderer);

const chairRoot = new THREE.Group();
chairRoot.visible = false;
scene.add(chairRoot);

let modelLoaded = false;

// Tampilan kursi di layar sebelum AR dimulai
function showPreview() {
  if (!modelLoaded) return;
  chairRoot.position.set(0, -0.4, -1.5);
  chairRoot.rotation.y = 0;
  shadowCatcher.position.copy(chairRoot.position);
  chairRoot.visible = true;
  shadowCatcher.visible = true;
}

const loader = new GLTFLoader();
loader.load(
  './assets/models/kursi.glb',
  (gltf) => {
    const model = gltf.scene;
    normalizeModelScale(model, 0.82);
    chairRoot.add(model);
    modelLoaded = true;
    if (!renderer.xr.isPresenting) showPreview();
  },
  undefined,
  (err) => alert('Gagal memuat kursi.glb: ' + err.message)
);

// Bidik kotak hijau dan titik-titik merah penanda lantai
const reticle = new THREE.Group();
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

const green = new THREE.MeshBasicMaterial({ color: 0x00ff44 });
function addBar(w, d, x, z) {
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), green);
  bar.position.set(x, 0.002, z);
  reticle.add(bar);
}
for (const x of [-1, 1]) {
  for (const z of [-1, 1]) {
    addBar(0.08, 0.02, x * 0.16, z * 0.19);
    addBar(0.02, 0.08, x * 0.19, z * 0.16);
  }
}

const dots = [];
for (let x = -6; x <= 6; x++) {
  for (let z = -6; z <= 6; z++) {
    if (Math.hypot(x, z) <= 6) dots.push(x * 0.12, 0.001, z * 0.12);
  }
}
const dotGeometry = new THREE.BufferGeometry();
dotGeometry.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
reticle.add(new THREE.Points(dotGeometry, new THREE.PointsMaterial({ color: 0xff3355, size: 0.018 })));

// Tombol dan tulisan petunjuk di layar AR
const arBtn = document.getElementById('ar-btn');
const overlay = document.getElementById('overlay');
const hint = document.getElementById('hint');
const moveBtn = document.getElementById('move-btn');
const xrButton = ARButton.createButton(renderer, {
  requiredFeatures: ['hit-test'],
  optionalFeatures: ['light-estimation', 'anchors', 'dom-overlay', 'camera-access'],
  domOverlay: { root: overlay }
});
document.body.appendChild(xrButton);
arBtn.addEventListener('click', () => xrButton.click());

const recorder = createRecorder(renderer, scene, reticle);

let hitTestSource = null;
let lightProbe = null;
let lastHit = null;
let anchor = null;
let placed = false;
let wantPlace = false;

function unlock() {
  if (anchor) anchor.delete();
  anchor = null;
  placed = false;
  wantPlace = false;
  chairRoot.visible = false;
  shadowCatcher.visible = false;
  moveBtn.hidden = true;
}

// Sentuhan pada tombol tidak boleh dianggap menaruh kursi
for (const button of overlay.querySelectorAll('button')) {
  button.addEventListener('beforexrselect', (e) => e.preventDefault());
}
moveBtn.addEventListener('click', unlock);
document.getElementById('exit-btn').addEventListener('click', () => renderer.xr.getSession()?.end());

const controller = renderer.xr.getController(0);
controller.addEventListener('select', () => {
  if (!placed) wantPlace = true;
});
scene.add(controller);

renderer.xr.addEventListener('sessionstart', async () => {
  unlock();
  overlay.hidden = false;
  const session = renderer.xr.getSession();

  const viewerSpace = await session.requestReferenceSpace('viewer');
  hitTestSource = await session.requestHitTestSource({ space: viewerSpace });

  if (session.requestLightProbe) {
    try {
      lightProbe = await session.requestLightProbe();
    } catch {
      lightProbe = null;
    }
  }
});

renderer.xr.addEventListener('sessionend', () => {
  recorder.stop();
  unlock();
  hitTestSource = null;
  lightProbe = null;
  lastHit = null;
  reticle.visible = false;
  overlay.hidden = true;
  camera.position.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);
  showPreview();
});

function placeChair() {
  chairRoot.position.setFromMatrixPosition(reticle.matrix);
  // Hadapkan kursi ke arah pengguna
  const eye = new THREE.Vector3().setFromMatrixPosition(renderer.xr.getCamera().matrixWorld);
  chairRoot.rotation.y = Math.atan2(eye.x - chairRoot.position.x, eye.z - chairRoot.position.z);
  shadowCatcher.position.copy(chairRoot.position);
  chairRoot.visible = true;
  shadowCatcher.visible = true;
  placed = true;
  moveBtn.hidden = false;

  // Kunci posisi dengan anchor jika HP mendukung
  lastHit.createAnchor?.().then((a) => {
    if (placed) anchor = a;
    else a.delete();
  }).catch(() => {});
}

renderer.setAnimationLoop((timestamp, frame) => {
  if (frame) {
    const referenceSpace = renderer.xr.getReferenceSpace();

    reticle.visible = false;
    if (hitTestSource && !placed) {
      const results = frame.getHitTestResults(hitTestSource);
      if (results.length > 0) {
        lastHit = results[0];
        reticle.visible = true;
        reticle.matrix.fromArray(lastHit.getPose(referenceSpace).transform.matrix);
      }
    }

    if (wantPlace) {
      if (reticle.visible && modelLoaded) placeChair();
      wantPlace = false;
    }

    if (anchor && frame.trackedAnchors?.has(anchor)) {
      const pose = frame.getPose(anchor.anchorSpace, referenceSpace);
      if (pose) {
        chairRoot.position.copy(pose.transform.position);
        shadowCatcher.position.copy(chairRoot.position);
      }
    }

    if (!modelLoaded) hint.textContent = 'Memuat kursi…';
    else if (placed) hint.textContent = 'Kursi terkunci di lantai';
    else if (reticle.visible) hint.textContent = 'Ketuk layar untuk menaruh kursi';
    else hint.textContent = 'Arahkan HP ke lantai, gerakkan pelan-pelan';

    applyLightEstimation(frame, lightProbe, dirLight);
  }

  renderer.render(scene, camera);
  if (frame) recorder.capture(timestamp, frame, renderer.xr.getReferenceSpace());
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
