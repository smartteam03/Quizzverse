import * as THREE from 'three';
import { WORLDS } from './worlds.js';
import { ClassroomManager } from './classroom.js';
import { sound } from './sound.js';
import { SUPABASE_CONFIG, isSupabaseConfigured } from './supabase.config.js';

const STORAGE_KEY = 'quizzverse_save_v4';
const TEACHER_PIN = '849201'; // Ganti dengan PIN rahasia guru

function verifyTeacherPin() {
  if (sessionStorage.getItem('qv_teacher_verified') === '1') return true;
  const input = prompt('Masukkan PIN Guru:');
  if (input === TEACHER_PIN) {
    sessionStorage.setItem('qv_teacher_verified', '1');
    return true;
  }
  alert('PIN Guru salah.');
  return false;
}

const DEFAULT_PACK = {
  judul: 'Paket Jelajah QuizzVerse',
  mapel: [
    {
      id: 'mtk',
      nama: 'Gedung Matematika',
      badge: 'Matematika',
      warna: '#ef4444',
      waktu: 20,
      materi: 'Pecahan menyatakan bagian dari keseluruhan. Samakan penyebut sebelum menjumlahkan.',
      soal: [
        {
          q: 'Hasil dari 1/2 + 1/4 adalah...',
          gambar: '',
          opsi: ['3/4', '2/6', '1/6', '2/4'],
          opsiGambar: ['', '', '', ''],
          jawab: 0,
          bahas: '1/2 = 2/4, jadi 2/4 + 1/4 = 3/4.'
        },
        {
          q: 'Luas persegi bersisi 6 cm adalah...',
          gambar: '',
          opsi: ['24 cm²', '36 cm²', '12 cm²', '30 cm²'],
          opsiGambar: ['', '', '', ''],
          jawab: 1,
          bahas: '6 × 6 = 36 cm².'
        }
      ]
    },
    {
      id: 'ipa',
      nama: 'Laboratorium Sains',
      badge: 'IPA',
      warna: '#10b981',
      waktu: 20,
      materi: 'Fotosintesis adalah proses tumbuhan membuat makanan dengan bantuan cahaya matahari.',
      soal: [
        {
          q: 'Gas yang dihasilkan saat fotosintesis adalah...',
          gambar: '',
          opsi: ['CO2', 'Nitrogen', 'Oksigen', 'Hidrogen'],
          opsiGambar: ['', '', '', ''],
          jawab: 2,
          bahas: 'Tumbuhan melepas Oksigen.'
        },
        {
          q: 'Planet terdekat dari Matahari adalah...',
          gambar: '',
          opsi: ['Venus', 'Mars', 'Merkurius', 'Bumi'],
          opsiGambar: ['', '', '', ''],
          jawab: 2,
          bahas: 'Merkurius paling dekat dengan Matahari.'
        }
      ]
    }
  ]
};

function loadSavedState() {
  const def = {
    xp: 0,
    coins: 0,
    worldId: 'kota_ilmu',
    collectedItems: [],
    player: { name: 'Murid Hebat', shirtColor: '#2563eb', bagColor: '#f97316', hat: 'cap' },
    pack: structuredClone(DEFAULT_PACK)
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      Object.assign(def, s, {
        player: { ...def.player, ...(s.player || {}) },
        pack: s.pack?.mapel?.length ? s.pack : structuredClone(DEFAULT_PACK)
      });
    }
  } catch (_) {}
  return def;
}

const appState = loadSavedState();

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(appState)); } catch (_) {}
}

function updateHUD() {
  document.getElementById('ui-level').textContent = Math.floor(appState.xp / 100) + 1;
  document.getElementById('ui-xp').textContent = appState.xp;
  document.getElementById('ui-coins').textContent = appState.coins;
  document.getElementById('hud-pack-title').textContent = appState.pack.judul || 'QuizzVerse';
}

// Scene 3D & Pencahayaan
const container = document.getElementById('game-container');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 220);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xf0f9ff, 0x1e293b, 0.95));
const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
dirLight.position.set(26, 44, 24);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 5;
dirLight.shadow.camera.far = 120;
const dCam = 42;
dirLight.shadow.camera.left = -dCam;
dirLight.shadow.camera.right = dCam;
dirLight.shadow.camera.top = dCam;
dirLight.shadow.camera.bottom = -dCam;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180),
  new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.85 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const envGroup = new THREE.Group();
scene.add(envGroup);
let activeGravity = 24;
let activeJumpSpeed = 9.2;
let updateWorldEnv = null;

function applyWorld(worldId) {
  const w = WORLDS[worldId] || WORLDS.kota_ilmu;
  appState.worldId = w.id;
  saveState();
  scene.background = new THREE.Color(w.skyColor);
  scene.fog = new THREE.Fog(w.skyColor, w.fogNear, w.fogFar);
  ground.material.color.setHex(w.groundColor);
  activeGravity = w.gravity;
  activeJumpSpeed = w.jumpSpeed;
  const sub = document.querySelector('.brand small');
  if (sub) sub.textContent = `${w.name} • ${w.subtitle}`;
  while (envGroup.children.length) envGroup.remove(envGroup.children[0]);
  updateWorldEnv = w.buildEnv(envGroup) || null;
}
applyWorld(appState.worldId);

// Tombol Grafik Tinggi / Ringan
let highGraphics = true;
const gfxBtn = document.getElementById('btn-toggle-gfx');
gfxBtn?.addEventListener('click', () => {
  highGraphics = !highGraphics;
  renderer.shadowMap.enabled = highGraphics;
  dirLight.castShadow = highGraphics;
  renderer.setPixelRatio(highGraphics ? Math.min(window.devicePixelRatio, 2) : 1);
  scene.traverse((obj) => {
    if (obj.material) obj.material.needsUpdate = true;
  });
  gfxBtn.innerHTML = highGraphics ? '✨ <span>Grafik: Tinggi</span>' : '⚡ <span>Grafik: Ringan</span>';
});

