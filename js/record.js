import * as THREE from 'three';

// Merekam gambar kamera + kursi (butuh fitur WebXR "camera-access")
export function createRecorder(renderer, scene, reticle) {
  const recordBtn = document.getElementById('record-btn');
  const link = document.getElementById('download-link');
  const output = document.createElement('canvas');
  const flip = document.createElement('canvas');
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = false;
  camera.matrixWorldAutoUpdate = false;

  const cameraTexture = new THREE.Texture();
  const quadScene = new THREE.Scene();
  const quadCamera = new THREE.Camera();
  const material = new THREE.ShaderMaterial({
    uniforms: { cam: { value: cameraTexture }, obj: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D cam; uniform sampler2D obj; varying vec2 vUv;
      void main(){
        vec3 bg = texture2D(cam, vUv).rgb;
        vec4 o = texture2D(obj, vUv);
        vec3 color = pow(o.rgb / max(o.a, 0.001), vec3(1.0 / 2.2));
        gl_FragColor = vec4(mix(bg, color, o.a), 1.0);
      }`
  });
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  let binding, session, objectTarget, finalTarget, pixels, recorder;
  let wanted = false;
  let lastTime = 0;

  function stop() {
    wanted = false;
    if (recorder?.state === 'recording') recorder.stop();
    recorder = null;
    recordBtn.textContent = 'Rekam';
  }

  recordBtn.addEventListener('click', () => {
    if (wanted) return stop();
    if (!window.MediaRecorder || !window.XRWebGLBinding) {
      recordBtn.textContent = 'Rekam tidak didukung';
      return;
    }
    wanted = true;
    link.hidden = true;
    recordBtn.textContent = 'Menyiapkan…';
  });

  function start() {
    const type = ['video/mp4', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const chunks = [];
    recorder = new MediaRecorder(output.captureStream(20), type ? { mimeType: type } : {});
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: chunks[0]?.type });
      if (link.href) URL.revokeObjectURL(link.href);
      link.href = URL.createObjectURL(blob);
      link.download = 'kursi-ar.' + (blob.type.includes('mp4') ? 'mp4' : 'webm');
      link.hidden = false;
    };
    recorder.start(1000);
    recordBtn.textContent = 'Stop';
  }

  function capture(time, frame, referenceSpace) {
    if (!wanted || time - lastTime < 50) return;
    lastTime = time;
    const view = frame.getViewerPose(referenceSpace)?.views[0];
    if (!view?.camera) {
      stop();
      recordBtn.textContent = 'Rekam tidak didukung';
      return;
    }

    if (session !== frame.session) {
      session = frame.session;
      binding = new XRWebGLBinding(session, renderer.getContext());
    }
    renderer.properties.get(cameraTexture).__webglTexture = binding.getCameraImage(view.camera);

    const width = 480;
    const height = 2 * Math.round((width * view.camera.height) / view.camera.width / 2);
    if (output.width !== width || output.height !== height) {
      output.width = flip.width = width;
      output.height = flip.height = height;
      objectTarget?.dispose();
      finalTarget?.dispose();
      objectTarget = new THREE.WebGLRenderTarget(width, height);
      finalTarget = new THREE.WebGLRenderTarget(width, height);
      pixels = new Uint8Array(width * height * 4);
      material.uniforms.obj.value = objectTarget.texture;
    }

    camera.matrix.fromArray(view.transform.matrix);
    camera.matrixWorld.copy(camera.matrix);
    camera.matrixWorldInverse.copy(camera.matrix).invert();
    camera.projectionMatrix.fromArray(view.projectionMatrix);

    const previous = renderer.getRenderTarget();
    const reticleVisible = reticle.visible;
    reticle.visible = false;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(objectTarget);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(finalTarget);
    renderer.render(quadScene, quadCamera);
    renderer.readRenderTargetPixels(finalTarget, 0, 0, width, height, pixels);
    renderer.setRenderTarget(previous);
    renderer.xr.enabled = true;
    reticle.visible = reticleVisible;

    // Gambar WebGL terbalik, jadi dibalik dulu
    flip.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), width, height), 0, 0);
    const ctx = output.getContext('2d');
    ctx.setTransform(1, 0, 0, -1, 0, height);
    ctx.drawImage(flip, 0, 0);

    if (!recorder) start();
  }

  return { capture, stop };
}
