import * as THREE from 'three';

function createSkyDome(topHex, bottomHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(165, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false })
  );
}

export const WORLDS = {
  kota_ilmu: {
    id: 'kota_ilmu',
    name: 'Kota Ilmu',
    subtitle: 'Kota Belajar & Gedung Mapel',
    skyColor: 0x93c5fd,
    fogNear: 45,
    fogFar: 130,
    groundColor: 0x34d399,
    gravity: 24,
    jumpSpeed: 9.2,
    buildEnv(envGroup) {
      envGroup.add(createSkyDome('#0284c7', '#bae6fd'));

      // Jalan aspal + marka garis putih
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
      const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(7, 100), roadMat);
      roadNS.rotation.x = -Math.PI / 2;
      roadNS.position.y = 0.02;
      roadNS.receiveShadow = true;

      const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(100, 7), roadMat);
      roadEW.rotation.x = -Math.PI / 2;
      roadEW.position.set(0, 0.02, -14);
      roadEW.receiveShadow = true;
      envGroup.add(roadNS, roadEW);

      // Marka jalan putus-putus
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      for (let z = -42; z <= 42; z += 5) {
        if (Math.abs(z + 14) < 4) continue;
        const s = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 2.2), stripeMat);
        s.rotation.x = -Math.PI / 2;
        s.position.set(0, 0.03, z);
        envGroup.add(s);
      }

      // Pohon bertingkat lebih rimbun
      [[-6, 5], [6, 5], [-22, -4], [22, -4], [-18, -26], [18, -26], [0, 19], [-12, 14], [12, 14]].forEach(([x, z]) => {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.45, 2.4, 8),
          new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
        );
        trunk.position.y = 1.2;
        trunk.castShadow = true;

        const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
        const l1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), leafMat);
        l1.position.y = 2.9;
        l1.castShadow = true;
        const l2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2, 1), new THREE.MeshStandardMaterial({ color: 0x22c55e }));
        l2.position.set(0.4, 4.1, 0.2);
        l2.castShadow = true;

        tree.add(trunk, l1, l2);
        tree.position.set(x, 0, z);
        envGroup.add(tree);
      });

      // Awan mengambang (animasi di updateEnv)
      const clouds = [];
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
      for (let i = 0; i < 8; i++) {
        const cloud = new THREE.Group();
        [0, 1.3, -1.2].forEach((ox, idx) => {
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(idx === 0 ? 1.8 : 1.3, 1), cloudMat);
          puff.position.set(ox, idx === 0 ? 0.3 : 0, (idx - 1) * 0.4);
          cloud.add(puff);
        });
        cloud.position.set((i - 4) * 18, 22 + (i % 3) * 4, -20 + (i % 4) * 14);
        envGroup.add(cloud);
        clouds.push(cloud);
      }

      return (dt) => {
        clouds.forEach((c, idx) => {
          c.position.x += dt * (1.2 + (idx % 3) * 0.4);
          if (c.position.x > 85) c.position.x = -85;
        });
      };
    }
  },

  angkasa: {
    id: 'angkasa',
    name: 'Angkasa',
    subtitle: 'Orbit, Kawah & Gravitasi Ringan',
    skyColor: 0x050816,
    fogNear: 55,
    fogFar: 145,
    groundColor: 0x475569,
    gravity: 11,
    jumpSpeed: 8.5,
    buildEnv(envGroup) {
      envGroup.add(createSkyDome('#020617', '#1e1b4b'));

      // Planet bercincin di kejauhan
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(9, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 })
      );
      planet.position.set(-45, 34, -75);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(11.5, 16.5, 32),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      ring.rotation.x = Math.PI / 2.6;
      ring.position.copy(planet.position);
      envGroup.add(planet, ring);

      // Bintang berkelip
      const count = 450;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 190;
        pos[i * 3 + 1] = 10 + Math.random() * 75;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 190;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.85 }));
      envGroup.add(stars);

      const craterMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 });
      [[-8, 6, 2.4], [9, 4, 1.8], [-20, -6, 3.2], [20, -8, 2.8], [4, -26, 3.5]].forEach(([x, z, r]) => {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, 0.25, 20), craterMat);
        c.position.set(x, 0.05, z);
        c.receiveShadow = true;
        envGroup.add(c);
      });

      return (dt) => {
        planet.rotation.y += dt * 0.12;
        stars.rotation.y += dt * 0.015;
      };
    }
  },
  
  samudra: {
    id: 'samudra',
    name: 'Samudra',
    subtitle: 'Dasar Laut & Terumbu Karang',
    skyColor: 0x0284c7,
    fogNear: 28,
    fogFar: 92,
    groundColor: 0xfacc15,
    gravity: 14,
    jumpSpeed: 8.8,
    buildEnv(envGroup) {
      envGroup.add(createSkyDome('#0c4a6e', '#38bdf8'));

      const colors = [0xf43f5e, 0xfb923c, 0xa855f7, 0x2dd4bf];
      [[-7, 5], [7, 5], [-21, -5], [21, -5], [-16, -25], [16, -25], [0, 17]].forEach(([x, z], idx) => {
        const coral = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: colors[idx % colors.length], roughness: 0.55 });
        const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), mat);
        base.position.y = 1.1;
        base.castShadow = true;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.8, 7), mat);
        tip.position.set(0.5, 2.2, 0.2);
        coral.add(base, tip);
        coral.position.set(x, 0, z);
        envGroup.add(coral);
      });

      // Gelembung udara naik ke permukaan
      const bubbles = [];
      const bMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65 });
      for (let i = 0; i < 35; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 3) * 0.07, 8, 8), bMat);
        b.position.set((Math.random() - 0.5) * 60, Math.random() * 18, (Math.random() - 0.5) * 60);
        envGroup.add(b);
        bubbles.push(b);
      }

      return (dt) => {
        bubbles.forEach((b, idx) => {
          b.position.y += dt * (1.8 + (idx % 4) * 0.4);
          if (b.position.y > 20) b.position.y = 0.5;
        });
      };
    }
  },
  rimba: {
    id: 'rimba',
    name: 'Rimba Tropis',
    subtitle: 'Hutan Hujan, Air Terjun & Satwa',
    skyColor: 0x86efac,
    fogNear: 36,
    fogFar: 110,
    groundColor: 0x16a34a,
    gravity: 23,
    jumpSpeed: 9.2,
    buildEnv(envGroup) {
      envGroup.add(createSkyDome('#0f766e', '#bbf7d0'));

      // Jalur setapak tanah
      const pathMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 });
      const path = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 85), pathMat);
      path.rotation.x = -Math.PI / 2;
      path.position.y = 0.02;
      path.receiveShadow = true;
      envGroup.add(path);

      // Pohon rimba tinggi & semak
      const treeSpots = [
        [-7, 6], [7, 4], [-18, -3], [18, -5],
        [-15, -22], [16, -24], [-9, 16], [10, 15], [0, -32]
      ];
      treeSpots.forEach(([x, z], idx) => {
        const t = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.55, 3.6, 8),
          new THREE.MeshStandardMaterial({ color: 0x5c2d0c })
        );
        trunk.position.y = 1.8;
        trunk.castShadow = true;

        const c1 = new THREE.Mesh(
          new THREE.DodecahedronGeometry(2.1, 1),
          new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x14532d : 0x166534 })
        );
        c1.position.y = 4.1;
        c1.castShadow = true;

        t.add(trunk, c1);
        t.position.set(x, 0, z);
        envGroup.add(t);
      });

      // Kunang-kunang / spora cahaya mengambang
      const fireflies = [];
      const ffMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let i = 0; i < 28; i++) {
        const ff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), ffMat);
        ff.position.set((Math.random() - 0.5) * 55, 1.5 + Math.random() * 6, (Math.random() - 0.5) * 55);
        envGroup.add(ff);
        fireflies.push(ff);
      }

      return (dt) => {
        fireflies.forEach((f, i) => {
          f.position.y += Math.sin(performance.now() * 0.002 + i) * dt * 0.6;
        });
      };
    }
  },

  nusantara: {
    id: 'nusantara',
    name: 'Nusantara',
    subtitle: 'Kepulauan, Candi & Budaya',
    skyColor: 0x7dd3fc,
    fogNear: 45,
    fogFar: 130,
    groundColor: 0x65a30d,
    gravity: 24,
    jumpSpeed: 9.2,
    buildEnv(envGroup) {
      envGroup.add(createSkyDome('#0369a1', '#fde68a'));

      // Monumen / gapura bergaya candi di latar belakang
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
      const monument = new THREE.Group();
      for (let tier = 0; tier < 4; tier++) {
        const w = 7 - tier * 1.3;
        const step = new THREE.Mesh(new THREE.BoxGeometry(w, 0.85, w), stoneMat);
        step.position.y = 0.425 + tier * 0.85;
        step.castShadow = true;
        step.receiveShadow = true;
        monument.add(step);
      }
      monument.position.set(0, 0, -34);
      envGroup.add(monument);

      // Pohon kelapa / tropis di sisi jalur
      [[-8, 5], [8, 5], [-20, -8], [20, -8], [-14, -22], [14, -22]].forEach(([x, z]) => {
        const palm = new THREE.Group();
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.35, 3.8, 7),
          new THREE.MeshStandardMaterial({ color: 0x78350f })
        );
        stem.position.y = 1.9;
        stem.castShadow = true;
        const frond = new THREE.Mesh(
          new THREE.ConeGeometry(2.0, 1.3, 6),
          new THREE.MeshStandardMaterial({ color: 0x16a34a })
        );
        frond.position.y = 4.1;
        frond.castShadow = true;
        palm.add(stem, frond);
        palm.position.set(x, 0, z);
        envGroup.add(palm);
      });
    }
  },
};