// Suara & Musik Latar
window.addEventListener('pointerdown', () => sound.startBgm(), { once: true });
window.addEventListener('keydown', () => sound.startBgm(), { once: true });
const soundBtn = document.getElementById('btn-toggle-sound');
soundBtn?.addEventListener('click', () => {
  const isMuted = sound.toggleMute();
  soundBtn.innerHTML = isMuted ? '🔇 <span>Bisu</span>' : '🔊 <span>Suara</span>';
});

// Karakter + Animasi Jalan, Lengan & Lompat
const player = new THREE.Group();

const shadowBlob = new THREE.Mesh(
  new THREE.CircleGeometry(0.65, 20),
  new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.32 })
);
shadowBlob.rotation.x = -Math.PI / 2;
shadowBlob.position.y = 0.03;

const shirtMat = new THREE.MeshStandardMaterial({ color: appState.player.shirtColor, roughness: 0.45 });
const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.08, 0.56), shirtMat);
bodyMesh.position.y = 1.05;
bodyMesh.castShadow = true;

const collar = new THREE.Mesh(
  new THREE.BoxGeometry(0.55, 0.14, 0.6),
  new THREE.MeshStandardMaterial({ color: 0xffffff })
);
collar.position.set(0, 1.54, 0.02);

const headGroup = new THREE.Group();
headGroup.position.y = 2.05;
const headMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.78, 0.78, 0.78),
  new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
);
headMesh.castShadow = true;

const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.05), eyeMat);
leftEye.position.set(-0.18, 0.06, 0.39);
const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.05), eyeMat);
rightEye.position.set(0.18, 0.06, 0.39);
const mouth = new THREE.Mesh(
  new THREE.BoxGeometry(0.22, 0.06, 0.05),
  new THREE.MeshBasicMaterial({ color: 0xb45309 })
);
mouth.position.set(0, -0.16, 0.39);
headGroup.add(headMesh, leftEye, rightEye, mouth);

const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a });
const leftArmPivot = new THREE.Group();
leftArmPivot.position.set(-0.62, 1.48, 0);
const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.78, 0.28), skinMat);
leftArm.position.y = -0.34;
leftArm.castShadow = true;
leftArmPivot.add(leftArm);

const rightArmPivot = new THREE.Group();
rightArmPivot.position.set(0.62, 1.48, 0);
const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.78, 0.28), skinMat);
rightArm.position.y = -0.34;
rightArm.castShadow = true;
rightArmPivot.add(rightArm);

const bagMat = new THREE.MeshStandardMaterial({ color: appState.player.bagColor, roughness: 0.5 });
const bagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.76, 0.32), bagMat);
bagMesh.position.set(0, 1.08, -0.42);
bagMesh.castShadow = true;

const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc });

function makeLeg(xPos) {
  const pivot = new THREE.Group();
  pivot.position.set(xPos, 0.52, 0);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.34), legMat);
  leg.position.y = -0.21;
  leg.castShadow = true;
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.44), shoeMat);
  shoe.position.set(0, -0.45, 0.05);
  pivot.add(leg, shoe);
  return pivot;
}
const leftLegPivot = makeLeg(-0.22);
const rightLegPivot = makeLeg(0.22);

const hatGroup = new THREE.Group();
hatGroup.position.set(0, 2.52, 0);

function rebuildHatModel(hatType) {
  while (hatGroup.children.length) hatGroup.remove(hatGroup.children[0]);
  if (hatType === 'cap') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.25, 0.82), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.45), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    brim.position.set(0, -0.06, 0.5);
    hatGroup.add(top, brim);
  } else if (hatType === 'crown') {
    hatGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.4, 6), new THREE.MeshStandardMaterial({ color: 0xfacc15 })));
  } else if (hatType === 'antenna') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    stem.position.y = 0.22;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
    bulb.position.y = 0.52;
    hatGroup.add(stem, bulb);
  }
}

function applyCharacterCustomization() {
  shirtMat.color.set(appState.player.shirtColor || '#2563eb');
  bagMat.color.set(appState.player.bagColor || '#f97316');
  rebuildHatModel(appState.player.hat || 'none');
}
applyCharacterCustomization();

player.add(shadowBlob, bodyMesh, collar, headGroup, leftArmPivot, rightArmPivot, bagMesh, leftLegPivot, rightLegPivot, hatGroup);
player.position.set(0, 0, 8);
scene.add(player);

let walkCycle = 0;
function updatePlayerAnimation(dt, moveMag, grounded) {
  shadowBlob.position.y = -player.position.y + 0.03;
  const heightScale = Math.max(0.55, 1 - player.position.y * 0.12);
  shadowBlob.scale.setScalar(heightScale);

  if (!grounded) {
    leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, -0.55, 0.2);
    rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0.45, 0.2);
    leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.8, 0.2);
    rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -0.8, 0.2);
    return;
  }
  if (moveMag > 0.05) {
    const speedMult = keys['ShiftLeft'] || keys['ShiftRight'] ? 16 : 11;
    walkCycle += dt * speedMult * Math.min(1, moveMag);
    const swing = Math.sin(walkCycle) * 0.72;
    leftLegPivot.rotation.x = swing;
    rightLegPivot.rotation.x = -swing;
    leftArmPivot.rotation.x = -swing * 0.85;
    rightArmPivot.rotation.x = swing * 0.85;
    bodyMesh.position.y = 1.05 + Math.abs(Math.cos(walkCycle)) * 0.06;
  } else {
    leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, 0.2);
    rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, 0.2);
    leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, 0, 0.2);
    rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, 0, 0.2);
    bodyMesh.position.y = THREE.MathUtils.lerp(bodyMesh.position.y, 1.05, 0.2);
  }
}

// Gedung Mapel
const buildingsGroup = new THREE.Group();
scene.add(buildingsGroup);
let buildingZones = [];

function createLabelSprite(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(16, 16, 480, 96, 24);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 32px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.length > 22 ? text.slice(0, 21) + '…' : text, 256, 64);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas) }));
  sprite.scale.set(7.2, 1.8, 1);
  return sprite;
}

