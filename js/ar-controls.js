import * as THREE from 'three';

export function normalizeModelScale(model, targetHeight = 0.82, minScale = 0.5, maxScale = 2.0) {
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (size.y > 0) {
    const normScale = THREE.MathUtils.clamp(targetHeight / size.y, minScale, maxScale);
    model.scale.setScalar(normScale);
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y; // tempelkan bagian bawah ke y = 0
  }
}

export function createReticle() {
  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.2, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  return reticle;
}