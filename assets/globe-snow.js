import * as THREE from './three.js';
import { driftHeight } from './drift.js';

// Cache barycentric weights for vertical collisions with the changing snow surface.
function snowHeight(mesh, radius) {
  const cells = 112;
  const grid = new Array((cells + 1) ** 2);
  const { position } = mesh.geometry.attributes;
  const indices = mesh.geometry.index.array;
  const point = index => [
    (position.getX(index) / radius + 1) * cells / 2,
    (position.getZ(index) / radius + 1) * cells / 2,
  ];
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i], ib = indices[i + 1], ic = indices[i + 2];
    const [ax, az] = point(ia);
    const [bx, bz] = point(ib);
    const [cx, cz] = point(ic);
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (det >= -1e-8) continue;
    for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
      for (let z = Math.ceil(Math.min(az, bz, cz)); z <= Math.max(az, bz, cz); z++) {
        const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
        const b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
        if (a < -1e-6 || b < -1e-6 || a + b > 1.000001) continue;
        grid[z * (cells + 1) + x] = { ia, ib, ic, a, b };
      }
    }
  }
  return (x, z) => {
    const hit = grid[Math.round((z + 1) * cells / 2) * (cells + 1) + Math.round((x + 1) * cells / 2)];
    if (!hit) return .554;
    const { ia, ib, ic, a, b } = hit;
    return (position.getY(ia) * a + position.getY(ib) * b + position.getY(ic) * (1 - a - b)) / radius;
  };
}