function rebuildCityBuildings() {
  while (buildingsGroup.children.length) buildingsGroup.remove(buildingsGroup.children[0]);
  buildingZones = [];
  const list = appState.pack.mapel || [];
  list.forEach((mapel, idx) => {
    const radius = Math.max(14, list.length * 3.1);
    const t = list.length === 1 ? 0.5 : idx / (list.length - 1);
    const angle = -Math.PI * 0.85 + t * (-Math.PI * 0.15 - -Math.PI * 0.85);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 4;

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const basePlinth = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.4, 6.8),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
    );
    basePlinth.position.y = 0.2;
    basePlinth.receiveShadow = true;

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(6, 6.2, 6),
      new THREE.MeshStandardMaterial({ color: mapel.warna || '#3b82f6', roughness: 0.45 })
    );
    box.position.y = 3.3;
    box.castShadow = true;
    box.receiveShadow = true;

    const roofTrim = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 0.35, 6.5),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc })
    );
    roofTrim.position.y = 6.55;

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(4.9, 2.3, 4),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    roof.position.y = 7.85;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;

    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45
    });
    [-1.7, 0, 1.7].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.15), winMat);
      win.position.set(wx, 4.5, 3.02);
      group.add(win);
    });

    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 2.6, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    doorFrame.position.set(0, 1.5, 3.02);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.35, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xca8a04, emissiveIntensity: 0.2 })
    );
    door.position.set(0, 1.4, 3.05);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
    [-1.35, 1.35].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.9, 12), pillarMat);
      pillar.position.set(px, 1.65, 3.35);
      pillar.castShadow = true;
      group.add(pillar);
    });

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.35, 1.85, 36),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.05, 4.7);

    const label = createLabelSprite(mapel.nama || 'Gedung');
    label.position.set(0, 9.8, 0);

    group.add(basePlinth, box, roofTrim, roof, doorFrame, door, ring, label);
    buildingsGroup.add(group);
    buildingZones.push({ data: mapel, doorWorldPos: new THREE.Vector3(x, 0, z + 4.7) });
  });
}
rebuildCityBuildings();
updateHUD();

// Koin & Buku Ilmu 3D yang Bisa Dipungut
const WORLD_COLLECTIBLES = [
  { id: 'c1', kind: 'coin', value: 5, xp: 5, pos: { x: 0, z: 3 } },
  { id: 'c2', kind: 'coin', value: 5, xp: 5, pos: { x: -4, z: -6 } },
  { id: 'c3', kind: 'coin', value: 5, xp: 5, pos: { x: 4, z: -6 } },
  { id: 'c4', kind: 'coin', value: 10, xp: 10, pos: { x: 0, z: -15 } },
  { id: 'b1', kind: 'book', title: 'Buku Logika', value: 15, xp: 20, pos: { x: -12, z: -4 } },
  { id: 'b2', kind: 'book', title: 'Buku Sains', value: 15, xp: 20, pos: { x: 12, z: -4 } },
  { id: 'b3', kind: 'book', title: 'Buku Nusantara', value: 20, xp: 25, pos: { x: 0, z: -24 } }
];

const collectiblesGroup = new THREE.Group();
scene.add(collectiblesGroup);
const activeCollectibles = [];

function showToast(msg) {
  let el = document.getElementById('pickup-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'pickup-toast';
    el.style.cssText = 'position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:25;background:rgba(15,23,42,.92);color:#fde68a;border:1px solid #facc15;padding:7px 16px;border-radius:999px;font-size:12px;font-weight:700;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 1600);
}

function rebuildCollectibles() {
  while (collectiblesGroup.children.length) collectiblesGroup.remove(collectiblesGroup.children[0]);
  activeCollectibles.length = 0;
  const done = new Set(appState.collectedItems || []);

  WORLD_COLLECTIBLES.forEach((item, idx) => {
    if (done.has(item.id)) return;
    let mesh;
    if (item.kind === 'coin') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.14, 20),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.4, roughness: 0.25 })
      );
      mesh.rotation.z = Math.PI / 2;
    } else {
      mesh = new THREE.Group();
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.18), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.85, 0.14), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      pages.position.z = 0.04;
      mesh.add(cover, pages);
    }
    const baseY = item.kind === 'book' ? 1.15 : 0.95;
    mesh.position.set(item.pos.x, baseY, item.pos.z);
    collectiblesGroup.add(mesh);
    activeCollectibles.push({ data: item, mesh, baseY, phase: idx * 0.8 });
  });
}
rebuildCollectibles();

function updateCollectibles(dt, elapsed) {
  for (let i = activeCollectibles.length - 1; i >= 0; i--) {
    const { data, mesh, baseY, phase } = activeCollectibles[i];
    mesh.rotation.y += dt * (data.kind === 'coin' ? 2.6 : 1.4);
    mesh.position.y = baseY + Math.sin(elapsed * 2.8 + phase) * 0.14;

    if (Math.hypot(player.position.x - data.pos.x, player.position.z - data.pos.z) < 1.7) {
      appState.coins += data.value;
      appState.xp += data.xp;
      appState.collectedItems = [...(appState.collectedItems || []), data.id];
      saveState();
      updateHUD();
      collectiblesGroup.remove(mesh);
      activeCollectibles.splice(i, 1);
      if (data.kind === 'book') {
        sound.sfxBook();
        showToast(`📖 ${data.title}! +${data.value} Koin & +${data.xp} XP`);
      } else {
        sound.sfxCoin();
        showToast(`🪙 +${data.value} Koin & +${data.xp} XP`);
      }
    }
  }
}

// Classroom Manager
const classroom = new ClassroomManager(
  () => appState.pack,
  (loadedPack) => {
    appState.pack = structuredClone(loadedPack);
    saveState();
    rebuildCityBuildings();
    updateHUD();
  },
  (paused, status) => {
    if (paused && status === 'ended') {
      clearInterval(quizState.interval);
      clearInterval(mg.interval);
      document.getElementById('quiz-modal')?.classList.add('hidden');
      document.getElementById('minigame-modal')?.classList.add('hidden');
    }
  },
  verifyTeacherPin
);

// Kontrol Keyboard, Mouse & Joystick
const keys = {};
let velocityY = 0;
let isGrounded = true;
let cameraAngle = 0;
let isDragging = false;
let prevMouseX = 0;
let activeBuilding = null;

function hasOpenModal() {
  return document.querySelectorAll('.modal-overlay:not(.hidden)').length > 0;
}

