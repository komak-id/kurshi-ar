import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARButton } from 'three/addons/webxr/ARButton.js';
import { setupLighting, applyLightEstimation } from './lighting.js';
import { normalizeModelScale, createReticle } from './ar-controls.js';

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
const reticle = createReticle();
scene.add(reticle);

const chairRoot = new THREE.Group();
chairRoot.visible = false;
scene.add(chairRoot);

let modelLoaded = false;

// Tampilan kursi di layar sebelum AR dimulai
function showPreview() {
  if (!modelLoaded) return;
  chairRoot.position.set(0, -0.4, -1.5);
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

// Setup WebXR ARButton
const arBtn = document.getElementById('ar-btn');
const xrButton = ARButton.createButton(renderer, {
  requiredFeatures: ['hit-test'],
  optionalFeatures: ['light-estimation']
});
xrButton.style.display = 'none';
document.body.appendChild(xrButton);
arBtn.addEventListener('click', () => xrButton.click());

let hitTestSource = null;
let hitTestSourceRequested = false;
let lightProbe = null;

// Ketuk layar untuk menaruh kursi di posisi lingkaran
const controller = renderer.xr.getController(0);
let chairPlaced = false;

function placeChair() {
  if (!reticle.visible || !modelLoaded) return;
  chairRoot.position.setFromMatrixPosition(reticle.matrix);
  shadowCatcher.position.copy(chairRoot.position);
  chairRoot.visible = true;
  shadowCatcher.visible = true;
  chairPlaced = true;
}

controller.addEventListener('select', placeChair);
scene.add(controller);

renderer.xr.addEventListener('sessionstart', async () => {
  chairRoot.visible = false;
  shadowCatcher.visible = false;
  chairPlaced = false;

  const session = renderer.xr.getSession();
  if (session.requestLightProbe) {
    try {
      lightProbe = await session.requestLightProbe();
    } catch {
      lightProbe = null;
    }
  }
});

renderer.xr.addEventListener('sessionend', () => {
  hitTestSourceRequested = false;
  hitTestSource = null;
  lightProbe = null;
  reticle.visible = false;
  camera.position.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);
  showPreview();
});

renderer.setAnimationLoop((timestamp, frame) => {
  if (frame) {
    const referenceSpace = renderer.xr.getReferenceSpace();
    const session = renderer.xr.getSession();

    if (!hitTestSourceRequested) {
      session.requestReferenceSpace('viewer').then((refSpace) => {
        session.requestHitTestSource({ space: refSpace }).then((source) => {
          hitTestSource = source;
        });
      });
      hitTestSourceRequested = true;
    }

    if (hitTestSource) {
      const hitTestResults = frame.getHitTestResults(hitTestSource);
      if (hitTestResults.length > 0) {
        const hit = hitTestResults[0];
        reticle.visible = true;
        reticle.matrix.fromArray(hit.getPose(referenceSpace).transform.matrix);
      } else {
        reticle.visible = false;
      }
    }

    // Taruh kursi otomatis saat lantai pertama kali terdeteksi
    if (!chairPlaced) placeChair();

    applyLightEstimation(frame, lightProbe, dirLight);
  }

  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
