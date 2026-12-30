// Опыт 2. Кинетическая и гравитационная потенциальная энергия:
// тележка съезжает с наклонной плоскости, катится по ровному участку,
// отскакивает от преграды и постепенно останавливается.
// Расчёт ведётся в метрах, на сцену переводится масштабом SCALE.
import * as THREE from 'three';
import type { Experiment, ExpHandle, SceneAPI } from '../engine';
import * as K from '../kit';

const G = 9.8;
const M = 1; // масса тележки, кг (колёса считаем невесомыми)
const SCALE = 0.5; // сцена = метры × 0.5
const BASE = 5.0; // м, основание клина
const RAMP_W = 1.7;
const APEX_X = -1.1; // край верхней площадки, отсюда начинается склон
const PLAT = 0.5; // длина верхней площадки, единицы сцены
const HALF = 0.24; // полудлина тележки, единицы сцены
const WHEEL_R = 0.08;
const WHEELBASE = 0.3;
const BARRIER_X = 4.02; // левая грань буфера
const MU = 0.11; // коэффициент трения качения на ровных участках
const BOUNCE_E = 0.42; // коэффициент восстановления у преграды

export const ch02: Experiment = {
  build(api: SceneAPI, h0: number): ExpHandle {
    const g = new THREE.Group();
    api.scene.add(g);

    // клин-призма с верхней площадкой: вертикальная грань слева, склон вниз вправо
    const wedgeMat = K.mat.wood();
    let wedge: THREE.Mesh | null = null;
    const mkWedge = (hM: number) => {
      const h = hM * SCALE;
      const shape = new THREE.Shape();
      shape.moveTo(-PLAT, 0);
      shape.lineTo(-PLAT, h);
      shape.lineTo(0, h);
      shape.lineTo(BASE * SCALE, 0);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: RAMP_W, bevelEnabled: false });
      geo.translate(APEX_X, 0, -RAMP_W / 2);
      const mesh = new THREE.Mesh(geo, wedgeMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // тележка: начало координат группы — на опорной поверхности
    const cart = new THREE.Group();
    cart.add(K.box(HALF * 2, 0.14, 0.44, K.mat.woodLight(), 0, WHEEL_R, 0));
    cart.add(K.box(0.26, 0.1, 0.3, K.mat.graphite(), -0.03, WHEEL_R + 0.14, 0));
    const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.05, 18);
    wheelGeo.rotateX(Math.PI / 2);
    const wheels: THREE.Group[] = [];
    for (const wx of [-WHEELBASE / 2, WHEELBASE / 2]) {
      for (const wz of [-0.245, 0.245]) {
        const w = new THREE.Group();
        w.position.set(wx, WHEEL_R, wz);
        const tyre = new THREE.Mesh(wheelGeo, K.mat.graphite());
        tyre.castShadow = true;
        w.add(tyre);
        w.add(new THREE.Mesh(new THREE.BoxGeometry(WHEEL_R * 1.5, 0.018, 0.056), K.mat.brass()));
        cart.add(w);
        wheels.push(w);
      }
    }
    // невидимая «зона захвата» — тележку легче взять мышкой
    const grab = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
    grab.position.y = 0.16;
    cart.add(grab);
    g.add(cart);

    // финишный буфер справа
    g.add(K.box(0.16, 0.5, RAMP_W + 1.2, K.mat.clay(), BARRIER_X + 0.08, 0, 0));

    // столбцы энергии
    const bars = new K.EnergyBars(
      [
        { key: 'ep', label: 'Eп', color: K.ENERGY_COLORS.ep },
        { key: 'ek', label: 'Eк', color: K.ENERGY_COLORS.ek },
        { key: 'q', label: 'Q', color: K.ENERGY_COLORS.q },
      ],
      { x: -3.5, y: 0, z: 0.9 },
    );
    g.add(bars.group);

    // размерная высота у вершины
    const hLabel = K.labelSprite('h', 0.4);
    g.add(hLabel);
    let measure: THREE.Line | null = null;

    // ── состояние ──
    let hM = h0; // высота спуска, м
    let s = 0; // путь от края площадки, м (на площадке s < 0)
    let v = 0; // скорость вдоль пути, м/с
    let q = 0; // тепло от трения и удара, Дж
    let running = false;
    let bounced = false;

    const slopeLen = () => Math.hypot(BASE, hM);
    const sinA = () => hM / slopeLen();
    const cosA = () => BASE / slopeLen();
    const sMin = () => -(PLAT - HALF) / SCALE;
    const sMax = () => slopeLen() + (BARRIER_X - HALF - (APEX_X + BASE * SCALE)) / SCALE;
    const onFlat = (p: number) => p < -1e-6 || p > slopeLen();

    /** точка опорной поверхности (в координатах сцены) по пути p */
    const pointAt = (p: number) => {
      if (p <= 0) return new THREE.Vector2(APEX_X + p * SCALE, hM * SCALE);
      const L = slopeLen();
      if (p <= L) return new THREE.Vector2(APEX_X + p * cosA() * SCALE, (hM - p * sinA()) * SCALE);
      return new THREE.Vector2(APEX_X + (BASE + p - L) * SCALE, 0);
    };

    // положение тележки задают две оси: так она плавно проходит переломы
    const placeCart = () => {
      const half = WHEELBASE / 2 / SCALE;
      const a = pointAt(s - half);
      const b = pointAt(s + half);
      cart.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0);
      cart.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    };

    const hCur = () => (s <= 0 ? hM : Math.max(hM - s * sinA(), 0));
    const epOf = () => M * G * hCur();
    const ekOf = () => 0.5 * M * v * v;

    const resetCart = () => {
      s = 0;
      v = 0;
      q = 0;
      running = false;
      bounced = false;
      placeCart();
    };

    const layout = () => {
      if (wedge) {
        g.remove(wedge);
        wedge.geometry.dispose();
      }
      wedge = mkWedge(hM);
      g.add(wedge);
      if (measure) {
        g.remove(measure);
        measure.geometry.dispose();
      }
      const topY = hM * SCALE;
      const mx = APEX_X - PLAT - 0.12;
      measure = K.dashedLine(new THREE.Vector3(mx, 0, 0.88), new THREE.Vector3(mx, topY, 0.88));
      g.add(measure);
      hLabel.position.set(mx - 0.22, topY / 2, 0.9);
      bars.setMax('ep', M * G * hM);
      bars.setMax('ek', M * G * hM);
      bars.setMax('q', M * G * hM);
      resetCart();
    };

    api.fit([0.5, 0.36, 1], [0.9, 0.85, 0]);
    layout();

    // ── тележку можно перетащить по склону ──
    api.draggable(cart, {
      onStart() {
        running = false; // скорость не сбрасываем: короткий клик её сохранит
      },
      onMove(p) {
        s = THREE.MathUtils.clamp((p.x - APEX_X) / SCALE / (p.x > APEX_X ? cosA() : 1), sMin(), sMax());
        v = 0;
        q = 0;
        bounced = false;
        placeCart();
      },
      onEnd() {
        if (s < 0) {
          s = 0; // с площадки тележка стартует от края склона
          placeCart();
        }
        running = !onFlat(s);
      },
      onClick() {
        running = v !== 0 || !onFlat(s);
      },
    });

    api.toast('Нажми на тележку — она съедет со склона. Можно перетащить её выше или ниже');

    return {
      setParam(vv) {
        hM = vv;
        layout();
      },
      tick(dt) {
        if (running) {
          const steps = 10;
          const d = dt / steps;
          for (let i = 0; i < steps && running; i++) {
            const flat = onFlat(s);
            const prev = s;
            if (flat) {
              // трение качения тормозит, но не разворачивает
              const slowed = Math.sign(v) * Math.max(Math.abs(v) - MU * G * d, 0);
              const ds = ((v + slowed) / 2) * d;
              q += 0.5 * M * (v * v - slowed * slowed);
              v = slowed;
              s += ds;
              if (v === 0) {
                running = false;
                api.toast('Тележка остановилась: энергия перешла в тепло. Перетащи её на склон');
              }
            } else {
              const a = G * sinA();
              s += v * d + 0.5 * a * d * d;
              v += a * d;
            }
            // тележка сошла со склона вниз: убираем перелёт скорости за границу
            const L = slopeLen();
            if (!flat && s > L) v = Math.sqrt(Math.max(v * v - 2 * G * sinA() * (s - L), 0));
            // отскок от преграды
            if (s >= sMax()) {
              s = sMax();
              if (v > 0) {
                const hit = v;
                v = -hit * BOUNCE_E;
                q += 0.5 * M * (hit * hit - v * v);
                if (!bounced) {
                  bounced = true;
                  api.caption(`У преграды: v ≈ ${K.fmt(hit, 1)} м/с → отскок`, new THREE.Vector3(2.9, 1.35, 0));
                }
              }
            }
            // левый край площадки
            if (s < sMin()) {
              s = sMin();
              v = 0;
              running = false;
            }
          }
          placeCart();
          wheels.forEach((w) => (w.rotation.z -= (v * dt * SCALE) / WHEEL_R));
        }
        bars.set('ep', epOf());
        bars.set('ek', ekOf());
        bars.set('q', q);
        bars.tick(dt);
        api.readouts([
          { label: 'm', value: `${K.fmt(M, 0)} кг` },
          { label: 'h', value: `${K.fmt(hCur(), 2)} м` },
          { label: 'v', value: `${K.fmt(Math.abs(v), 2)} м/с` },
          { label: 'v внизу = √(2gH)', value: `${K.fmt(Math.sqrt(2 * G * hM), 2)} м/с` },
          { label: 'Eп', value: `${K.fmt(epOf(), 1)} Дж` },
          { label: 'Eк', value: `${K.fmt(ekOf(), 1)} Дж` },
          { label: 'Q', value: `${K.fmt(q, 1)} Дж` },
        ]);
      },
    };
  },
};