function triggerJump() {
  if (!hasOpenModal() && !classroom.isGameplayPausedByTeacher() && isGrounded) {
    velocityY = activeJumpSpeed;
    isGrounded = false;
    sound.sfxJump();
  }
}

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') triggerJump();
  if (e.code === 'KeyE' && activeBuilding && !hasOpenModal() && !classroom.isGameplayPausedByTeacher()) {
    openBuildingModal(activeBuilding);
  }
});
window.addEventListener('keyup', (e) => (keys[e.code] = false));
window.addEventListener('mousedown', (e) => {
  if (hasOpenModal() || e.target.closest('#touch-controls, .hud-top')) return;
  isDragging = true;
  prevMouseX = e.clientX;
});
window.addEventListener('mouseup', () => (isDragging = false));
window.addEventListener('mousemove', (e) => {
  if (!isDragging || hasOpenModal()) return;
  cameraAngle -= (e.clientX - prevMouseX) * 0.006;
  prevMouseX = e.clientX;
});

const joystickInput = { x: 0, y: 0, active: false, pointerId: null };
const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const maxStickRadius = 32;

function setStick(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  let dx = clientX - (rect.left + rect.width / 2);
  let dy = clientY - (rect.top + rect.height / 2);
  const d = Math.hypot(dx, dy);
  if (d > maxStickRadius) { dx = (dx / d) * maxStickRadius; dy = (dy / d) * maxStickRadius; }
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  joystickInput.x = dx / maxStickRadius;
  joystickInput.y = -dy / maxStickRadius;
}

joystickZone.addEventListener('pointerdown', (e) => {
  joystickZone.setPointerCapture(e.pointerId);
  joystickInput.active = true;
  joystickInput.pointerId = e.pointerId;
  setStick(e.clientX, e.clientY);
});
joystickZone.addEventListener('pointermove', (e) => {
  if (joystickInput.active && e.pointerId === joystickInput.pointerId) setStick(e.clientX, e.clientY);
});
joystickZone.addEventListener('pointerup', () => {
  joystickInput.active = false;
  joystickInput.x = 0;
  joystickInput.y = 0;
  joystickKnob.style.transform = 'translate(0px, 0px)';
});
document.getElementById('btn-touch-jump').addEventListener('click', triggerJump);
document.getElementById('btn-touch-interact').addEventListener('click', () => {
  if (activeBuilding && !hasOpenModal() && !classroom.isGameplayPausedByTeacher()) openBuildingModal(activeBuilding);
});

function setQuestionImage(imgEl, src) {
  if (!imgEl) return;
  const cleanSrc = String(src || '').trim();
  if (!cleanSrc) {
    imgEl.removeAttribute('src');
    imgEl.classList.add('hidden');
    return;
  }
  imgEl.src = cleanSrc;
  imgEl.classList.remove('hidden');
  imgEl.onerror = () => {
    imgEl.classList.add('hidden');
  };
}

// Kuis Gedung
const quizModal = document.getElementById('quiz-modal');
const viewMaterial = document.getElementById('view-material');
const viewQuiz = document.getElementById('view-quiz');
const viewResult = document.getElementById('view-result');
const interactPrompt = document.getElementById('interact-prompt');
const touchInteractBtn = document.getElementById('btn-touch-interact');
interactPrompt.addEventListener('click', () => {
  if (activeBuilding && !hasOpenModal() && !classroom.isGameplayPausedByTeacher()) openBuildingModal(activeBuilding);
});

let quizState = {};
function openBuildingModal(mapel) {
  if (!mapel.soal?.length) return alert('Gedung belum punya soal.');
  classroom.updateStudentProgressStatusAsync('playing');
  quizState = { mapel, index: 0, score: 0, lives: 3, timer: Number(mapel.waktu) || 20, interval: null };
  document.getElementById('modal-subject-badge').textContent = mapel.badge || 'Mapel';
  document.getElementById('modal-title').textContent = mapel.nama;
  document.getElementById('material-text').textContent = mapel.materi || '';
  viewMaterial.classList.remove('hidden');
  viewQuiz.classList.add('hidden');
  viewResult.classList.add('hidden');
  quizModal.classList.remove('hidden');
}

document.getElementById('btn-close-quiz').addEventListener('click', () => {
  clearInterval(quizState.interval);
  quizModal.classList.add('hidden');
});
document.getElementById('btn-finish-quiz').addEventListener('click', () => quizModal.classList.add('hidden'));
document.getElementById('btn-start-quiz').addEventListener('click', () => {
  viewMaterial.classList.add('hidden');
  viewQuiz.classList.remove('hidden');
  renderQuestion();
});

function renderQuestion() {
  clearInterval(quizState.interval);
  const q = quizState.mapel.soal[quizState.index];
  quizState.timer = Number(quizState.mapel.waktu) || 20;
  document.getElementById('quiz-progress').textContent = `Soal ${quizState.index + 1} / ${quizState.mapel.soal.length}`;
  document.getElementById('quiz-lives').textContent = '❤️'.repeat(quizState.lives) || '💔';
  document.getElementById('quiz-timer').textContent = `⏱️ ${quizState.timer}d`;
  document.getElementById('quiz-question').textContent = q.q;
  setQuestionImage(document.getElementById('quiz-question-image'), q.gambar);
  document.getElementById('quiz-feedback').classList.add('hidden');
  document.getElementById('btn-next-question').classList.add('hidden');

  const grid = document.getElementById('quiz-options');
  grid.innerHTML = '';
  const labels = ['A', 'B', 'C', 'D'];
  q.opsi.forEach((t, idx) => {
    const b = document.createElement('button');
    b.className = 'option-btn';
    b.type = 'button';

    const imgUrl = q.opsiGambar && q.opsiGambar[idx] ? String(q.opsiGambar[idx]).trim() : '';
    if (imgUrl) {
      const img = document.createElement('img');
      img.src = imgUrl;
      img.className = 'option-img';
      img.alt = `Opsi ${labels[idx] || idx + 1}`;
      img.onerror = () => (img.style.display = 'none');
      b.appendChild(img);
    }

    const span = document.createElement('span');
    span.className = 'option-text-label';
    span.textContent = t || `Opsi ${labels[idx] || idx + 1}`;
    b.appendChild(span);

    b.onclick = () => resolveAnswer(idx, b);
    grid.appendChild(b);
  });

  quizState.interval = setInterval(() => {
    quizState.timer--;
    document.getElementById('quiz-timer').textContent = `⏱️ ${quizState.timer}d`;
    if (quizState.timer <= 0) { clearInterval(quizState.interval); resolveAnswer(-1, null); }
  }, 1000);
}

