import * as THREE from 'three';

export function normalizeModelScale(model, targetHeight = 0.82) {
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  console.log('Ukuran asli model:', size);
  if (size.y <= 0) return;

  model.scale.multiplyScalar(targetHeight / size.y);
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x; // tengahkan
  model.position.z -= center.z;
  model.position.y -= box.min.y; // alas di y = 0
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