function snowLayer(mesh, drift, radius, particles) {
  const fixed = drift.geometry;
  fixed.setAttribute('snowCoverage', new THREE.BufferAttribute(
    new Float32Array(fixed.attributes.position.count).fill(1), 1));
  const floorHeight = snowHeight(drift, radius);
  const upperHeight = snowHeight(mesh, radius);
  const surface = mesh.geometry.attributes.position;
  const coverage = new THREE.BufferAttribute(new Float32Array(surface.count), 1);
  mesh.geometry.setAttribute('snowCoverage', coverage);
  const vertices = Array.from({ length: surface.count }, (_, i) => {
    const x = surface.getX(i) / radius, z = surface.getZ(i) / radius;
    const base = driftHeight(x, z);
    return { x, z, base, depth: Math.max(0, surface.getY(i) / radius - base),
      area: 0, fill: 0, cover: 0 };
  });

  // Integrate the mesh as triangular columns. The underside subtracts volume.
  const indices = mesh.geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertices[indices[i]], b = vertices[indices[i + 1]], c = vertices[indices[i + 2]];
    const share = ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)) / 6;
    a.area += share;
    b.area += share;
    c.area += share;
  }
  const volume = vertices.reduce((sum, v) => sum + v.depth * v.area, 0);
  const totalWeight = particles.reduce((sum, p) => sum + p.size ** 2, 0);
  let settled = 0;
  let dirty = false;

  // Use the same footprint for lift and landing. Normalising it at the rim
  // keeps a flake's contribution independent of where it lands.
  const weights = new Float64Array(vertices.length);
  const nearby = new Uint32Array(vertices.length);
  function transfer(p, sign) {
    const support = .56;
    let length = 0;
    let capacity = 0;
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i];
      if (!v.depth) continue;
      const d2 = (v.x - p.x) ** 2 + (v.z - p.z) ** 2;
      if (d2 >= support ** 2) continue;
      const weight = (1 - d2 / (support ** 2)) ** 2;
      capacity += weight * v.area * v.depth;
      weights[i] = weight;
      nearby[length++] = i;
    }
    const amount = sign * volume * (p.size ** 2 / totalWeight) / capacity;
    for (let i = 0; i < length; i++) {
      const index = nearby[i];
      const v = vertices[index];
      const change = amount * weights[index];
      const remaining = Math.max(0, v.fill + change);
      // A departing flake exposes its share of the already covered area,
      // even when the original layer was deep enough to saturate the mask.
      if (sign < 0) {
        v.cover *= v.fill > 0 ? remaining / v.fill : 0;
      } else {
        v.cover = Math.min(1, v.cover + change * v.depth / .023);
      }
      v.fill = remaining;
    }
    settled += sign;
    dirty = true;
  }

  function update() {
    if (!dirty) return;
    dirty = false;
    mesh.visible = settled > 0;
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i];
      if (!settled) v.fill = v.cover = 0;
      const depth = v.depth * Math.max(0, v.fill);
      surface.setY(i, radius * (v.base + depth));
      // Individual settled points carry the first dusting. Fill the spaces
      // between them only once several grains have accumulated locally.
      const packed = THREE.MathUtils.smoothstep(depth, .003, .014);
      coverage.setX(i, v.cover * packed);
    }
    surface.needsUpdate = true;
    coverage.needsUpdate = true;
  }
  for (const p of particles) transfer(p, 1);
  update();
  return {
    height(x, z) {
      const floor = floorHeight(x, z);
      return mesh.visible ? Math.max(floor, upperHeight(x, z)) : floor;
    },
    update,
    lift(p) { transfer(p, -1); },
    land(p) { transfer(p, 1); },
  };
}
export function attachSnow({ globe, camera, renderer, contact, render, radius }) {
  const center = 1.305;
  const count = 1950;

  const step = 1 / 90;
  const launchDuration = .13;
  const positions = new Float32Array(3 * count);
  const sizes = new Float32Array(count);
  const visibility = new Float32Array(count);
  const particles = [];
  let seed = 10501;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const r = .62 * Math.sqrt(random());
    const x = r * Math.cos(angle), z = r * Math.sin(angle);
    const size = .005 + .016 * random() ** 3;
    sizes[i] = size;

    particles.push({ x, y: .554, z, size, phase: random() * 6.28,
      vx: 0, vy: 0, vz: 0, delay: -1, airborne: false, launch: 1, impulse: 0 });
  }
  const layer = snowLayer(globe.getObjectByName('Snow'), globe.getObjectByName('Drift'), radius, particles);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('alpha', new THREE.BufferAttribute(visibility, 1).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    // Draw into the opaque pass so the glass transmits the snow with the scene.
    alphaToCoverage: true,
    uniforms: { pixels: { value: 1 } },
    vertexShader: `
      attribute float size, alpha;
      uniform float pixels;
      varying float opacity;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = max(1.65, pixels * size * projectionMatrix[1][1] / -view.z);
        opacity = alpha;
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        float d = length(gl_PointCoord - .5);
        float coverage = opacity * (1. - smoothstep(.19,.5,d));
        if (coverage < .12) discard;
        gl_FragColor = vec4(vec3(.88, .94, 1.) * (1.45 - d), coverage);
      }`,
  });
  const flakes = new THREE.Points(geometry, material);
  flakes.frustumCulled = false;
  flakes.visible = false;
  flakes.onBeforeRender = () => { material.uniforms.pixels.value = renderer.domElement.height / 2; };
  globe.parent.add(flakes);
  const tiltAxis = new THREE.Vector3();
  const right = new THREE.Vector3();
  let elapsed = 0, previous = 0, remainder = 0, running = false;
  let tilt = 0, speed = 0, sign = 1;
  let lift = 0, verticalSpeed = 0;
  let held = false;

  function confine(p) {
    const dy = p.y - center;
    const distance = Math.sqrt(p.x * p.x + dy * dy + p.z * p.z);
    const inner = .978 - p.size / 2;
    if (distance > inner) {
      const nx = p.x / distance, ny = dy / distance, nz = p.z / distance;
      const outward = Math.max(0, nx * p.vx + ny * p.vy + nz * p.vz);
      p.x = nx * inner;
      p.y = center + ny * inner;
      p.z = nz * inner;
      p.vx -= 1.08 * outward * nx;
      p.vy -= 1.08 * outward * ny;
      p.vz -= 1.08 * outward * nz;
    }
  }

  function simulate() {
    elapsed += step;
    speed -= (65 * tilt + 6.3 * speed) * step;
    tilt += speed * step;
    const limit = .092 + Math.min(.05, lift * .52);
    const angle = limit * Math.tanh(tilt / limit);
    globe.quaternion.setFromAxisAngle(tiltAxis, angle);
    const target = held ? .103 : 0;
    verticalSpeed += (170 * (target - lift) - 17 * verticalSpeed) * step;
    lift = THREE.MathUtils.clamp(lift + verticalSpeed * step, 0, .132);
    if (!lift || lift === .132) verticalSpeed = 0;
    // The base rocks on its edge on the table and pivots freely in the hand.
    globe.position.y = Math.max(.71 * Math.abs(Math.sin(angle)), lift);
    flakes.quaternion.copy(globe.quaternion);
    flakes.position.copy(globe.position);
    contact.material.opacity = 1 - Math.abs(angle) * 2 - lift * 3;
    let active = false;
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      if (p.delay >= 0) {
        active = true;
        p.delay -= step;
        if (p.delay < 0) {
          if (!p.airborne) {
            p.y = layer.height(p.x, p.z);
            layer.lift(p);
          }
          const power = p.power ?? 1;
          const lateral = (p.direction ?? sign) * (.30 + random() * .50) * power;
          p.vx = p.vx * .5 + right.x * lateral + (random() - .5) * 3.35 * power;
          p.vz = p.vz * .5 + right.z * lateral + (random() - .5) * 3.35 * power;
          const launchSpeed = (4.1 + 3.6 * random() ** .85) * power;
          p.vy = Math.max(0, p.vy * .45);
          p.impulse = Math.min(7.9 - p.vy, launchSpeed * (p.airborne ? .63 : 1));
          p.launch = 0;
          p.airborne = true;
        }
      }
      if (!p.airborne) continue;
      active = true;
      // Spread the vertical impulse over the first 130 ms of flight.
      if (p.launch < 1) {
        const next = Math.min(1, p.launch + step / launchDuration);
        p.vy += p.impulse * (THREE.MathUtils.smoothstep(next, 0, 1) -
          THREE.MathUtils.smoothstep(p.launch, 0, 1));
        p.launch = next;
      }
      const wave = p.phase + elapsed * 2.1;
      const floor = layer.height(p.x, p.z);
      const flow = THREE.MathUtils.smoothstep(p.y - floor, .005, .34);
      const drift = .18 + .66 * flow;
      p.vx += step * (Math.sin(wave + 4 * p.z) * drift - 2.1 * p.vx);
      p.vz += step * (Math.cos(wave - 4 * p.x) * drift - 2.1 * p.vz);
      const drag = p.vy < 0 ? 2.74 + 5 * (1 - flow) : 2.74;
      p.vy += step * (-.70 - p.size * 74 - drag * p.vy + .24 * Math.sin(wave * 1.6));
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.z += p.vz * step;
      confine(p);
      const landing = layer.height(p.x, p.z);
      if (p.y <= landing + p.size * .5 && p.vy < 0) {
        p.y = landing + p.size * .5;
        p.vx = p.vy = p.vz = 0;
        p.airborne = false;
        layer.land(p);
      }
      positions[3 * i] = p.x;
      positions[3 * i + 1] = p.y;
      positions[3 * i + 2] = p.z;
      // Keep the point at its contact position. Depth testing buries it
      // naturally as the surface grows above it.
      visibility[i] = p.airborne ? .94 : .84;
    }
    layer.update();
    return active || Math.abs(lift-target) + Math.abs(verticalSpeed) + Math.abs(tilt) + Math.abs(speed) > .0003;
  }

  let animation, recording = false;
  let smoothOpeningUntil = 0;
  function frame(now, draw = true) {
    const delta = Math.max(0, (now - previous) / 1000);
    // При первом запуске на телефоне не пропускаем движение из-за задержки GPU.
    remainder += elapsed < smoothOpeningUntil && !recording ? Math.min(delta, 1 / 30) : delta;
    previous = now;
    while (remainder >= step) {
      remainder -= step;
      if (!simulate()) {
        running = false;
        smoothOpeningUntil = 0;
        speed = tilt = remainder = 0;
        globe.quaternion.identity();
        globe.position.y = lift = held ? .103 : 0;
        verticalSpeed = 0;
        contact.material.opacity = 1 - lift * 3;
        flakes.quaternion.identity();
        flakes.position.y = lift;
        break;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.alpha.needsUpdate = true;
    if (draw) render();
    if (running && !recording) animation = requestAnimationFrame(frame);
  }

  let stir;
  function shake(hand, initialPhoneShake = false) {
    if (recording) return;
    if (!running || Math.abs(tilt) < .003) {
      tiltAxis.set(camera.position.x, 0, camera.position.z).normalize();
      right.set(tiltAxis.z, 0, -tiltAxis.x);
    }
    if (typeof hand?.grip === 'boolean') {
      held = hand.grip;
    } else if (hand) {
      const { strength, x, y } = hand;
      stir?.(x, y, strength);
      // The glass follows the hand, the suspended snow lags behind it.
      speed = THREE.MathUtils.clamp(speed * .5 - x * strength * (held ? 2.25 : 1.02), -2.6, 2.6);
      verticalSpeed = THREE.MathUtils.clamp(verticalSpeed * .4 + y * strength * (held ? 1.2 : .6), -1.2, 1.2);
      for (const p of particles) {
        if (held && p.airborne) {
          // Mix the flakes through the volume instead of repeatedly
          // launching the whole cloud into the roof of the dome.
          const spin = p.phase + elapsed * 5;
          const swirl = Math.sin(spin);
          const height = p.y - center;
          p.vx = p.vx * .76 + strength *
            ((random() - .5) * 3 - p.x * 1.55 - height * swirl * 2 - x * 1.15);
          p.vz = p.vz * .76 + strength *
            ((random() - .5) * 3 - p.z * 1.55 + Math.cos(spin) * .85);
          p.vy = THREE.MathUtils.clamp(p.vy * .76 + strength *
            (p.x * swirl * 2 - height * 1.6 + .55 - y * 1.2 + (random() - .5) * 6.5), -5, 7);
        } else if (p.airborne) {
          p.vx -= right.x * x * strength * .75;
          p.vz -= right.z * x * strength * .75;
          p.vy = Math.min(7.9, p.vy + (.25 - y * .57) * strength);
        } else if (p.delay < 0 && random() < (held ? strength ** 1.2 : strength ** 1.6 * .55)) {
          p.power = held ? (.45 + .65 * strength) * (.65 + random() * .58) : .19 + .84 * strength;
          p.direction = -x;
          p.delay = random() * .09;
        }
      }
    } else {
      sign = -sign;
      stir?.(-sign, 0, 1);
      speed = sign * .99;
      for (const p of particles) {
        p.power = 1;
        p.direction = sign;
        p.delay = p.airborne ? .04 + .13 * random() : .055 + .22 * random();
      }
    }
    if (!running) {
      smoothOpeningUntil = initialPhoneShake ? elapsed + .55 : 0;
      flakes.visible = running = true;
      previous = performance.now();
      animation = requestAnimationFrame(frame);
    }
  }

  // Экспорт управляет временем симуляции независимо от частоты экрана.
  shake.capture = () => {
    held = false;
    cancelAnimationFrame(animation);
    if (running) {
      recording = true;
      frame(previous + 12000);
      recording = false;
    }
    shake();
    // При съёмке один взмах поднимает снег на разные высоты.
    for (const p of particles) p.power = .43 + .72 * random();
    cancelAnimationFrame(animation);
    recording = true;
    const start = previous;
    return {
      seek(ms, draw = true) { frame(start + ms, draw); },
      render,
      coverage() {
        // Считаем заполненные области купола, а не плотность одного облака.
        const grid = new Uint16Array(16 * 16);
        let score = 0;
        for (const p of particles) {
          if (!p.airborne || p.vy >= 0) continue;
          const column = Math.floor((1 + p.x) * 8);
          const row = Math.floor((1 + p.y - center) * 8);
          score += (.65 + row / 16) / ++grid[row * 16 + column];
        }
        return score;
      },
      finish() {
        recording = false;
        previous = performance.now();
        if (running) animation = requestAnimationFrame(frame);
      }
    };
  };
  // Спокойный снегопад между встряхиваниями. Те же материал и глубина,
  // что у частиц сугроба, поэтому портрет закрывает дальние снежинки.
  shake.startSnowfall = () => {
    const n = 210;
    const field = new THREE.BufferGeometry();
    const points = new THREE.Points(field, material);
    points.frustumCulled = false;
    points.onBeforeRender = flakes.onBeforeRender;
    globe.parent.add(points);
    const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    const alpha = new THREE.BufferAttribute(new Float32Array(n), 1);
    const size = new THREE.BufferAttribute(new Float32Array(n), 1);
    field.setAttribute('position', pos);
    field.setAttribute('alpha', alpha);
    field.setAttribute('size', size);
    function spawn(p, initial) {
      const a = Math.random() * Math.PI * 2;
      const r = .87 * Math.sqrt(Math.random());
      p.x = r * Math.cos(a);
      const z = r * Math.sin(a);
      p.z = Math.abs(p.x) < .32 ? -Math.abs(z) : z;
      const half = Math.sqrt(.91 ** 2 - r * r);
      p.y = center + half;
      if (initial) p.y -= Math.random() * (half + Math.min(.74, half));
      p.opacity = initial ? 1 : 0;
      p.vx = p.vz = 0;
      p.vy = -p.fall;
    }
    const fieldParticles = Array.from({length:n}, (_, i) => {
      const p = {size:.009 + .024 * Math.random() ** 2, fall:.16 + .19 * Math.random(), phase:i};
      size.setX(i, p.size);
      spawn(p, true);
      return p;
    });
    let time = 0, last = performance.now();
    // Инерция относительно стекла, как у снега, поднявшегося с сугроба.
    stir = (x, y, strength) => {
      for (const p of fieldParticles) {
        // Поток от руки общий, завихрения независимы. Постоянная тяга
        // к одной точке собирала снег над портретом при частых рывках.
        const mix = strength * (held ? 1.6 : 1) * (1.25 - 14 * p.size);
        const drag = 1 - .55 * strength;
        const turbulence = held ? 4.2 : 1.6;
        const inertia = held ? 1.1 : 1.5;
        const lift = Math.max(0, center - p.y);
        p.vx = drag * p.vx + mix * (-x * inertia + (Math.random() - .5) * turbulence);
        p.vz = drag * p.vz + mix * (Math.random() - .5) * turbulence;
        p.vy = drag * p.vy + mix * (lift - y * inertia + (Math.random() - .5) * turbulence);
      }
    };
    function advance(p, dt) {
      const wave = time * 1.7 + p.phase;
      p.vx += dt * (.13 * Math.cos(wave) - 2.4 * p.vx);
      p.vz += dt * (.08 * Math.sin(wave) - 2.4 * p.vz);
      p.vy -= dt * 2.5 * (p.vy + p.fall);
      p.x += dt * p.vx;
      p.y += dt * p.vy;
      p.z += dt * p.vz;
      confine(p);
      p.opacity = Math.min(1, p.opacity + dt * 3);
      if (p.y <= .56 && p.vy < 0) spawn(p, false);
    }
    return {
      idle: () => !running,
      update(now, opacity = 1) {
        const dt = Math.min(.1, (now-last)/1000);
        last = now;
        points.quaternion.copy(globe.quaternion);
        points.position.copy(globe.position);
        const steps = Math.max(1, Math.ceil(dt / step));
        for (let j = 0; j < steps; j++) {
          time += dt / steps;
          for (const p of fieldParticles) advance(p, dt / steps);
        }
        fieldParticles.forEach((p,i) => {
          pos.setXYZ(i, p.x, p.y, p.z);
          alpha.setX(i, .88 * opacity * Math.min(p.opacity, Math.max(0, (p.y - .56) * 9)));
        });
        pos.needsUpdate = alpha.needsUpdate = true;
      }
    };
  };
  return shake;
}