function resolveAnswer(idx, btn) {
  clearInterval(quizState.interval);
  const q = quizState.mapel.soal[quizState.index];
  const btns = document.querySelectorAll('#quiz-options .option-btn');
  btns.forEach((b) => (b.disabled = true));
  const ok = idx === q.jawab;
  if (ok) {
    quizState.score++;
    if (btn) btn.classList.add('correct');
    sound.sfxCorrect();
  } else {
    quizState.lives = Math.max(0, quizState.lives - 1);
    if (btn) btn.classList.add('wrong');
    if (btns[q.jawab]) btns[q.jawab].classList.add('correct');
    sound.sfxWrong();
  }
  document.getElementById('quiz-lives').textContent = '❤️'.repeat(quizState.lives) || '💔';
  const fb = document.getElementById('quiz-feedback');
  fb.innerHTML = `<strong>${ok ? '✅ Benar!' : '❌ Belum Tepat!'}</strong> ${q.bahas || ''}`;
  fb.classList.remove('hidden');
  const next = document.getElementById('btn-next-question');
  next.classList.remove('hidden');
  next.textContent = quizState.index + 1 < quizState.mapel.soal.length && quizState.lives > 0 ? 'Soal Berikutnya ➜' : 'Lihat Hasil 🏆';
}

document.getElementById('btn-next-question').addEventListener('click', () => {
  quizState.index++;
  if (quizState.index < quizState.mapel.soal.length && quizState.lives > 0) renderQuestion();
  else {
    viewQuiz.classList.add('hidden');
    viewResult.classList.remove('hidden');
    const total = quizState.mapel.soal.length;
    const gainedXP = quizState.score * 25;
    const gainedCoins = quizState.score * 15;
    appState.xp += gainedXP;
    appState.coins += gainedCoins;
    saveState();
    updateHUD();
    classroom.recordQuizResultAsync({ mapelName: quizState.mapel.nama, score: quizState.score, total, xp: gainedXP, coins: gainedCoins });
    document.getElementById('result-stats').textContent = `Benar ${quizState.score} dari ${total} soal`;
    document.getElementById('reward-xp').textContent = `+${gainedXP} XP`;
    document.getElementById('reward-coins').textContent = `+${gainedCoins} Koin`;
  }
});

// Pilih Dunia
const worldModal = document.getElementById('world-modal');
document.getElementById('btn-open-world').addEventListener('click', () => {
  const grid = document.getElementById('world-cards-grid');
  grid.innerHTML = '';
  Object.values(WORLDS).forEach((w) => {
    const active = appState.worldId === w.id;
    const btn = document.createElement('button');
    btn.className = 'world-card' + (active ? ' active' : '');
    btn.innerHTML = `<div><h4>${w.name}</h4><p>${w.subtitle}</p></div><span class="world-tag">${active ? 'Aktif' : 'Masuk'}</span>`;
    btn.onclick = () => { applyWorld(w.id); player.position.set(0, 0, 8); worldModal.classList.add('hidden'); };
    grid.appendChild(btn);
  });
  worldModal.classList.remove('hidden');
});
document.getElementById('btn-close-world').addEventListener('click', () => worldModal.classList.add('hidden'));

// Mini-Game Lari Kilat
const mgModal = document.getElementById('minigame-modal');
let mg = {};
document.getElementById('btn-open-minigame').addEventListener('click', () => {
  const sel = document.getElementById('mg-mapel-select');
  sel.innerHTML = '<option value="__all__">Semua Mapel (Acak)</option>';
  (appState.pack.mapel || []).forEach((m, i) => {
    sel.innerHTML += `<option value="${i}">${m.nama}</option>`;
  });
  document.getElementById('mg-setup').classList.remove('hidden');
  document.getElementById('mg-play').classList.add('hidden');
  document.getElementById('mg-end').classList.add('hidden');
  mgModal.classList.remove('hidden');
});
document.getElementById('btn-close-minigame').addEventListener('click', () => { clearInterval(mg.interval); mgModal.classList.add('hidden'); });
document.getElementById('btn-mg-start').addEventListener('click', () => {
  const v = document.getElementById('mg-mapel-select').value;
  let pool = [];
  let label = 'Lari Kilat';
  if (v === '__all__') (appState.pack.mapel || []).forEach((m) => pool.push(...(m.soal || [])));
  else { const m = appState.pack.mapel[Number(v)]; if (m) { pool = [...(m.soal || [])]; label = `Lari Kilat - ${m.nama}`; } }
  if (!pool.length) return alert('Belum ada soal.');
  classroom.updateStudentProgressStatusAsync('playing');
  mg = { label, qs: pool.sort(() => Math.random() - 0.5).slice(0, 5), i: 0, ok: 0, combo: 0, maxCombo: 0, coins: 0, timer: 12, interval: null };
  document.getElementById('mg-setup').classList.add('hidden');
  document.getElementById('mg-play').classList.remove('hidden');
  renderMg();
});

