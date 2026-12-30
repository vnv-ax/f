// Опыт 10. Сохранение энергии: шар катится по U-образному жёлобу с
// вертикальными бортами. Кинетическая энергия учитывает вращение шара,
// тепло Q накапливается из работы трения и ударов о борта, а сумма
// Eп + Eк + Q остаётся постоянной для выбранного запуска.
import * as THREE from 'three';
import type { Experiment, ExpHandle, SceneAPI } from '../engine';
import * as K from '../kit';

const G = 9.8;
const L = 1.9; // полуширина жёлоба, м
const H = 1.35; // глубина, м
const M = 100 / (G * H); // при u = ±1 потенциальная энергия ровно 100 Дж
const R = 0.14;
const TH = 0.12; // толщина ленты жёлоба
const DEPTH = 0.8; // ширина (по Z)
const ROLL = 0.7; // Eк катящегося шара = 0.7·M·v²

/** профиль жёлоба: y = H·(1−cos(π·u))/2, u = x/L ∈ [−1, 1] */
const profile = (u: number) => (H * (1 - Math.cos(Math.PI * THREE.MathUtils.clamp(u, -1, 1)))) / 2;
const slope = (u: number) => {
  const c = THREE.MathUtils.clamp(u, -1, 1);
  return (H * Math.PI * Math.sin(Math.PI * c)) / (2 * L);
};

/** козловая опора: перекладина лежит по наклону жёлоба, ножки доходят до неё */
function trestle(u: number, depth: number) {
  const grp = new THREE.Group();
  const legMat = K.mat.woodDark();
  const beamMat = K.mat.wood();
  const ang = Math.atan(slope(u));
  const x0 = u * L;
  const beamH = 0.08;
  // центр перекладины — чуть ниже нижней поверхности жёлоба по нормали
  const cx = x0 + Math.sin(ang) * (beamH / 2);
  const cy = profile(u) - Math.cos(ang) * (beamH / 2) - 0.012;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.52, beamH, depth * 0.92), beamMat);
  beam.position.set(cx, cy, 0);
  beam.rotation.z = ang;
  beam.castShadow = true;
  grp.add(beam);
  for (const sx of [-1, 1]) {
    const top = new THREE.Vector3(cx + sx * 0.17 * Math.cos(ang), cy + sx * 0.17 * Math.sin(ang) - 0.02, 0);
    const bot = new THREE.Vector3(cx + sx * 0.3, 0, 0);
    const dir = top.clone().sub(bot);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.085, dir.length(), 0.1), legMat);
    leg.position.copy(bot).addScaledVector(dir, 0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    leg.castShadow = true;
    grp.add(leg);
    grp.add(K.box(0.24, 0.05, depth * 0.9, legMat, bot.x, 0, 0)); // подошва
  }
  grp.add(K.box(0.48, 0.05, 0.06, legMat, cx, cy * 0.4, 0)); // стяжка
  return grp;
}

