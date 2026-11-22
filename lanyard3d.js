/* Lanyard 3D — port dari repo 3d_lanyard (components/band/App.js).
   three.js + fisika tali verlet 3D. Card = kartu.glb, texture diganti foto profil.
   Tali = TubeGeometry mengikuti kurva CatmullRom (pengganti meshline).
   Struktur: anchor fixed di atas -> rantai joint (j1,j2,j3) -> card tergantung. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const GLB = "assets/kartu.glb";
const BAND = "assets/bandd.png";
const PHOTO = "assets/me.jpeg"; // texture pengganti materials.base.map

  const canvas = document.getElementById("lanyardCanvas");
if (canvas) init(canvas);

function init(canvas) {
  const wrap = canvas.parentElement;
  const cardStage = wrap.parentElement;
  
  // Observer: hide lanyard jika bukan di hero
  const heroSection = document.getElementById('home');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        cardStage.style.display = 'block';
      } else {
        cardStage.style.display = 'none';
      }
    });
  }, { threshold: 0.1 }); // ambil 10% visibility
  observer.observe(heroSection);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const CAM_Z = 10, FOV = 25;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);

  /* environment lembut (pengganti Lightformer drei) */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.AmbientLight(0xffffff, Math.PI));

  /* --- geometri skala (framing view fov25 @ z13 -> tinggi view 5.76) ---
     Setelah bake world, GLB: kartu x ±0.358+Tx, y 0.023..0.991, puncak clip y 1.198.
     inner digeser supaya puncak clip = origin lokal cardGroup; kartu menggantung
     di bawahnya, jadi tak perlu offset tambahan. */
  const CARD_SCALE = 3.0;                            // tinggi kartu world ~3.0
  const CARD_W = 0.716, CARD_H = 0.968;              // ukuran kartu (pra-scale, hasil bake)
  const CARD_BOTTOM = 1.175;                          // jarak origin(clip) ke dasar kartu (pra-scale)

  /* --- rantai joint (verlet 3D), semua world-space --- */
  const ANCHOR = new THREE.Vector3(0, 2.85, 0);      // pangkal tali; di-update di layout()
  const COUNT = 7;                                   // anchor + j1..j6 (tali lebih pendek)
  const REST = 0.22;                                 // panjang segmen
  const joints = [];
  for (let i = 0; i < COUNT; i++) {
    const p = new THREE.Vector3().copy(ANCHOR).add(new THREE.Vector3(0, -REST * i, 0));
    joints.push({ p, prev: p.clone() });
  }

  /* --- card --- */
  let card = null;
  const cardGroup = new THREE.Group();
  cardGroup.scale.setScalar(CARD_SCALE);
  /* inner: geser GLB (kini world-baked) supaya puncak clip jatuh di origin lokal */
  const inner = new THREE.Group();
  inner.position.set(0.1741, -1.1979, -0.4368);
  /* ponytail: GLB sudah orientasi benar (clip di atas, y=1.198). Geser saja ke origin.
     rotasi π dulu salah — bikin card muncul terbalik & terlempar ke kanan. */
  cardGroup.add(inner);
  scene.add(cardGroup);

  /* tali: tube mengikuti kurva */
  const bandCurve = new THREE.CatmullRomCurve3(joints.map(j => j.p.clone()));
  const bandGeo = new THREE.TubeGeometry(bandCurve, 32, 0.11, 8, false);
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a, roughness: 0.6, emissive: 0x2a2a2a, emissiveIntensity: 0.6,
  });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.frustumCulled = false;
  scene.add(band);

  /* --- muat GLB kartu + texture --- */
  const loader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  Promise.all([
    loader.loadAsync(GLB),
    texLoader.loadAsync(PHOTO),
    texLoader.loadAsync(BAND),
  ]).then(([gltf, photoTex, bandTex]) => {
    const nodes = {};
    const materials = {};
    gltf.scene.traverse(o => {
      if (o.isMesh) {
        nodes[o.name] = o;
        if (o.material) materials[o.material.name] = o.material;
      }
    });
    photoTex.anisotropy = 16;
    photoTex.wrapS = photoTex.wrapT = THREE.RepeatWrapping;
    photoTex.repeat.set(1, -1);     // flip vertikal (Y inverted)
    photoTex.offset.set(0, 1);       // offset compensasi flip
    photoTex.needsUpdate = true;
    bandTex.wrapS = bandTex.wrapT = THREE.RepeatWrapping;
    bandTex.repeat.set(-4, 1);
    bandMat.map = bandTex;
    bandMat.color.set(0xffffff);
    bandMat.needsUpdate = true;

    /* bake world matrix ke geometry, lalu posisikan via container tunggal */
    gltf.scene.updateMatrixWorld(true);
    const bake = (mesh) => {
      const m = mesh.clone();
      m.geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      m.scale.set(1, 1, 1);
      return m;
    };

    if (nodes.card) {
      card = bake(nodes.card);
      card.name = "card";
      card.material = new THREE.MeshPhysicalMaterial({
        map: photoTex, clearcoat: 1,
        clearcoatRoughness: 0.15, roughness: 0.3, metalness: 0.5,
      });
      // Perbaiki foto memenuhi kartu dengan UV offset (pakai tiling transposed)
      card.material.map.repeat.set(1, 1);
      card.material.map.offset.set(0, 0);
      // SET FOTO MEMENUHI KARTU (tidak perlu UV adjustment, skala default harus OK)
      // baking sudah normal, card (map) tetap envelop full mesh
      inner.add(card);
    }
    /* debug: foto memenuhi kartu? */
    console.log("lanyard3d: foto size =", photoTex.image?.naturalWidth, "x", photoTex.image?.naturalHeight);
    if (card) {
      const uv = card.geometry.attributes.uv;
      console.log("lanyard3d: UV point =", uv.array.length / uv.itemSize, "vertices");
    }
    const metalMat = materials.metal
      ? materials.metal.clone()
      : new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 1, roughness: 0.3 });
    if (nodes.clip) {
      const clip = bake(nodes.clip);
      clip.name = "clip";
      clip.material = metalMat;
      inner.add(clip);
    }
    if (nodes.clamp) {
      const clamp = bake(nodes.clamp);
      clamp.name = "clamp";
      clamp.material = metalMat.clone();
      inner.add(clamp);
    }
    /* sembunyikan fallback DOM */
    const fb = wrap.parentElement.querySelector(".card-fallback");
    if (fb) fb.style.display = "none";
  }).catch(err => console.warn("lanyard3d: gagal muat aset", err));

  /* --- drag --- */
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  const plane = new THREE.Plane();
  const PLANE_NORMAL_ = new THREE.Vector3(0, 0, 1);
  const planeHit = new THREE.Vector3();
  const dragOffset = new THREE.Vector3();
  let dragging = false;

  function setPtr(e) {
    const r = canvas.getBoundingClientRect();
    ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }
  function hitCard(e) {
    setPtr(e);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObject(cardGroup, true).length > 0;
  }
  window.addEventListener("pointerdown", (e) => {
    if (!hitCard(e)) return;
    dragging = true;
    canvas.classList.add("grabbing");
    document.body.style.cursor = "grabbing";
    try { e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); } catch (_) {}
    /* plane drag: z konstan (kamera selalu menghadap -z) */
    plane.setFromNormalAndCoplanarPoint(
      PLANE_NORMAL_,
      cardGroup.getWorldPosition(new THREE.Vector3()));
    ray.setFromCamera(ptr, camera);
    ray.ray.intersectPlane(plane, planeHit);
    dragOffset.copy(cardGroup.getWorldPosition(new THREE.Vector3())).sub(planeHit);
    e.preventDefault();
  });
  window.addEventListener("pointermove", (e) => {
    if (dragging) {
      setPtr(e);
      ray.setFromCamera(ptr, camera);
      ray.ray.intersectPlane(plane, planeHit);
      /* clamp: card (w x h world) tetap di dalam seluruh viewport */
      const hw = CARD_W * CARD_SCALE / 2 + 0.15, hb = CARD_BOTTOM * CARD_SCALE;
      const viewH = 2 * Math.tan(FOV * Math.PI / 360) * CAM_Z;
      const viewW = viewH * camera.aspect;
      planeHit.add(dragOffset);
      planeHit.x = THREE.MathUtils.clamp(planeHit.x, -viewW / 2 + hw, viewW / 2 - hw);
      planeHit.y = THREE.MathUtils.clamp(planeHit.y, -viewH / 2 + hb, viewH / 2);
      cardGroup.position.set(planeHit.x, planeHit.y, 0);
    } else {
      document.body.style.cursor = hitCard(e) ? "grab" : "";
    }
  });
  function release(e) {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove("grabbing");
    document.body.style.cursor = "";
    try { if (e.pointerId !== undefined) e.target.releasePointerCapture && e.target.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);

  /* --- resize + layout: tali masuk dari tepi atas, kartu di kolom kanan --- */
  function resize() {
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    /* tepi view di z=0 */
    const viewH = 2 * Math.tan(FOV * Math.PI / 360) * CAM_Z;
    const viewW = viewH * camera.aspect;
    /* gantungan di atas tepi atas layar, agak ke kanan (kolom hero).
       wrap sempit (mobile) -> x tengah, biar kartu tak keluar tepi. */
    const hw0 = CARD_W * CARD_SCALE / 2 + 0.15;
    const ax = viewW / 2 - hw0 > viewW * 0.30 ? viewW * 0.30 : 0;
    ANCHOR.set(ax, viewH / 2 + REST * 2, 0);
    /* reset rantai lurus dari anchor */
    for (let i = 0; i < COUNT; i++) {
      joints[i].p.copy(ANCHOR).add(new THREE.Vector3(0, -REST * i, 0));
      joints[i].prev.copy(joints[i].p);
    }
    cardGroup.position.copy(joints[COUNT - 1].p);
    cardGroup.rotation.z = 0;
  }
  resize();
  new ResizeObserver(resize).observe(wrap);

  /* --- fisika tali + card --- */
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  const pieceCurve = new THREE.CatmullRomCurve3(
    [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    false, "centripetal");
  let last = performance.now();

  function step(now) {
    const dt = Math.min((now - last) / 1000, 1 / 40);
    last = now;
    const G = 22;        // gravitasi (skala unit App.js: -40)
    const DAMP = 0.96;
    const ITER = 6;

    /* anchor tetap */
    joints[0].p.copy(ANCHOR);
    joints[0].prev.copy(ANCHOR);

    /* verlet tiap joint */
    for (let i = 1; i < COUNT; i++) {
      const j = joints[i];
      tmpA.copy(j.p).sub(j.prev).multiplyScalar(DAMP);
      j.prev.copy(j.p);
      j.p.add(tmpA);
      j.p.y -= G * dt * dt;
    }

    /* ujung tali = titik gantung card (jika drag, ikut card) */
    const end = joints[COUNT - 1];

    /* constraint jarak + arah (relaksasi) */
    for (let k = 0; k < ITER; k++) {
      for (let i = 0; i < COUNT - 1; i++) {
        const a = joints[i].p, b = joints[i + 1].p;
        tmpA.copy(b).sub(a);
        const dist = tmpA.length() || 1e-4;
        tmpA.multiplyScalar((dist - REST) / dist * 0.5);
        if (i !== 0) a.add(tmpA);
        b.sub(tmpA);
      }
      joints[0].p.copy(ANCHOR);
    }

    if (dragging) {
      /* titik gantung = puncak clip = origin cardGroup */
      end.p.copy(cardGroup.position);
      end.prev.copy(end.p);
    }

    /* card menggantung: origin cardGroup (= clip top) menempel di ujung tali */
    if (!dragging) {
      cardGroup.position.set(end.p.x, end.p.y, end.p.z);
      /* orientasi card mengikuti arah tali (0 saat tali lurus vertikal) */
      const ang = joints[COUNT - 2].p.clone().sub(end.p).normalize();
      cardGroup.rotation.z = -Math.atan2(ang.x, ang.y);
    }

    /* update tube tali — langsung dari pieceCurve (tanpa getPoints perantara) */
    pieceCurve.points[0].copy(joints[COUNT - 1].p);
    pieceCurve.points[1].copy(joints[COUNT - 2].p);
    pieceCurve.points[2].copy(joints[Math.max(1, COUNT - 3)].p);
    pieceCurve.points[3].copy(joints[0].p);
    const newGeo = new THREE.TubeGeometry(pieceCurve, 32, 0.11, 8, false);
    newGeo.computeBoundingBox();
    band.geometry.dispose();
    band.geometry = newGeo;

    renderer.render(scene, camera);
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