function renderMg() {
  clearInterval(mg.interval);
  const q = mg.qs[mg.i];
  mg.timer = 12;
  document.getElementById('mg-progress').textContent = `Soal ${mg.i + 1} / ${mg.qs.length}`;
  document.getElementById('mg-combo').textContent = `🔥 Combo ${mg.combo}`;
  document.getElementById('mg-timer').textContent = `⏱️ ${mg.timer}d`;
  document.getElementById('mg-question').textContent = q.q;
  setQuestionImage(document.getElementById('mg-question-image'), q.gambar);
  document.getElementById('mg-feedback').classList.add('hidden');
  document.getElementById('btn-mg-next').classList.add('hidden');

  const wrap = document.getElementById('mg-options');
  wrap.innerHTML = '';
  const labels = ['A', 'B', 'C', 'D'];
  q.opsi.forEach((t, idx) => {
    const b = document.createElement('button');
    b.className = 'option-btn';
    b.type = 'button';

    const imgUrl = q.opsiGambar && q.opsiGambar[idx] ? String(q.opsiGambar[idx]).trim() : '';
    if (imgUrl) {
      const img = document.createElement('img');
      img.src = imgUrl;
      img.className = 'option-img';
      img.alt = `Opsi ${labels[idx] || idx + 1}`;
      img.onerror = () => (img.style.display = 'none');
      b.appendChild(img);
    }

    const span = document.createElement('span');
    span.className = 'option-text-label';
    span.textContent = t || `Opsi ${labels[idx] || idx + 1}`;
    b.appendChild(span);

    b.onclick = () => resolveMg(idx, b);
    wrap.appendChild(b);
  });

  mg.interval = setInterval(() => {
    mg.timer--;
    document.getElementById('mg-timer').textContent = `⏱️ ${mg.timer}d`;
    if (mg.timer <= 0) { clearInterval(mg.interval); resolveMg(-1, null); }
  }, 1000);
}

function resolveMg(idx, btn) {
  clearInterval(mg.interval);
  const q = mg.qs[mg.i];
  const btns = document.querySelectorAll('#mg-options .option-btn');
  btns.forEach((b) => (b.disabled = true));
  const ok = idx === q.jawab;
  if (ok) {
    mg.ok++; mg.combo++; mg.maxCombo = Math.max(mg.maxCombo, mg.combo);
    mg.coins += 10 + mg.timer * 2 + mg.combo * 5;
    if (btn) btn.classList.add('correct');
    sound.sfxCorrect();
  } else {
    mg.combo = 0;
    if (btn) btn.classList.add('wrong');
    if (btns[q.jawab]) btns[q.jawab].classList.add('correct');
    sound.sfxWrong();
  }
  document.getElementById('mg-combo').textContent = `🔥 Combo ${mg.combo}`;
  const fb = document.getElementById('mg-feedback');
  fb.innerHTML = `<strong>${ok ? '⚡ Tepat!' : '❌ Salah!'}</strong> ${q.bahas || ''}`;
  fb.classList.remove('hidden');
  const nxt = document.getElementById('btn-mg-next');
  nxt.classList.remove('hidden');
  nxt.textContent = mg.i + 1 < mg.qs.length ? 'Lanjut ➜' : 'Hasil ⚡';
}

document.getElementById('btn-mg-next').addEventListener('click', () => {
  mg.i++;
  if (mg.i < mg.qs.length) renderMg();
  else {
    document.getElementById('mg-play').classList.add('hidden');
    document.getElementById('mg-end').classList.remove('hidden');
    const xp = mg.ok * 30 + mg.maxCombo * 10;
    appState.xp += xp; appState.coins += mg.coins;
    saveState(); updateHUD();
    classroom.recordQuizResultAsync({ mapelName: mg.label, score: mg.ok, total: mg.qs.length, xp, coins: mg.coins });
    document.getElementById('mg-end-stats').textContent = `Benar ${mg.ok}/${mg.qs.length} • Combo maks: ${mg.maxCombo}`;
    document.getElementById('mg-reward-xp').textContent = `+${xp} XP`;
    document.getElementById('mg-reward-coins').textContent = `+${mg.coins} Koin`;
  }
});
document.getElementById('btn-mg-done').addEventListener('click', () => mgModal.classList.add('hidden'));

// Custom Karakter
const wardrobeModal = document.getElementById('wardrobe-modal');
let draftPlayer = null;
function renderWardrobe() {
  const sWrap = document.getElementById('shirt-swatches');
  const bWrap = document.getElementById('bag-swatches');
  sWrap.innerHTML = ''; bWrap.innerHTML = '';
  ['#2563eb', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'].forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch-btn' + (draftPlayer.shirtColor === c ? ' active' : '');
    b.style.background = c;
    b.onclick = () => { draftPlayer.shirtColor = c; renderWardrobe(); };
    sWrap.appendChild(b);
  });
  ['#f97316', '#0ea5e9', '#22c55e', '#eab308'].forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch-btn' + (draftPlayer.bagColor === c ? ' active' : '');
    b.style.background = c;
    b.onclick = () => { draftPlayer.bagColor = c; renderWardrobe(); };
    bWrap.appendChild(b);
  });
  document.querySelectorAll('#hat-options .chip-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.hat === draftPlayer.hat);
  });
}
document.getElementById('btn-open-wardrobe').addEventListener('click', () => {
  draftPlayer = { ...appState.player };
  document.getElementById('input-player-name').value = draftPlayer.name || '';
  renderWardrobe();
  wardrobeModal.classList.remove('hidden');
});
document.getElementById('btn-close-wardrobe').addEventListener('click', () => wardrobeModal.classList.add('hidden'));
document.querySelectorAll('#hat-options .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => { draftPlayer.hat = btn.dataset.hat; renderWardrobe(); });
});
document.getElementById('btn-save-wardrobe').addEventListener('click', () => {
  draftPlayer.name = document.getElementById('input-player-name').value.trim() || 'Murid Hebat';
  appState.player = { ...draftPlayer };
  applyCharacterCustomization(); saveState(); wardrobeModal.classList.add('hidden');
});
document.getElementById('btn-reset-progress').addEventListener('click', () => {
  if (confirm('Reset semua progres?')) { localStorage.removeItem(STORAGE_KEY); location.reload(); }
});

// Mode Guru (Soal Bergambar + Opsi Bergambar + Kunci Jawaban + Bank Soal Cloud)
const teacherModal = document.getElementById('teacher-modal');
let draftPack = null;
let selIdx = 0;

function syncForm() {
  const m = draftPack?.mapel[selIdx];
  if (!m) return;
  draftPack.judul = document.getElementById('teacher-pack-title').value.trim() || 'QuizzVerse';
  m.nama = document.getElementById('edit-mapel-name').value.trim() || 'Gedung';
  m.badge = document.getElementById('edit-mapel-badge').value.trim() || 'Mapel';
  m.warna = document.getElementById('edit-mapel-color').value || '#3b82f6';
  m.waktu = Number(document.getElementById('edit-mapel-time').value) || 20;
  m.materi = document.getElementById('edit-mapel-material').value;
}