export const ch10: Experiment = {
  build(api: SceneAPI, f0: number): ExpHandle {
    const g = new THREE.Group();
    api.scene.add(g);

    // ── жёлоб: тонкая U-лента, выдавленная по Z ──
    const shape = new THREE.Shape();
    const N = 96;
    for (let i = 0; i <= N; i++) {
      const u = -1 + (2 * i) / N;
      shape.lineTo(u * L, profile(u));
    }
    for (let i = N; i >= 0; i--) {
      const u = -1 + (2 * i) / N;
      shape.lineTo(u * L, profile(u) + TH);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false });
    geo.translate(0, 0, -DEPTH / 2);
    const trough = new THREE.Mesh(geo, K.mat.wood());
    trough.castShadow = true;
    trough.receiveShadow = true;
    g.add(trough);
    // латунные окантовки бортов
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(TH * 0.62, TH * 0.62, DEPTH, 12), K.mat.brass());
      cap.rotation.x = Math.PI / 2;
      cap.position.set(s * L, profile(s) + TH / 2, 0);
      cap.castShadow = true;
      g.add(cap);
    }

    // вертикальные борта на концах: шар не вылетает из жёлоба
    for (const s of [-1, 1]) {
      g.add(K.box(0.1, H + 0.5, DEPTH + 0.12, K.mat.woodDark(), s * (L + 0.19), 0, 0));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, DEPTH + 0.12, 12), K.mat.brass());
      cap.rotation.x = Math.PI / 2;
      cap.position.set(s * (L + 0.19), H + 0.5, 0);
      g.add(cap);
    }

    // ── козловые опоры ──
    g.add(trestle(-0.62, DEPTH));
    g.add(trestle(0.62, DEPTH));

    // ── шар: лакированное дерево с кремовой лентой ──
    const ballGroup = new THREE.Group();
    ballGroup.add(K.ball(R, K.glossy(0x7a3f2a, { roughness: 0.3, clearcoatRoughness: 0.18 })));
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(R * 1.001, 0.014, 8, 40), K.mat.cream());
    stripe.rotation.y = Math.PI / 2;
    ballGroup.add(stripe);
    const proxy = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    ballGroup.add(proxy);
    g.add(ballGroup);

    const bars = new K.EnergyBars(
      [
        { key: 'ep', label: 'Eп', color: K.ENERGY_COLORS.ep },
        { key: 'ek', label: 'Eк', color: K.ENERGY_COLORS.ek },
        { key: 'q', label: 'Q', color: K.ENERGY_COLORS.q },
      ],
      { x: 3.35, y: 0, z: -0.2 },
      2.5,
    );
    bars.setMax('ep', 100);
    bars.setMax('ek', 100);
    bars.setMax('q', 100);
    g.add(bars.group);

    const sumTip = K.dynamicChip(0.4);
    sumTip.sprite.position.set(3.35, 3.25, -0.2);
    g.add(sumTip.sprite);

    // тепловые волны в точке контакта шара с жёлобом
    const heat = new K.Ripples();
    g.add(heat.group);

    api.fit([0.06, 0.3, 1], [0.75, 1.45, -0.2], 1.3);

    // ── состояние ──
    let f = f0;
    let u = -0.95; // положение по жёлобу; почти у верхнего края
    let sigma = 0; // скорость вдоль траектории, м/с
    let running = false;
    let q = 0; // накопленное тепло, Дж
    let E0 = 0; // полная энергия выбранного запуска, Дж
    let settledToastShown = false;

    // центр шара отстоит от поверхности жёлоба на R по нормали
    const centerOf = (uu: number) => {
      const k = slope(uu);
      const n = Math.hypot(1, k);
      return new THREE.Vector3(uu * L - (k / n) * R, profile(uu) + TH + R / n, 0);
    };

    const layout = () => {
      ballGroup.position.copy(centerOf(u));
    };

    const epNow = () => M * G * profile(u);
    const ekNow = () => ROLL * M * sigma * sigma;
    const totalNow = () => epNow() + ekNow() + q;

    E0 = epNow();
    layout();
    sumTip.set(`Σ = ${K.fmt(totalNow(), 1)} Дж`);

    // ── шар берут мышкой и оттягивают по жёлобу ──
    api.draggable(ballGroup, {
      onStart() {
        running = false; // состояние не сбрасываем: короткий клик продолжит движение
      },
      onMove(p) {
        u = THREE.MathUtils.clamp(p.x / L, -0.985, 0.985);
        sigma = 0;
        E0 = epNow();
        q = 0;
        settledToastShown = false;
        layout();
      },
      onEnd() {
        E0 = epNow();
        q = 0;
        running = true; // отпустили — шар катится
        settledToastShown = false;
      },
      onClick() {
        running = true;
        api.caption('Оттяни шар в сторону и отпусти', centerOf(u).add(new THREE.Vector3(0, 0.8, 0)));
      },
    });

    api.toast('Оттяни шар по жёлобу в сторону и отпусти');

    return {
      setParam(vv) {
        f = vv;
      },
      tick(dt) {
        if (running) {
          const steps = 6;
          const h = dt / steps;
          const eRest = 1 - 0.2 * f;
          // направление движения вдоль жёлоба
          let dir = sigma !== 0 ? Math.sign(sigma) : slope(u) > 0 ? -1 : 1;
          for (let i = 0; i < steps; i++) {
            const yp = slope(u);
            const dsdu = L * Math.sqrt(1 + yp * yp);
            // скорость берём из оставшейся механической энергии: E0 = Eп + Eк + Q
            const remain = Math.max(E0 - q - M * G * profile(u), 0);
            const speed = Math.sqrt(remain / (ROLL * M));

            // шар стоит на склоне: даём гравитации сдвинуть его с места
            if (speed < 1e-4) {
              const sinT = yp / Math.sqrt(1 + yp * yp);
              if (Math.abs(sinT) > 1e-5) {
                dir = sinT > 0 ? -1 : 1;
                const aG = (5 / 7) * G * Math.abs(sinT);
                u += (dir * 0.5 * aG * h * h) / dsdu;
              }
              sigma = 0;
              continue;
            }

            // вязкое сопротивление: v → v·e^(−2,2f·dt), потеря уходит в Q
            const drag = Math.exp(-2.2 * f * h);
            const v = speed * drag;
            q += ROLL * M * (speed * speed - v * v);
            u += (dir * v * h) / dsdu;

            // удар о вертикальный борт: часть кинетической энергии уходит в тепло
            if (u > 1) {
              u = 1;
              if (dir > 0) {
                const before = ROLL * M * v * v;
                dir = -1;
                q += before - before * eRest * eRest;
              }
            } else if (u < -1) {
              u = -1;
              if (dir < 0) {
                const before = ROLL * M * v * v;
                dir = 1;
                q += before - before * eRest * eRest;
              }
            }
            sigma = dir * v;
          }
          // скорость приводим в точное соответствие с оставшейся энергией,
          // чтобы сумма Eп + Eк + Q не «дрожала» между шагами
          const remainEnd = Math.max(E0 - q - M * G * profile(u), 0);
          sigma = dir * Math.sqrt(remainEnd / (ROLL * M));
          ballGroup.rotation.z -= (sigma * dt) / R;
          if (q > E0) q = E0;
          // шар успокоился в нижней точке
          if (Math.abs(sigma) < 0.03 && Math.abs(u) < 0.02) {
            sigma = 0;
            running = false;
            if (!settledToastShown) {
              settledToastShown = true;
              api.toast('Шар остановился: механическая энергия перешла в тепло. Оттяни его снова');
            }
          }
          layout();
          // тёплые волны при заметном трении
          if (f > 0.001 && Math.abs(sigma) > 0.06 && Math.random() < dt * 7) {
            heat.spawn(u * L, profile(u) + TH + 0.02, 0, 0.22, 0.65);
          }
        }
        heat.tick(dt);

        const ep = epNow();
        const ek = ekNow();
        const total = ep + ek + q;
        bars.set('ep', ep);
        bars.set('ek', ek);
        bars.set('q', q);
        bars.tick(dt);
        sumTip.set(`Σ = ${K.fmt(total, 1)} Дж`);
        api.readouts([
          { label: 'Eп', value: `${K.fmt(ep, 1)} Дж` },
          { label: 'Eк', value: `${K.fmt(ek, 1)} Дж` },
          { label: 'Q', value: `${K.fmt(q, 1)} Дж` },
          { label: 'Σ', value: `${K.fmt(total, 1)} Дж` },
          { label: 'v', value: `${K.fmt(Math.abs(sigma), 2)} м/с` },
        ]);
      },
    };
  },
};
