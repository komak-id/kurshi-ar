import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function setupLighting(scene, renderer) {
  // Environment fallback tetap
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;

  // Lampu arah dasar untuk shadow
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
  dirLight.position.set(2, 4, 2);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  scene.add(dirLight);

  // Shadow catcher di lantai
  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.ShadowMaterial({ opacity: 0.35 })
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.receiveShadow = true;
  shadowCatcher.visible = false;
  scene.add(shadowCatcher);

  return { dirLight, shadowCatcher };
}

export function applyLightEstimation(frame, lightProbe, dirLight) {
  if (!frame || !lightProbe || !frame.getLightEstimate) return;
  const estimate = frame.getLightEstimate(lightProbe);
  if (!estimate) return;

  const { primaryLightDirection, primaryLightIntensity } = estimate;
  if (primaryLightDirection) {
    dirLight.position.set(
      primaryLightDirection.x,
      primaryLightDirection.y,
      primaryLightDirection.z
    ).normalize().multiplyScalar(5);
  }
  if (primaryLightIntensity) {
    const rawIntensity = Math.max(
      primaryLightIntensity.x,
      primaryLightIntensity.y,
      primaryLightIntensity.z
    );
    // Clamp agar ruangan gelap/silau tidak merusak kontras
    dirLight.intensity = THREE.MathUtils.clamp(rawIntensity, 0.4, 2.2);
  }
}