function renderTeacher() {
  document.getElementById('teacher-pack-title').value = draftPack.judul || '';
  document.getElementById('mapel-count').textContent = draftPack.mapel.length;
  const list = document.getElementById('teacher-mapel-list');
  list.innerHTML = '';
  draftPack.mapel.forEach((m, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mapel-item-btn' + (idx === selIdx ? ' active' : '');
    b.textContent = `${idx + 1}. ${m.nama}`;
    b.onclick = () => { syncForm(); selIdx = idx; renderTeacher(); };
    list.appendChild(b);
  });
  const m = draftPack.mapel[selIdx];
  if (!m) return;
  document.getElementById('edit-mapel-name').value = m.nama;
  document.getElementById('edit-mapel-badge').value = m.badge;
  document.getElementById('edit-mapel-color').value = m.warna;
  document.getElementById('edit-mapel-time').value = m.waktu;
  document.getElementById('edit-mapel-material').value = m.materi;
  document.getElementById('question-count').textContent = m.soal.length;

  const qWrap = document.getElementById('teacher-questions-list');
  qWrap.innerHTML = '';
  const labels = ['A', 'B', 'C', 'D'];

  m.soal.forEach((q, qIdx) => {
    if (typeof q.gambar !== 'string') q.gambar = '';
    if (!Array.isArray(q.opsiGambar)) q.opsiGambar = ['', '', '', ''];

    const card = document.createElement('div');
    card.className = 'q-card';
    card.innerHTML = `
      <div class="q-card-top">
        <span>Soal #${qIdx + 1}</span>
        <button type="button" class="btn-mini btn-danger-outline">Hapus</button>
      </div>
      <input type="text" class="form-input q-in" value="${(q.q || '').replace(/"/g, '&quot;')}" placeholder="Pertanyaan..." />
      <input type="text" class="form-input img-in" style="margin-top:6px;" value="${(q.gambar || '').replace(/"/g, '&quot;')}" placeholder="URL Gambar Soal opsional (contoh: ./assets/soal1.png)" />
      ${q.gambar ? `<img src="${(q.gambar || '').replace(/"/g, '&quot;')}" alt="Pratinjau soal" class="q-img-preview" />` : ''}
      <div style="margin-top:8px; display:flex; align-items:center; gap:8px; font-size:11px; color:#94a3b8;">
        <span>Kunci Jawaban:</span>
        <select class="form-input ans-sel" style="width:auto; padding:4px 8px;">
          ${[0, 1, 2, 3].map((idx) => `<option value="${idx}" ${Number(q.jawab) === idx ? 'selected' : ''}>Opsi ${labels[idx]}</option>`).join('')}
        </select>
      </div>
      <div style="margin-top:8px; display:flex; flex-direction:column; gap:6px;">
        ${[0, 1, 2, 3].map((o) => {
          const optText = q.opsi[o] || '';
          const optImg = q.opsiGambar[o] || '';
          return `
            <div style="background:rgba(15,23,42,0.5); padding:6px; border-radius:8px;">
              <div style="font-size:11px; font-weight:700; color:#38bdf8; margin-bottom:4px;">Opsi ${labels[o]}</div>
              <div class="o-input-row">
                <input type="text" class="form-input o-in" data-o="${o}" value="${optText.replace(/"/g, '&quot;')}" placeholder="Teks ${labels[o]}" style="flex:1; min-width:120px;" />
                <input type="text" class="form-input o-img-in" data-o="${o}" value="${optImg.replace(/"/g, '&quot;')}" placeholder="URL Gambar ${labels[o]} (opsional)" style="flex:1; min-width:140px;" />
                ${optImg ? `<img src="${optImg.replace(/"/g, '&quot;')}" class="o-img-preview" alt="Preview ${labels[o]}" />` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    card.querySelector('.q-in').addEventListener('input', (e) => (q.q = e.target.value));
    card.querySelector('.img-in').addEventListener('change', (e) => {
      q.gambar = e.target.value.trim();
      renderTeacher();
    });
    card.querySelector('.ans-sel').addEventListener('change', (e) => {
      q.jawab = Number(e.target.value);
    });
    card.querySelectorAll('.o-in').forEach((inp) =>
      inp.addEventListener('input', (e) => (q.opsi[Number(e.target.dataset.o)] = e.target.value))
    );
    card.querySelectorAll('.o-img-in').forEach((inp) =>
      inp.addEventListener('change', (e) => {
        q.opsiGambar[Number(e.target.dataset.o)] = e.target.value.trim();
        renderTeacher();
      })
    );
    card.querySelector('button').addEventListener('click', () => { m.soal.splice(qIdx, 1); renderTeacher(); });
    qWrap.appendChild(card);
  });
}

async function refreshCloudPackList() {
  const selectEl = document.getElementById('cloud-pack-select');
  if (!selectEl || !isSupabaseConfigured()) return;
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/question_packs?select=id,title,created_at&order=created_at.desc`, {
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${SUPABASE_CONFIG.anonKey}`
      }
    });
    const rows = await res.json();
    selectEl.innerHTML = '<option value="">-- Pilih Paket Cloud --</option>';
    (rows || []).forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = r.title;
      selectEl.appendChild(opt);
    });
  } catch (err) {
    console.warn('Gagal memuat daftar paket cloud:', err);
  }
}

document.getElementById('btn-open-teacher').addEventListener('click', async () => {
  if (!verifyTeacherPin()) return;
  draftPack = structuredClone(appState.pack);
  selIdx = 0;
  renderTeacher();
  teacherModal.classList.remove('hidden');
  await refreshCloudPackList();
});
document.getElementById('btn-close-teacher').addEventListener('click', () => teacherModal.classList.add('hidden'));
document.getElementById('btn-add-mapel').addEventListener('click', () => {
  syncForm();
  if (draftPack.mapel.length >= 8) return;
  draftPack.mapel.push({
    id: 'm_' + Date.now(), nama: `Gedung ${draftPack.mapel.length + 1}`, badge: 'Mapel', warna: '#8b5cf6', waktu: 20, materi: '',
    soal: [{ q: 'Pertanyaan baru?', gambar: '', opsi: ['A', 'B', 'C', 'D'], opsiGambar: ['', '', '', ''], jawab: 0, bahas: '' }]
  });
  selIdx = draftPack.mapel.length - 1;
  renderTeacher();
});
document.getElementById('btn-delete-mapel').addEventListener('click', () => {
  if (draftPack.mapel.length <= 1) return;
  draftPack.mapel.splice(selIdx, 1);
  selIdx = Math.max(0, selIdx - 1);
  renderTeacher();
});
document.getElementById('btn-add-question').addEventListener('click', () => {
  syncForm();
  draftPack.mapel[selIdx]?.soal.push({ q: '', gambar: '', opsi: ['', '', '', ''], opsiGambar: ['', '', '', ''], jawab: 0, bahas: '' });
  renderTeacher();
});
document.getElementById('btn-apply-pack').addEventListener('click', () => {
  syncForm();
  appState.pack = structuredClone(draftPack);
  saveState(); rebuildCityBuildings(); updateHUD();
  teacherModal.classList.add('hidden');
});
document.getElementById('btn-export-json').addEventListener('click', () => {
  syncForm();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(draftPack, null, 2)], { type: 'application/json' }));
  a.download = 'paket-quizzverse.json';
  a.click();
});
document.getElementById('input-import-json').addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const p = JSON.parse(String(r.result));
      if (Array.isArray(p.mapel) && p.mapel.length) { draftPack = p; selIdx = 0; renderTeacher(); }
    } catch (_) {}
  };
  r.readAsText(f);
});
document.getElementById('btn-copy-link').addEventListener('click', async () => {
  syncForm();
  const bytes = new TextEncoder().encode(JSON.stringify(draftPack));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  const url = `${location.origin}${location.pathname}#p=${encodeURIComponent(btoa(bin))}`;
  await navigator.clipboard.writeText(url);
  document.getElementById('teacher-status-msg').textContent = 'Link paket disalin!';
});
document.getElementById('btn-refresh-cloud-packs')?.addEventListener('click', refreshCloudPackList);
document.getElementById('btn-save-cloud-pack')?.addEventListener('click', async () => {
  if (!isSupabaseConfigured()) return alert('Supabase belum dikonfigurasi.');
  syncForm();
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/question_packs`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${SUPABASE_CONFIG.anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify({ title: draftPack.judul || 'Paket Tanpa Judul', pack: draftPack })
    });
    if (!res.ok) throw new Error(await res.text());
    document.getElementById('teacher-status-msg').textContent = 'Paket tersimpan ke Cloud!';
    await refreshCloudPackList();
  } catch (err) {
    console.error('Gagal menyimpan paket ke cloud:', err);
    alert('Gagal menyimpan paket soal ke Cloud.');
  }
});
document.getElementById('btn-load-cloud-pack')?.addEventListener('click', async () => {
  const id = document.getElementById('cloud-pack-select')?.value;
  if (!id || !isSupabaseConfigured()) return alert('Pilih paket soal cloud terlebih dahulu.');
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/question_packs?id=eq.${encodeURIComponent(id)}&select=*`, {
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${SUPABASE_CONFIG.anonKey}`
      }
    });
    const rows = await res.json();
    if (rows && rows[0]?.pack) {
      draftPack = structuredClone(rows[0].pack);
      selIdx = 0;
      renderTeacher();
      document.getElementById('teacher-status-msg').textContent = `Paket "${rows[0].title}" dimuat!`;
    }
  } catch (err) {
    console.error('Gagal memuat paket cloud:', err);
  }
});

// Game Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const pausedByTeacher = classroom.isGameplayPausedByTeacher();

  let moveMag = 0;
  if (!hasOpenModal() && !pausedByTeacher) {
    const speed = keys['ShiftLeft'] || keys['ShiftRight'] ? 12 : 7.5;
    let f = joystickInput.y;
    let r = joystickInput.x;
    if (keys['KeyW'] || keys['ArrowUp']) f += 1;
    if (keys['KeyS'] || keys['ArrowDown']) f -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) r += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) r -= 1;

    const mag = Math.hypot(f, r);
    moveMag = mag;
    if (mag > 0.05) {
      const fwd = new THREE.Vector3(-Math.sin(cameraAngle), 0, -Math.cos(cameraAngle));
      const right = new THREE.Vector3(Math.cos(cameraAngle), 0, -Math.sin(cameraAngle));
      const dir = new THREE.Vector3().addScaledVector(fwd, f / Math.max(1, mag)).addScaledVector(right, r / Math.max(1, mag));
      player.position.addScaledVector(dir, speed * Math.min(1, mag) * dt);
      player.rotation.y = Math.atan2(dir.x, dir.z);
    }

    velocityY -= activeGravity * dt;
    player.position.y += velocityY * dt;
    if (player.position.y <= 0) { player.position.y = 0; velocityY = 0; isGrounded = true; }

    let nearest = null;
    for (const z of buildingZones) {
      if (player.position.distanceTo(z.doorWorldPos) < 2.8) { nearest = z.data; break; }
    }
    activeBuilding = nearest;
    if (activeBuilding) {
      document.getElementById('prompt-building-name').textContent = `masuk ke ${activeBuilding.nama}`;
      interactPrompt.classList.remove('hidden');
      touchInteractBtn.classList.remove('hidden');
    } else {
      interactPrompt.classList.add('hidden');
      touchInteractBtn.classList.add('hidden');
    }
  } else {
    interactPrompt.classList.add('hidden');
    touchInteractBtn.classList.add('hidden');
  }

  if (updateWorldEnv) updateWorldEnv(dt);
  updatePlayerAnimation(dt, moveMag, isGrounded);
  updateCollectibles(dt, elapsed);

  const targetCam = new THREE.Vector3(
    player.position.x + Math.sin(cameraAngle) * 11.5,
    player.position.y + 6.8,
    player.position.z + Math.cos(cameraAngle) * 11.5
  );
  camera.position.lerp(targetCam, 0.12);
  camera.lookAt(player.position.x, player.position.y + 1.5, player.position.z);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
animate();