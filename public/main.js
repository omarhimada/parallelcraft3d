/**
 * ParallelCraft 3D - Comprehensive Parallel Computing & Concurrency Study Lab
 * Covers ~27 core topics from sequential/parallel execution through C++20 concurrency & distributed MPI.
**/
(function () {
  'use strict';

  // 1. Web audio synthesis for background music and sound effects
  class LabAudio {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    tone(freq, dur = 0.06, type = 'sine', vol = 0.06) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    }
    tick() { this.tone(540, 0.04, 'sine', 0.045); }
    lock() { this.tone(330, 0.07, 'triangle', 0.065); }
    packet() { this.tone(720, 0.05, 'sine', 0.05); }
    hazard() { this.tone(155, 0.14, 'sawtooth', 0.07); }
    success() { this.tone(880, 0.11, 'triangle', 0.07); }
  }
  const sfx = new LabAudio();

  // 2. 3D engine and stage
  const canvas = document.getElementById('renderCanvas');
  const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
  const scene = new BABYLON.Scene(engine);

  scene.clearColor = BABYLON.Color4.FromHexString('#090909FF');
  scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
  scene.fogColor = BABYLON.Color3.FromHexString('#090909');
  scene.fogDensity = 0.011;

  const camera = new BABYLON.ArcRotateCamera(
    'cam',
    -Math.PI / 2,
    Math.PI / 2.65,
    27,
    new BABYLON.Vector3(2.2, 1.8, 0),
    scene
  );
  camera.attachControl(canvas, true);
  camera.lowerRadiusLimit = 10;
  camera.upperRadiusLimit = 55;
  camera.upperBetaLimit = Math.PI / 2.02;

  const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0, 1, -0.3), scene);
  hemi.intensity = 0.78;
  hemi.diffuse = BABYLON.Color3.FromHexString('#6ee7b7');
  hemi.groundColor = BABYLON.Color3.FromHexString('#242424');

  const dir = new BABYLON.DirectionalLight('dir', new BABYLON.Vector3(-0.35, -0.85, 0.5), scene);
  dir.position = new BABYLON.Vector3(12, 26, -18);
  dir.intensity = 0.85;

  // Stage
  const stage = BABYLON.MeshBuilder.CreateBox('stage', { width: 28, height: 0.5, depth: 12 }, scene);
  stage.position = new BABYLON.Vector3(0, -0.25, 0);
  const stageMat = new BABYLON.StandardMaterial('stageMat', scene);
  stageMat.diffuseColor = BABYLON.Color3.FromHexString('#278593');
  stageMat.specularColor = BABYLON.Color3.FromHexString('#28a6a7');
  stageMat.alpha = 0.25;
  stage.material = stageMat;

  const stageRim = BABYLON.MeshBuilder.CreateBox('stageRim', { width: 28.1, height: 0.08, depth: 12.1 }, scene);
  stageRim.position = new BABYLON.Vector3(0, -0.02, 0);
  const rimMat = new BABYLON.StandardMaterial('rimMat', scene);
  rimMat.diffuseColor = BABYLON.Color3.FromHexString('#184FFA');
  rimMat.emissiveColor = BABYLON.Color3.FromHexString('#184FFA');
  rimMat.alpha = 0.25;
  stageRim.alpha = 0.01;
  stageRim.material = rimMat;

  // Helper for stylized 3D materials
  const matCache = {};
  function getMat(hex, emissiveScale = 0.22, alpha = 0.9) {
    const key = `${hex}_${emissiveScale}_${alpha}`;
    if (matCache[key]) return matCache[key];
    const m = new BABYLON.StandardMaterial(key, scene);
    const c = BABYLON.Color3.FromHexString(hex);
    m.diffuseColor = c;
    m.emissiveColor = c.scale(emissiveScale);
    m.specularColor = BABYLON.Color3.FromHexString('#5740FF');
    m.alpha = alpha;
    matCache[key] = m;
    return m;
  }

  // Dynamic scene objects
  let simMeshes = [];
  let simLabels = [];
  let activeUpdateFn = null;
  let simTime = 0;
  let simParams = {};
  const labelsLayer = document.getElementById('labels-layer');

  function clearSim() {
    simMeshes.forEach(m => { if (m && !m.isDisposed()) m.dispose(); });
    simMeshes = [];
    simLabels.forEach(l => l.el.remove());
    simLabels = [];
    activeUpdateFn = null;
    simTime = 0;
  }

  function spawnBox(w, h, d, x, y, z, hex, emissive = 0.22, alpha = 1.0) {
    const b = BABYLON.MeshBuilder.CreateBox('b_' + simMeshes.length, { width: w, height: h, depth: d }, scene);
    b.position.set(x, y, z);
    b.material = getMat(hex, emissive, alpha);
    simMeshes.push(b);
    return b;
  }

  function spawnSphere(diam, x, y, z, hex, emissive = 0.28) {
    const s = BABYLON.MeshBuilder.CreateSphere('s_' + simMeshes.length, { diameter: diam, segments: 18 }, scene);
    s.position.set(x, y, z);
    s.material = getMat(hex, emissive, 1.0);
    simMeshes.push(s);
    return s;
  }

  function spawnCylinder(h, dTop, dBot, x, y, z, hex, emissive = 0.2) {
    const c = BABYLON.MeshBuilder.CreateCylinder('c_' + simMeshes.length, { height: h, diameterTop: dTop, diameterBottom: dBot }, scene);
    c.position.set(x, y, z);
    c.material = getMat(hex, emissive, 1.0);
    simMeshes.push(c);
    return c;
  }

  function addWorldLabel(text, x, y, z, color = '#f5f5f5') {
    const el = document.createElement('div');
    el.className = 'world-tag';
    el.textContent = text;
    el.style.color = color;
    labelsLayer.appendChild(el);
    const entry = { el, pos: new BABYLON.Vector3(x, y, z) };
    simLabels.push(entry);
    return entry;
  }

  // 3. Modules
  const MODULES = [
    {
      id: 'seq_vs_par',
      cat: '1. Foundations',
      title: 'Sequential vs. Parallel Execution',
      sub: 'Single instruction stream vs. simultaneous multi-core execution',
      controls: [
        { id: 'cores', label: 'Parallel Cores', type: 'range', min: 2, max: 8, val: 4 }
      ],
      theory: `
            <div class="bg-neutral-800/70 border border-neutral-700 p-3">
                <strong class="text-emerald-300">Core Distinction:</strong>
                <p class="mt-1"><strong>Sequential (Serial) Computing</strong> executes one instruction at a time on a single processing unit. Total execution time equals the sum of all task durations: <span class="mono text-amber-300">T₁ = Σ tᵢ</span>.</p>
                <p class="mt-1.5"><strong>Parallel Computing</strong> decomposes a problem into independent sub-tasks executed <em>simultaneously</em> across multiple cores/processors, reducing wall-clock runtime toward <span class="mono text-emerald-300">Tₚ ≈ T₁ / P + Overhead</span>.</p>
            </div>
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong>Control & Data Dependencies:</strong> Tasks can only execute in parallel if there is no <em>True Dependency (RAW - Read After Write)</em> between them.</li>
                <li><strong>3D Stage Key:</strong> Top lane shows 1 core processing 8 work blocks sequentially; bottom lanes show <strong>P cores</strong> processing the same 8 blocks simultaneously.</li>
            </ul>
          `,
      filename: 'seq_vs_parallel.cpp',
      code: `#include <iostream>
#include <vector>
#include <thread>
#include <numeric>

// Sequential sum: O(N) on 1 core
long long sequentialSum(const std::vector<int>& data) {
  long long total = 0;
  for (int x : data) total += x;
  return total;
}

// Parallel sum across P hardware threads
long long parallelSum(const std::vector<int>& data, int numThreads) {
  std::vector<std::thread> workers;
  std::vector<long long> partial(numThreads, 0);
  size_t chunk = data.size() / numThreads;

  for (int t = 0; t < numThreads; ++t) {
      size_t start = t * chunk;
      size_t end = (t == numThreads - 1) ? data.size() : start + chunk;
      workers.emplace_back([&, t, start, end]() {
          for (size_t i = start; i < end; ++i)
              partial[t] += data[i];
      });
  }
  for (auto& w : workers) w.join();
  return std::accumulate(partial.begin(), partial.end(), 0LL);
}`,
      setup() {
        const P = simParams.cores || 4;
        addWorldLabel('Sequential (1 Core)', -9.5, 4.3, -2.5, '#FF265F');
        addWorldLabel(`Parallel (${P} Cores)`, -9.5, 1.8, 2.0, '#00d1bf');

        // Sequential Core + 8 Tasks
        const seqCore = spawnBox(1.3, 1.3, 1.3, -9.5, 3.2, -2.5, '#FF265F', 0.35);
        const seqBlocks = [];
        for (let i = 0; i < 8; i++) {
          seqBlocks.push(spawnBox(1.1, 0.85, 0.9, -6.5 + i * 1.6, 3.2, -2.5, '#FF265F', 0.2));
        }

        // Parallel Cores + 8 Tasks distributed
        const parCores = [];
        const parBlocks = [];
        for (let c = 0; c < P; c++) {
          const z = 0.5 + c * (4.2 / Math.max(1, P - 1));
          parCores.push(spawnBox(1.1, 0.8, 0.8, -9.5, 0.8, z, '#09C9FF', 0.35));
        }
        for (let i = 0; i < 8; i++) {
          const c = i % P;
          const colIdx = Math.floor(i / P);
          const z = 0.5 + c * (4.2 / Math.max(1, P - 1));
          parBlocks.push({
            mesh: spawnBox(1.1, 0.75, 0.75, -6.5 + colIdx * 1.8, 0.8, z, '#5eead4', 0.25),
            coreIdx: c,
            step: colIdx
          });
        }

        let prevSeqIdx = -1;
        activeUpdateFn = (dt) => {
          simTime += dt;
          const cycle = simTime % 9.0;
          const seqIdx = Math.min(7, Math.floor(cycle));
          if (seqIdx !== prevSeqIdx) { prevSeqIdx = seqIdx; sfx.tick(); }

          seqBlocks.forEach((b, i) => {
            const done = i < seqIdx;
            const active = i === seqIdx;
            b.material = getMat(done ? '#5740FF' : (active ? '#FFC904' : '#FF265F'), active ? 0.5 : 0.2);
            b.scaling.y = active ? 1.3 : 1.0;
          });
          seqCore.rotation.y += dt * 2.5;

          const parStep = Math.floor(cycle);
          parBlocks.forEach(pb => {
            const done = pb.step < parStep;
            const active = pb.step === parStep;
            pb.mesh.material = getMat(done ? '#00d1bf' : (active ? '#FFC904' : '#5eead4'), active ? 0.5 : 0.25);
            pb.mesh.scaling.y = active ? 1.35 : 1.0;
          });
          document.getElementById('tel-metric').textContent = `Seq Progress: ${seqIdx + 1}/8 | Par Progress: ${Math.min(8, (parStep + 1) * P)}/8`;
        };
      }
    },
    {
      id: 'flynn',
      cat: '1. Foundations',
      title: "Flynn's Taxonomy (SISD, SIMD, MISD, MIMD)",
      sub: 'Classification by Instruction Streams and Data Streams',
      controls: [
        { id: 'mode', label: 'Class', type: 'select', options: ['SIMD (GPUs / AVX)', 'MIMD (Multi-Core / MPI)', 'SISD (Classic CPU)', 'MISD (Fault-Tolerant)'], val: 'SIMD (GPUs / AVX)' }
      ],
      theory: `
            <div class="grid grid-cols-2 gap-2 text-[11px]">
                <div class="bg-neutral-800/80 p-2.5 border border-neutral-700">
                    <strong class="text-neutral-300">SISD</strong><br>Single Instruction, Single Data. Traditional uniprocessor von Neumann machine.
                </div>
                <div class="bg-neutral-800/80 p-2.5 border border-emerald-500/40">
                    <strong class="text-emerald-300">SIMD</strong><br>Single Instruction, Multiple Data. One control unit broadcasts the same op to vector lanes (AVX-512, GPUs).
                </div>
                <div class="bg-neutral-800/80 p-2.5 border border-neutral-700">
                    <strong class="text-amber-300">MISD</strong><br>Multiple Instruction, Single Data. Rare; used in triple-modular redundancy flight computers.
                </div>
                <div class="bg-neutral-800/80 p-2.5 border border-emerald-500/40">
                    <strong class="text-emerald-300">MIMD</strong><br>Multiple Instruction, Multiple Data. Independent cores running distinct instruction streams (CPUs, Clusters).
                </div>
            </div>
            <p class="text-neutral-300"><strong>Exam Tip:</strong> Modern processors combine <strong>MIMD</strong> across cores with <strong>SIMD</strong> vector registers inside each core!</p>
          `,
      filename: 'flynn_simd_mimd.cpp',
      code: `#include <immintrin.h> // AVX2 SIMD Intrinsics
#include <thread>
#include <vector>

// SIMD: Single Instruction adds 8 floats simultaneously in 1 cycle
void addVectorsSIMD(const float* a, const float* b, float* out) {
  __m256 va = _mm256_loadu_ps(a);      // Load 8 floats
  __m256 vb = _mm256_loadu_ps(b);      // Load 8 floats
  __m256 vr = _mm256_add_ps(va, vb);   // 1 instruction -> 8 data lanes!
  _mm256_storeu_ps(out, vr);
}

// MIMD: Distinct threads execute completely different instructions
void runMIMD() {
  std::thread t1([](){ /* Instruction Stream A: Physics */ });
  std::thread t2([](){ /* Instruction Stream B: AI Pathing */ });
  t1.join(); t2.join();
}`,
      setup() {
        const mode = simParams.mode || 'SIMD (GPUs / AVX)';
        addWorldLabel(mode, 0, 5.2, 0, '#ecfdf5');

        const instUnits = [];
        const pus = [];
        const dataBlocks = [];
        const pulses = [];

        const isSIMD = mode.startsWith('SIMD');
        const isMIMD = mode.startsWith('MIMD');
        const isSISD = mode.startsWith('SISD');

        const numInst = (isMIMD || !isSIMD && !isSISD) ? 4 : 1;
        const numPU = isSISD ? 1 : 4;

        for (let i = 0; i < numInst; i++) {
          const x = numInst === 1 ? 0 : -6 + i * 4;
          instUnits.push(spawnBox(2.2, 0.9, 1.4, x, 4.0, -2.5, '#a855f7', 0.35));
          addWorldLabel(`CU ${i + 1}`, x, 4.8, -2.5, '#a7f3d0');
        }
        for (let p = 0; p < numPU; p++) {
          const x = numPU === 1 ? 0 : -6 + p * 4;
          pus.push(spawnBox(1.8, 1.1, 1.6, x, 1.8, 0, '#2dd4bf', 0.3));
          addWorldLabel(`ALU ${p + 1}`, x, 2.7, 0, '#99f6e4');
          const dCount = isSISD || (!isSIMD && !isMIMD) ? 1 : 4;
          if (dCount === 4) {
            dataBlocks.push(spawnBox(1.6, 0.7, 1.4, x, 0.4, 2.8, '#09C9FF', 0.25));
          }
        }
        if (dataBlocks.length === 0) {
          dataBlocks.push(spawnBox(2.6, 0.8, 1.6, 0, 0.4, 2.8, '#09C9FF', 0.25));
        }

        for (let p = 0; p < numPU; p++) {
          pulses.push(spawnSphere(0.45, 0, 3.0, -1.2, '#FFC904', 0.6));
        }

        activeUpdateFn = (dt) => {
          simTime += dt * 1.4;
          const t = simTime % 1.0;
          pulses.forEach((pulse, idx) => {
            const pu = pus[idx];
            const cu = instUnits[idx % instUnits.length];
            pulse.position.x = BABYLON.Scalar.Lerp(cu.position.x, pu.position.x, t);
            pulse.position.y = BABYLON.Scalar.Lerp(cu.position.y, pu.position.y, t);
            pulse.position.z = BABYLON.Scalar.Lerp(cu.position.z, pu.position.z, t);
            pu.scaling.y = 1.0 + Math.sin(t * Math.PI) * 0.25;
          });
        };
      }
    },
    {
      id: 'memory_models',
      cat: '2. Architecture & Memory',
      title: 'Shared vs. Distributed Memory & Access Hazards',
      sub: 'UMA/NUMA bus contention vs. disjoint address spaces',
      controls: [
        { id: 'memModel', label: 'Model', type: 'select', options: ['Shared Memory (Bus Contention)', 'Distributed Memory (Message Passing)'], val: 'Shared Memory (Bus Contention)' }
      ],
      theory: `
            <div class="space-y-2">
                <p><strong class="text-emerald-300">Shared Memory (UMA & NUMA):</strong> All cores access a single global physical address space. Fast implicit communication via loads/stores, <em>but</em> suffers from <strong>memory bus saturation</strong>, <strong>cache coherence traffic (MESI)</strong>, <strong>false sharing</strong>, and <strong>race conditions</strong>.</p>
                <p><strong class="text-emerald-300">Distributed Memory:</strong> Each processor node has its own private local RAM. No race conditions across nodes, scales to thousands of nodes, <em>but</em> requires explicit network messages (MPI) with higher latency.</p>
            </div>
          `,
      filename: 'false_sharing_numa.cpp',
      code: `#include <thread>
#include <atomic>

// HAZARD: False Sharing (two threads modify variables on the SAME 64B cache line)
struct BadCounters {
  std::atomic<int> thread0Count{0}; // Bytes 0..3
  std::atomic<int> thread1Count{0}; // Bytes 4..7 -> Same 64B cache line!
};

// FIX: Align each counter to a 64-byte cache line boundary
struct alignas(64) GoodCounter {
  std::atomic<int> count{0};
};
GoodCounter alignedCounters[2]; // Zero cache-line ping-pong!`,
      setup() {
        const isShared = (simParams.memModel || '').startsWith('Shared');
        if (isShared) {
          addWorldLabel('Shared Global RAM + Cache Coherence Bus', 0, 4.6, 0, '#fbbf24');
          const ram = spawnBox(9.5, 1.4, 2.2, 0, 3.6, 2.5, '#f59e0b', 0.35);
          const bus = spawnBox(11.0, 0.25, 0.6, 0, 2.1, 0.5, '#5eead4', 0.4);
          const cores = [];
          const packets = [];
          for (let i = 0; i < 4; i++) {
            const x = -5.4 + i * 3.6;
            cores.push(spawnBox(1.8, 1.0, 1.5, x, 0.6, -2.2, '#14b8a6', 0.3));
            addWorldLabel(`Core ${i}`, x, 1.5, -2.2, '#5eead4');
            packets.push(spawnSphere(0.45, x, 1.5, -1.0, '#FF265F', 0.55));
          }
          activeUpdateFn = (dt) => {
            simTime += dt;
            packets.forEach((p, idx) => {
              const phase = (simTime * 0.9 + idx * 0.25) % 1.0;
              // Contention bottleneck near the central bus
              const targetX = phase > 0.45 ? 0 : cores[idx].position.x;
              p.position.x = BABYLON.Scalar.Lerp(cores[idx].position.x, targetX, Math.min(1, phase * 1.6));
              p.position.z = BABYLON.Scalar.Lerp(-2.2, 2.5, phase);
              p.position.y = 0.8 + Math.sin(phase * Math.PI) * 2.5;
            });
            bus.material = getMat(Math.sin(simTime * 10) > 0 ? '#f43f5e' : '#5eead4', 0.45);
            ram.scaling.y = 1 + Math.sin(simTime * 8) * 0.06;
          };
        } else {
          addWorldLabel('Distributed Memory Nodes (Private Local RAM + Network)', 0, 4.6, 0, '#00d1bf');
          const nodes = [];
          for (let i = 0; i < 4; i++) {
            const x = -6.6 + i * 4.4;
            spawnBox(2.4, 0.4, 3.4, x, 0.2, 0, '#202020', 0.2);
            nodes.push(spawnBox(1.5, 1.0, 1.2, x, 0.9, -0.8, '#14b8a6', 0.3));
            spawnBox(1.5, 1.1, 1.0, x, 0.95, 0.9, '#09C9FF', 0.3);
            addWorldLabel(`Node ${i} CPU+RAM`, x, 2.0, 0, '#6ee7b7');
          }
          const netWire = spawnBox(14.5, 0.16, 0.2, 0, 1.1, -2.5, '#a855f7', 0.5);
          const msg = spawnSphere(0.5, -6.6, 1.2, -2.5, '#FFC904', 0.65);
          activeUpdateFn = (dt) => {
            simTime += dt;
            const p = (Math.sin(simTime * 1.6) + 1) * 0.5;
            msg.position.x = -6.6 + p * 13.2;
            netWire.scaling.y = 1 + Math.sin(simTime * 6) * 0.2;
          };
        }
      }
    },
    {
      id: 'architectures',
      cat: '2. Architecture & Memory',
      title: 'CMP, SMP, Heterogeneous Chips & Clusters',
      sub: 'Multi-core dies, multi-socket SMP, CPU+GPU SoCs, and compute clusters',
      controls: [
        { id: 'archType', label: 'Topology', type: 'select', options: ['CMP (Chip Multiprocessor)', 'SMP (Symmetric Multiprocessor)', 'Heterogeneous (CPU + GPU + NPU)', 'Compute Cluster (InfiniBand)'], val: 'CMP (Chip Multiprocessor)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">CMP (Chip Multiprocessor):</strong> Multiple processor cores fabricated on a <em>single silicon die</em> sharing an on-chip Last-Level Cache (L3).</li>
                <li><strong class="text-emerald-300">SMP (Symmetric Multiprocessor):</strong> Two or more identical processors/sockets connected to a single shared main memory under one OS instance.</li>
                <li><strong class="text-amber-300">Heterogeneous Chip Design:</strong> Combines latency-optimized CPU cores with throughput-optimized GPU/NPU accelerators on one package (e.g.: Apple M-series, AMD APU).</li>
                <li><strong class="text-emerald-300">Cluster:</strong> Independent server nodes linked over a high-speed interconnect (InfiniBand / 100GbE) running distributed-memory jobs.</li>
            </ul>
          `,
      filename: 'cluster_topology.cpp',
      code: `// Heterogeneous + Cluster Hybrid Model (MPI across nodes + OpenMP/GPU inside node)
#include <mpi.h>
#include <omp.h>

int main(int argc, char** argv) {
  MPI_Init(&argc, &argv);
  int rank;
  MPI_Comm_rank(MPI_COMM_WORLD, &rank);

  // Inside each cluster node: SMP / CMP multi-threading via OpenMP
  #pragma omp parallel for
  for (int i = 0; i < 1024; ++i) {
      // Executed across local CMP cores
  }

  MPI_Finalize();
  return 0;
}`,
      setup() {
        const arch = simParams.archType || 'CMP (Chip Multiprocessor)';
        addWorldLabel(arch, 0, 4.6, 0, '#5eead4');
        const animObjs = [];

        if (arch.startsWith('CMP')) {
          // Single Silicon Die with 4 Cores + Shared L3
          spawnBox(9.0, 0.35, 7.0, 0, 0.2, 0, '#202020', 0.2);
          spawnBox(6.8, 0.5, 1.6, 0, 0.65, 1.8, '#f59e0b', 0.35);
          addWorldLabel('Shared L3 Cache (On-Die)', 0, 1.3, 1.8, '#fcd34d');
          for (let i = 0; i < 4; i++) {
            const x = -3.0 + i * 2.0;
            animObjs.push(spawnBox(1.5, 0.8, 2.2, x, 0.8, -1.0, '#2dd4bf', 0.35));
            addWorldLabel(`Core ${i}`, x, 1.6, -1.0, '#ccfbf1');
          }
        } else if (arch.startsWith('SMP')) {
          spawnBox(9.0, 0.6, 1.8, 0, 0.4, 2.5, '#09C9FF', 0.3);
          addWorldLabel('Symmetric Shared Main RAM', 0, 1.2, 2.5, '#6ee7b7');
          for (let s = 0; s < 2; s++) {
            const sx = s === 0 ? -4.2 : 4.2;
            spawnBox(5.2, 0.35, 4.2, sx, 0.2, -1.2, '#3f3f46', 0.2);
            addWorldLabel(`Socket ${s}`, sx, 1.9, -2.5, '#d4d4d4');
            animObjs.push(spawnBox(1.8, 0.8, 1.8, sx - 1.2, 0.8, -1.0, '#0f766e', 0.35));
            animObjs.push(spawnBox(1.8, 0.8, 1.8, sx + 1.2, 0.8, -1.0, '#0f766e', 0.35));
          }
        } else if (arch.startsWith('Heterogeneous')) {
          spawnBox(12.0, 0.35, 6.5, 0, 0.2, 0, '#202020', 0.2);
          // 2 Big CPU cores + 16 tiny GPU ALUs + NPU
          animObjs.push(spawnBox(2.2, 1.1, 2.2, -4.0, 0.9, -1.0, '#14b8a6', 0.4));
          animObjs.push(spawnBox(2.2, 1.1, 2.2, -4.0, 0.9, 1.5, '#14b8a6', 0.4));
          addWorldLabel('Big CPU Cores', -4.0, 2.0, 0.2, '#5eead4');
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
              animObjs.push(spawnBox(0.75, 0.55, 0.75, -0.5 + c * 1.0, 0.65, -1.8 + r * 1.1, '#09C9FF', 0.35));
            }
          }
          addWorldLabel('GPU SIMT Array', 1.0, 1.6, 0, '#6ee7b7');
          animObjs.push(spawnBox(2.0, 0.9, 3.6, 4.3, 0.8, 0, '#a855f7', 0.4));
          addWorldLabel('NPU Tensor', 4.3, 1.7, 0, '#e9d5ff');
        } else {
          // Cluster racks
          spawnBox(15.0, 0.25, 0.4, 0, 3.3, 0, '#5eead4', 0.55);
          addWorldLabel('High-Speed InfiniBand Switch', 0, 3.8, 0, '#99f6e4');
          for (let n = 0; n < 4; n++) {
            const x = -6.6 + n * 4.4;
            animObjs.push(spawnBox(2.4, 2.4, 2.4, x, 1.3, 0, '#3f3f46', 0.25));
            spawnCylinder(1.8, 0.1, 0.1, x, 2.6, 0, '#5eead4', 0.45);
            addWorldLabel(`Server Node ${n}`, x, 0.4, -1.6, '#f5f5f5');
          }
        }

        activeUpdateFn = (dt) => {
          simTime += dt;
          animObjs.forEach((o, idx) => {
            o.scaling.y = 1 + Math.sin(simTime * 4 + idx * 0.7) * 0.12;
          });
        };
      }
    },
    {
      id: 'threads_vs_processes',
      cat: '3. Threads & Processes',
      title: 'OS Processes vs. POSIX / C++ Threads',
      sub: 'Isolated virtual address spaces vs. shared heap & globals',
      controls: [],
      theory: `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                <div class="bg-neutral-800/80 p-3 border border-rose-500/40">
                    <strong class="text-rose-300">OS Process</strong>
                    <ul class="list-disc pl-4 mt-1 space-y-1 text-neutral-300">
                        <li>Own isolated Virtual Address Space (Code, Data, Heap, Stack).</li>
                        <li>Heavyweight creation (<span class="mono">fork()</span>) & expensive context switches (TLB flush).</li>
                        <li>Communicates via IPC (pipes, sockets, shared memory).</li>
                    </ul>
                </div>
                <div class="bg-neutral-800/80 p-3 border border-emerald-500/40">
                    <strong class="text-emerald-300">Thread (POSIX / std::thread)</strong>
                    <ul class="list-disc pl-4 mt-1 space-y-1 text-neutral-300">
                        <li>Shares parent process's <strong>Heap, Global Data, & File Descriptors</strong>.</li>
                        <li>Has its own private <strong>Stack, Program Counter (PC), & Registers</strong>.</li>
                        <li>Lightweight creation & fast context switch, but requires synchronization.</li>
                    </ul>
                </div>
            </div>
            <div class="grid grid-cols-1 text-sm">
              <div class="bg-neutral-800/80 p-3 border border-amber-500/40 mt-2">
                <p>
                  Two parallel processes/threads can work on the same problem at the same time, however they require some synchronization.
                </p>
              </div>
            </div>
          `,
      filename: 'posix_vs_cpp_thread.cpp',
      code: `#include <pthread.h>
#include <thread>
#include <iostream>

int sharedGlobal = 42; // Shared across all threads in the process

void* posixWorker(void* arg) {
  int localStackVar = *static_cast<int*>(arg); // Private per-thread stack
  std::cout << "POSIX Thread sees global: " << sharedGlobal + localStackVar << "\\n";
  return nullptr;
}

int main() {
  int id = 10;
  pthread_t pt;
  pthread_create(&pt, nullptr, posixWorker, &id);
  pthread_join(pt, nullptr);

  // Modern C++ wrapper over pthreads (on Linux/macOS)
  std::thread cppThread([&](){ std::cout << "C++ thread: " << sharedGlobal << "\\n"; });
  cppThread.join();
}`,
      setup() {
        // Left: Process A & Process B isolated
        spawnBox(5.2, 0.3, 5.5, -6.2, 0.15, 0, '#202020', 0.2);
        spawnBox(4.4, 1.1, 2.2, -6.2, 0.9, 1.1, '#f43f5e', 0.3);
        addWorldLabel('Process A (Isolated Heap)', -6.2, 1.9, 1.1, '#fda4af');
        const pA = spawnSphere(0.9, -6.2, 1.0, -1.3, '#FF265F', 0.45);
        addWorldLabel('T1 (Private Stack)', -6.2, 1.8, -1.3, '#fecdd3');

        // Right: Process B with 3 threads sharing 1 Heap
        spawnBox(8.5, 0.3, 5.5, 4.5, 0.15, 0, '#202020', 0.2);
        const sharedHeap = spawnBox(7.2, 1.1, 2.0, 4.5, 0.9, 1.2, '#09C9FF', 0.35);
        addWorldLabel('Process B Shared Heap & Globals', 4.5, 1.9, 1.2, '#6ee7b7');

        const threads = [];
        for (let t = 0; t < 3; t++) {
          const x = 1.8 + t * 2.7;
          threads.push(spawnSphere(0.85, x, 1.0, -1.4, '#5eead4', 0.45));
          addWorldLabel(`Thread ${t} (Stack)`, x, 1.8, -1.4, '#ccfbf1');
        }

        activeUpdateFn = (dt) => {
          simTime += dt;
          pA.position.y = 1.0 + Math.abs(Math.sin(simTime * 3)) * 0.45;
          threads.forEach((th, idx) => {
            th.position.y = 1.0 + Math.abs(Math.sin(simTime * 3.5 + idx)) * 0.45;
          });
          sharedHeap.scaling.y = 1 + Math.sin(simTime * 5) * 0.08;
        };
      }
    },
    {
      id: 'concurrent_vs_parallel',
      cat: '3. Threads & Processes',
      title: 'Concurrent vs. Parallel Execution',
      sub: 'Time-sliced interleaving on 1 core vs. true simultaneous execution on N cores',
      controls: [],
      theory: `
            <p><strong class="text-amber-300">Concurrency (Dealing with many things at once):</strong> Multiple tasks make progress over overlapping time intervals via OS <strong>context switching / time-slicing</strong>, even on a single CPU core.</p>
            <p><strong class="text-emerald-300">Parallelism (Doing many things at once):</strong> Multiple tasks literally execute at the exact same physical instant on separate hardware execution units.</p>
            <div class="bg-neutral-800/80 p-2.5 border border-neutral-700 text-sm">
                <strong>Key Takeaway:</strong> You can have concurrency without parallelism (1 core, 2 threads), and parallelism without concurrency (SIMD vector instructions).
            </div>
          `,
      filename: 'concurrent_vs_parallel.cpp',
      code: `#include <thread>
#include <chrono>

// Concurrency: OS scheduler interleaves Task A and Task B on available cores.
// Parallelism: If std::thread::hardware_concurrency() >= 2, both run simultaneously.
void taskA() {
  for (int i = 0; i < 5; ++i)
      std::this_thread::sleep_for(std::chrono::milliseconds(10));
}

void taskB() {
  for (int i = 0; i < 5; ++i)
      std::this_thread::sleep_for(std::chrono::milliseconds(10));
}

int main() {
  std::thread t1(taskA);
  std::thread t2(taskB);
  t1.join();
  t2.join();
}`,
      setup() {
        addWorldLabel('Concurrency: 1 Core Time-Slicing Task A & B', -5.5, 4.2, -1.5, '#fbbf24');
        addWorldLabel('Parallelism: 2 Cores Running A & B Simultaneously', 5.5, 4.2, 1.5, '#00d1bf');

        const singleCore = spawnBox(2.4, 1.2, 1.6, -5.5, 1.0, -1.5, '#f59e0b', 0.35);
        const coreA = spawnBox(2.0, 1.2, 1.5, 3.8, 1.0, 1.5, '#5eead4', 0.35);
        const coreB = spawnBox(2.0, 1.2, 1.5, 7.2, 1.0, 1.5, '#f43f5e', 0.35);

        const tag1 = addWorldLabel('Running: Task A', -5.5, 2.3, -1.5, '#99f6e4');
        addWorldLabel('Core 0: Task A', 3.8, 2.3, 1.5, '#99f6e4');
        addWorldLabel('Core 1: Task B', 7.2, 2.3, 1.5, '#fda4af');

        let lastSlice = -1;
        activeUpdateFn = (dt) => {
          simTime += dt;
          const slice = Math.floor(simTime * 1.8) % 2;
          if (slice !== lastSlice) {
            lastSlice = slice;
            singleCore.material = getMat(slice === 0 ? '#5eead4' : '#f43f5e', 0.45);
            tag1.el.textContent = slice === 0 ? 'Context: Task A' : 'Context: Task B';
            tag1.el.style.color = slice === 0 ? '#99f6e4' : '#fda4af';
          }
          coreA.scaling.y = 1 + Math.sin(simTime * 6) * 0.14;
          coreB.scaling.y = 1 + Math.cos(simTime * 6) * 0.14;
        };
      }
    },
    {
      id: 'thread_lifecycle',
      cat: '3. Threads & Processes',
      title: 'Thread Lifecycle: join(), detach(), & std::jthread',
      sub: 'Spawning, running, blocking, joining vs. daemon detachment',
      controls: [
        { id: 'joinMode', label: 'Mode', type: 'select', options: ['join() (Synchronized Wait)', 'detach() (Background Daemon)', 'Forgot join/detach (std::terminate!)'], val: 'join() (Synchronized Wait)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">join():</strong> Blocks the parent thread until the child thread finishes execution and reclaims its OS resources.</li>
                <li><strong class="text-emerald-300">detach():</strong> Severs the handle between parent and child, turning the child into an independent background daemon thread. <em>Danger:</em> Detached threads must never hold dangling references to parent stack variables!</li>
                <li><strong class="text-rose-300">Unjoined Destructor Hazard:</strong> In C++11/17, if a <span class="mono">std::thread</span> is still <code>joinable()</code> when destroyed, its destructor calls <strong><span class="mono">std::terminate()</span></strong> and crashes the program!</li>
                <li><strong class="text-amber-300">C++20 std::jthread:</strong> Automatically requests stop and calls <span class="mono">join()</span> in its destructor (RAII).</li>
            </ul>
          `,
      filename: 'thread_lifecycle.cpp',
      code: `#include <thread>
#include <iostream>

void worker() {
  std::cout << "Child thread executing...\\n";
}

int main() {
  // 1. Safe join(): parent waits at synchronization point
  std::thread t1(worker);
  if (t1.joinable()) t1.join();

  // 2. detach(): runs independently (do NOT capture local stack refs!)
  std::thread t2(worker);
  t2.detach();

  // 3. C++20 std::jthread: automatically joins on scope exit (RAII)
  std::jthread t3(worker);
  return 0;
}`,
      setup() {
        const mode = simParams.joinMode || 'join() (Synchronized Wait)';
        addWorldLabel(mode, 0, 4.5, 0, '#5eead4');

        const mainOrb = spawnSphere(1.1, -6.5, 1.2, -1.2, '#14b8a6', 0.4);
        const childOrb = spawnSphere(0.95, -6.5, 1.2, 1.5, '#09C9FF', 0.4);
        const barrier = spawnBox(0.25, 2.5, 4.5, 4.5, 1.3, 0, '#FFC904', 0.4);

        addWorldLabel('Main Thread', -6.5, 2.3, -1.2, '#5eead4');
        addWorldLabel('Child Thread', -6.5, 2.3, 1.5, '#6ee7b7');
        addWorldLabel('Scope End / join()', 4.5, 3.0, 0, '#fde047');

        activeUpdateFn = (dt) => {
          simTime += dt * 0.55;
          const t = simTime % 1.0;

          if (mode.startsWith('join()')) {
            // Main reaches barrier at t=0.4 and waits until child reaches t=0.75
            const mainX = t < 0.4 ? -6.5 + (t / 0.4) * 10.6 : (t < 0.75 ? 4.1 : 4.5 + ((t - 0.75) / 0.25) * 4.5);
            const childX = t < 0.75 ? -6.5 + (t / 0.75) * 11.0 : 4.5;
            mainOrb.position.x = mainX;
            childOrb.position.x = childX;
            childOrb.setEnabled(t <= 0.76);
            mainOrb.material = getMat(t >= 0.4 && t < 0.75 ? '#f59e0b' : '#14b8a6', 0.45);
          } else if (mode.startsWith('detach()')) {
            // Main crosses scope early; child keeps running independently
            mainOrb.position.x = -6.5 + Math.min(1, t * 2.2) * 15.5;
            childOrb.position.x = -6.5 + t * 15.5;
            childOrb.setEnabled(true);
          } else {
            // Main hits scope while child still running -> Crash flash!
            mainOrb.position.x = -6.5 + Math.min(1, t * 2.2) * 11.0;
            childOrb.position.x = -6.5 + t * 8.0;
            const crashed = t > 0.45;
            mainOrb.material = getMat(crashed ? '#ef4444' : '#14b8a6', 0.6);
            barrier.material = getMat(crashed ? '#ef4444' : '#FFC904', 0.6);
          }
        };
      }
    },
    {
      id: 'data_races_atomics',
      cat: '4. Synchronization & Hazards',
      title: 'Data Races, Race Conditions & std::atomic',
      sub: 'Unsynchronized read-modify-write vs. hardware lock-free atomics',
      controls: [
        { id: 'syncMode', label: 'Protection', type: 'select', options: ['Data Race (Lost Updates!)', 'std::atomic (Hardware CAS)'], val: 'Data Race (Lost Updates!)' }
      ],
      theory: `
            <div class="space-y-2">
                <p><strong class="text-rose-300">Data Race (Undefined Behavior in C++):</strong> Occurs when two or more threads concurrently access the <em>same memory location</em> without synchronization, and at least one access is a write.</p>
                <p><strong class="text-amber-300">Race Condition vs. Data Race:</strong> A <em>race condition</em> is a broader semantic flaw where program correctness depends on unpredictable timing/interleaving (even if individual operations use mutexes!). A <em>data race</em> is specifically unsynchronized concurrent memory access.</p>
                <p><strong class="text-emerald-300">std::atomic&lt;T&gt;:</strong> Guarantees indivisible read-modify-write operations (via CPU <span class="mono">LOCK XADD</span> / <span class="mono">CMPXCHG</span>) and enforces memory ordering.</p>
            </div>
          `,
      filename: 'data_race_vs_atomic.cpp',
      code: `#include <thread>
#include <atomic>
#include <iostream>

int unsafeCounter = 0;              // DATA RACE: Undefined Behavior!
std::atomic<int> safeCounter{0};    // LOCK-FREE ATOMIC: Guaranteed 200,000

void incrementBoth() {
  for (int i = 0; i < 100000; ++i) {
      unsafeCounter++; // Non-atomic Read -> Add -> Write can interleave!
      safeCounter.fetch_add(1, std::memory_order_relaxed);
  }
}

int main() {
  std::thread t1(incrementBoth), t2(incrementBoth);
  t1.join(); t2.join();
  std::cout << "Unsafe: " << unsafeCounter << " | Atomic: " << safeCounter << "\\n";
}`,
      setup() {
        const isAtomic = (simParams.syncMode || '').startsWith('std::atomic');
        addWorldLabel(isAtomic ? 'Hardware Atomic CAS (No Lost Updates)' : 'Unsynchronized Read-Modify-Write (Lost Updates!)', 0, 4.6, 0, isAtomic ? '#00d1bf' : '#FF265F');

        const reg = spawnBox(3.2, 1.4, 2.2, 0, 1.0, 1.8, '#f59e0b', 0.35);
        const regLbl = addWorldLabel('Counter = 0 (Expected: 20)', 0, 2.3, 1.8, '#fde047');

        const t1 = spawnSphere(1.0, -4.5, 1.1, -1.5, '#5eead4', 0.45);
        const t2 = spawnSphere(1.0, 4.5, 1.1, -1.5, '#a855f7', 0.45);
        addWorldLabel('Thread 1 (+1)', -4.5, 2.0, -1.5, '#99f6e4');
        addWorldLabel('Thread 2 (+1)', 4.5, 2.0, -1.5, '#e9d5ff');

        let actual = 0, expected = 0, step = 0;
        activeUpdateFn = (dt) => {
          simTime += dt;
          if (simTime > 0.75) {
            simTime = 0;
            step++;
            if (step > 10) { step = 1; actual = 0; expected = 0; }
            expected += 2;
            if (isAtomic) {
              actual += 2;
              sfx.success();
            } else {
              // Every alternate step collides and loses +1!
              actual += (step % 2 === 0) ? 1 : 2;
              if (step % 2 === 0) sfx.hazard();
            }
            regLbl.el.textContent = `Counter = ${actual} (Expected: ${expected})`;
            regLbl.el.style.color = actual === expected ? '#00d1bf' : '#FF265F';
          }
          const pulse = Math.sin(simTime * Math.PI / 0.75);
          t1.position.z = -1.5 + pulse * 2.1;
          t2.position.z = -1.5 + (isAtomic ? Math.max(0, Math.sin((simTime - 0.15) * Math.PI / 0.75)) : pulse) * 2.1;
          reg.scaling.y = 1 + pulse * 0.18;
        };
      }
    },
    {
      id: 'mutex_variants',
      cat: '4. Synchronization & Hazards',
      title: 'Mutexes: std::mutex, recursive, shared & try_lock',
      sub: 'Mutual exclusion primitives, reader-writer locks, and non-blocking attempts',
      controls: [
        { id: 'mutexType', label: 'Primitive', type: 'select', options: ['std::mutex (Exclusive)', 'std::shared_mutex (Readers-Writer)', 'std::recursive_mutex (Re-entrant)', 'try_lock() (Non-Blocking)'], val: 'std::mutex (Exclusive)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">std::mutex:</strong> Strict mutual exclusion—only <strong>1 thread</strong> enters the critical section at a time; others block in the OS wait queue.</li>
                <li><strong class="text-emerald-300">std::shared_mutex (Readers-Writer Lock):</strong> Allows <strong>multiple concurrent readers</strong> (<span class="mono">std::shared_lock</span>) simultaneously, OR <strong>1 exclusive writer</strong> (<span class="mono">std::unique_lock</span>).</li>
                <li><strong class="text-purple-300">std::recursive_mutex:</strong> Allows the <em>same owning thread</em> to lock the mutex multiple times without self-deadlocking (must unlock an equal number of times).</li>
                <li><strong class="text-amber-300">try_lock():</strong> Attempts to acquire the lock immediately without blocking; returns <span class="mono">false</span> if busy so the thread can do alternative work.</li>
            </ul>
          `,
      filename: 'mutex_variants.cpp',
      code: `#include <mutex>
#include <shared_mutex>

std::shared_mutex rwMutex;
int sharedTable = 0;

// Many threads can read simultaneously:
int readData() {
  std::shared_lock<std::shared_mutex> lock(rwMutex);
  return sharedTable;
}

// Exclusive access required for writing:
void writeData(int val) {
  std::unique_lock<std::shared_mutex> lock(rwMutex);
  sharedTable = val;
}

// Non-blocking lock attempt:
std::mutex mtx;
void tryWork() {
  if (mtx.try_lock()) {
      // Acquired!
      mtx.unlock();
  } else {
      // Busy -> do fallback work without stalling!
  }
}`,
      setup() {
        const mType = simParams.mutexType || 'std::mutex (Exclusive)';
        addWorldLabel(mType, 0, 4.6, 0, '#5eead4');

        const csZone = spawnBox(10.5, 0.35, 3.6, 0, 0.2, 1.5, '#09C9FF', 0.25, 0.85);
        const gate = spawnBox(10.5, 1.6, 0.25, 0, 0.9, -0.3, '#f43f5e', 0.4, 0.7);
        addWorldLabel('Critical Section', 0, 2.2, 1.5, '#6ee7b7');

        const threads = [];
        for (let i = 0; i < 4; i++) {
          const x = -4.5 + i * 3.0;
          const isWriter = i === 3;
          threads.push({
            mesh: spawnSphere(0.85, x, 0.9, -2.5, isWriter ? '#f43f5e' : '#5eead4', 0.45),
            baseX: x,
            isWriter
          });
          addWorldLabel(mType.includes('shared') ? (isWriter ? 'Writer' : `Reader ${i + 1}`) : `Thread ${i + 1}`, x, 1.7, -2.5, isWriter ? '#fda4af' : '#ccfbf1');
        }

        activeUpdateFn = (dt) => {
          simTime += dt;
          const phase = Math.floor(simTime * 0.7) % 4;
          if (mType.includes('shared')) {
            // Phase 0..1: 3 readers inside together; Phase 2..3: 1 writer inside alone
            const readersIn = phase < 2;
            gate.material = getMat(readersIn ? '#09C9FF' : '#f43f5e', 0.4, 0.65);
            threads.forEach((t, idx) => {
              if (!t.isWriter) {
                t.mesh.position.z = readersIn ? 1.5 : -2.5;
              } else {
                t.mesh.position.z = !readersIn ? 1.5 : -2.5;
              }
            });
          } else if (mType.includes('try_lock')) {
            // Thread 0 holds lock; Thread 1 tries, fails, and bounces sideways to fallback work
            threads[0].mesh.position.z = 1.5;
            const bounce = Math.sin(simTime * 3);
            threads[1].mesh.position.z = -1.2 + Math.abs(bounce) * 0.6;
            threads[1].mesh.position.x = threads[1].baseX + bounce * 1.4;
          } else {
            // Exclusive / Recursive: one thread enters at a time
            threads.forEach((t, idx) => {
              t.mesh.position.z = (idx === phase) ? 1.5 : -2.5;
            });
          }
          csZone.scaling.y = 1 + Math.sin(simTime * 5) * 0.1;
        };
      }
    },
    {
      id: 'scoped_abandoned_locks',
      cat: '4. Synchronization & Hazards',
      title: 'RAII Scoped Locks & Abandoned Locks',
      sub: 'std::lock_guard, std::scoped_lock, exceptions, and thread termination hazards',
      controls: [
        { id: 'lockStyle', label: 'Scenario', type: 'select', options: ['Raw lock()/unlock() + Exception -> Abandoned!', 'RAII std::scoped_lock (Exception-Safe)'], val: 'Raw lock()/unlock() + Exception -> Abandoned!' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-rose-300">Abandoned Lock (Abnormal Thread Termination):</strong> If a thread acquires a raw mutex and exits early via an <strong>uncaught exception</strong>, early <span class="mono">return</span>, or <span class="mono">pthread_cancel()</span> without unlocking, the mutex stays locked forever—freezing all waiting threads!</li>
                <li><strong class="text-emerald-300">RAII Lock Wrappers:</strong> <span class="mono">std::lock_guard</span>, <span class="mono">std::unique_lock</span>, and <span class="mono">std::scoped_lock</span> acquire the lock in their constructor and <strong>guarantee unlock in their destructor</strong> during stack unwinding.</li>
                <li><strong class="text-emerald-300">C++17 std::scoped_lock:</strong> Acquires <em>multiple</em> mutexes simultaneously using a deadlock-avoidance algorithm (e.g.: <span class="mono">std::lock</span>).</li>
            </ul>
          `,
      filename: 'scoped_lock_raii.cpp',
      code: `#include <mutex>
#include <stdexcept>

std::mutex m1, m2;

// BAD: If doRiskyWork() throws, m1 is ABANDONED forever!
void unsafeFunction() {
        m1.lock();
        // throw std::runtime_error("Crash!"); -> m1.unlock() never runs!
        m1.unlock();
}

// GOOD (C++17): RAII unlocks both m1 & m2 even if an exception is thrown,
// AND prevents deadlock when locking multiple mutexes!
void safeFunction() {
  std::scoped_lock lock(m1, m2);
  // Critical section safely protected across normal return OR exception
}`,
      setup() {
        const isSafe = (simParams.lockStyle || '').startsWith('RAII');
        addWorldLabel(isSafe ? 'RAII Stack Unwinding Unlocks Mutex Cleanly' : 'Exception Thrown Before unlock() -> Lock Abandoned Forever!', 0, 4.6, 0, isSafe ? '#00d1bf' : '#FF265F');

        const lockCube = spawnBox(2.0, 2.0, 2.0, 0, 1.3, 0, '#f59e0b', 0.4);
        const lockLbl = addWorldLabel('MUTEX: UNLOCKED', 0, 2.8, 0, '#fde047');

        const t1 = spawnSphere(0.95, -5.0, 1.2, -1.0, '#5eead4', 0.45);
        const t2 = spawnSphere(0.95, -5.0, 1.2, 1.2, '#a855f7', 0.45);
        addWorldLabel('Thread A (Throws!)', -5.0, 2.1, -1.0, '#99f6e4');
        addWorldLabel('Thread B (Waiting)', -5.0, 2.1, 1.2, '#e9d5ff');

        activeUpdateFn = (dt) => {
          simTime += dt * 0.5;
          const t = simTime % 1.0;

          if (t < 0.35) {
            t1.position.x = -5.0 + (t / 0.35) * 4.2;
            t1.setEnabled(true);
            lockCube.material = getMat('#f59e0b', 0.4);
            lockLbl.el.textContent = 'MUTEX: LOCKED BY A';
          } else if (t < 0.65) {
            // Thread A throws exception & terminates!
            t1.setEnabled(false);
            if (isSafe) {
              lockCube.material = getMat('#09C9FF', 0.45);
              lockLbl.el.textContent = 'RAII UNLOCKED -> B ENTERS!';
              lockLbl.el.style.color = '#00d1bf';
              t2.position.x = -5.0 + ((t - 0.35) / 0.3) * 4.5;
            } else {
              lockCube.material = getMat('#ef4444', 0.6);
              lockLbl.el.textContent = 'ABANDONED LOCK -> B FROZEN!';
              lockLbl.el.style.color = '#FF265F';
              t2.position.x = -2.2;
            }
          } else {
            t2.position.x = isSafe ? 2.5 : -2.2;
          }
        };
      }
    },
    {
      id: 'deadlock_starvation_livelock',
      cat: '4. Synchronization & Hazards',
      title: 'Deadlock, Livelock, Starvation & Thread Death',
      sub: 'Coffman conditions, polite livelock loops, priority starvation, and owner death',
      controls: [
        { id: 'livenessMode', label: 'Hazard', type: 'select', options: ['Deadlock (Circular Wait)', 'Livelock (Polite Yield Loop)', 'Thread Starvation (Low Priority)', 'Deadlock via Thread Death'], val: 'Deadlock (Circular Wait)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-rose-300">Deadlock (4 Coffman Conditions):</strong> (1) Mutual Exclusion, (2) Hold & Wait, (3) No Preemption, (4) <strong>Circular Wait</strong> (T1 holds A & wants B; T2 holds B & wants A). Prevented by <strong>lock ordering</strong> or <span class="mono">std::scoped_lock</span>.</li>
                <li><strong class="text-amber-300">Livelock:</strong> Threads are <em>not</em> blocked, yet make zero progress because they continuously change state in response to each other (e.g.: two threads repeatedly releasing and retrying locks at the same cadence).</li>
                <li><strong class="text-purple-300">Thread Starvation:</strong> A runnable thread is perpetually denied CPU, lock access <strong>or shared resources in order to accomplish its work</strong>, because higher-priority or greedy threads monopolize resources.</li>
                <li><strong class="text-emerald-300">Deadlock due to Thread Death:</strong> A worker thread crashes/exits before signaling a <span class="mono">std::promise</span>, barrier, or mutex, leaving dependent threads waiting forever.</li>
            </ul>
          `,
      filename: 'deadlock_fix.cpp',
      code: `#include <mutex>
#include <thread>

std::mutex mutexA, mutexB;

// DEADLOCK RISK: Opposite lock acquisition order!
// Thread 1: lock(A) -> lock(B)
// Thread 2: lock(B) -> lock(A)

// FIX 1: Enforce strict global lock hierarchy (always lock A before B)
// FIX 2: Use C++17 std::scoped_lock(mutexA, mutexB)
void deadlockFreeWorker() {
  std::scoped_lock guard(mutexA, mutexB);
  // Safe: deadlock-avoidance algorithm acquires both atomically
}`,
      setup() {
        const mode = simParams.livenessMode || 'Deadlock (Circular Wait)';
        addWorldLabel(mode, 0, 4.6, 0, '#FF265F');

        if (mode.startsWith('Deadlock (')) {
          const mA = spawnBox(1.6, 1.6, 1.6, 0, 1.0, -2.2, '#f59e0b', 0.4);
          const mB = spawnBox(1.6, 1.6, 1.6, 0, 1.0, 2.2, '#f59e0b', 0.4);
          addWorldLabel('Mutex A (Held by T1)', 0, 2.3, -2.2, '#fde047');
          addWorldLabel('Mutex B (Held by T2)', 0, 2.3, 2.2, '#fde047');

          const t1 = spawnSphere(1.0, -3.5, 1.0, -2.2, '#5eead4', 0.45);
          const t2 = spawnSphere(1.0, 3.5, 1.0, 2.2, '#a855f7', 0.45);
          addWorldLabel('T1 wants B ->', -3.5, 1.9, -2.2, '#99f6e4');
          addWorldLabel('<- T2 wants A', 3.5, 1.9, 2.2, '#e9d5ff');

          activeUpdateFn = (dt) => {
            simTime += dt;
            const jitter = Math.sin(simTime * 14) * 0.08;
            t1.position.z = -0.7 + jitter;
            t2.position.z = 0.7 - jitter;
            mA.material = getMat('#ef4444', 0.5);
            mB.material = getMat('#ef4444', 0.5);
          };
        } else if (mode.startsWith('Livelock')) {
          const t1 = spawnSphere(1.0, -1.5, 1.0, 0, '#5eead4', 0.45);
          const t2 = spawnSphere(1.0, 1.5, 1.0, 0, '#f43f5e', 0.45);
          addWorldLabel('Both Threads Constantly Yielding (0% Progress)', 0, 2.5, 0, '#fde047');
          activeUpdateFn = (dt) => {
            simTime += dt;
            const sway = Math.sin(simTime * 4.5) * 2.2;
            t1.position.z = sway;
            t2.position.z = sway;
          };
        } else if (mode.includes('Starvation')) {
          const res = spawnBox(2.2, 1.4, 2.2, 3.5, 0.9, 0, '#09C9FF', 0.4);
          addWorldLabel('Shared CPU / Lock', 3.5, 2.1, 0, '#6ee7b7');
          const hi1 = spawnSphere(1.0, -3.0, 1.0, -1.5, '#f43f5e', 0.45);
          const hi2 = spawnSphere(1.0, -3.0, 1.0, 0.0, '#f59e0b', 0.45);
          const lo = spawnSphere(0.85, -6.5, 0.9, 2.2, '#737373', 0.25);
          addWorldLabel('High-Priority T1 & T2', -3.0, 2.1, -0.8, '#fda4af');
          addWorldLabel('Starved Low-Priority T3', -6.5, 1.8, 2.2, '#a3a3a3');
          activeUpdateFn = (dt) => {
            simTime += dt;
            const turn = Math.floor(simTime * 1.5) % 2;
            hi1.position.x = turn === 0 ? 1.5 : -3.0;
            hi2.position.x = turn === 1 ? 1.5 : -3.0;
            lo.position.x = -6.5 + Math.sin(simTime * 6) * 0.1;
          };
        } else {
          const worker = spawnSphere(0.95, -4.0, 1.0, -1.5, '#5eead4', 0.45);
          const waiter = spawnSphere(1.05, 3.5, 1.0, 1.5, '#a855f7', 0.45);
          addWorldLabel('Producer Thread (Crashes!)', -4.0, 2.0, -1.5, '#99f6e4');
          addWorldLabel('Consumer Blocked Forever on Future/Signal', 3.5, 2.1, 1.5, '#e9d5ff');
          activeUpdateFn = (dt) => {
            simTime += dt * 0.6;
            const t = simTime % 1.0;
            worker.setEnabled(t < 0.45);
            waiter.material = getMat(t >= 0.45 ? '#ef4444' : '#a855f7', 0.5);
          };
        }
      }
    },
    {
      id: 'monitors_condvars',
      cat: '5. High-Level Sync & Tasking',
      title: 'Monitors & Condition Variables',
      sub: 'Mutual exclusion + condition queues (wait, notify_one, notify_all)',
      controls: [],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">Monitor Pattern:</strong> A high-level synchronization construct encapsulating shared state, a mutex (mutual exclusion), and one or more condition variables so threads can safely wait until a predicate becomes true.</li>
                <li><strong class="text-emerald-300">std::condition_variable:</strong> Atomically unlocks the <span class="mono">std::unique_lock</span> and puts the thread to sleep until <span class="mono">notify_one()</span> or <span class="mono">notify_all()</span> wakes it (then re-acquires the lock).</li>
                <li><strong class="text-amber-300">Spurious Wakeups:</strong> Always wait with a <strong>predicate loop</strong> (<span class="mono">cv.wait(lock, []{ return ready; })</span>) rather than an <span class="mono">if</span> statement!</li>
            </ul>`,
      filename: 'monitor_condvar.cpp',
      code: `#include <mutex>
#include <condition_variable>
#include <queue>

template <typename T>
class BoundedBufferMonitor {
  std::mutex mtx_;
  std::condition_variable notEmpty_;
  std::queue<T> queue_;
  public:
    void push(T item) {
      {
          std::lock_guard<std::mutex> lock(mtx_);
          queue_.push(std::move(item));
      }
      notEmpty_.notify_one(); // Wake one sleeping consumer
    }

    T pop() {
      std::unique_lock<std::mutex> lock(mtx_);
      // Predicate loop protects against spurious wakeups!
      notEmpty_.wait(lock, [this]() { return !queue_.empty(); });
      T val = std::move(queue_.front());
      queue_.pop();
      return val;
    }
};`,
      setup() {
        addWorldLabel('Monitor: Mutex + Shared Queue + Condition Variable Sleep Queue', 0, 4.6, 0, '#5eead4');
        const monitorBox = spawnBox(6.5, 0.35, 5.0, 0, 0.2, 0, '#202020', 0.25);
        const queueSlot = spawnBox(2.2, 1.1, 1.6, 0, 0.9, -1.2, '#3f3f46', 0.25);
        const itemOrb = spawnSphere(0.75, -5.5, 1.0, -1.2, '#FFC904', 0.55);
        const consumer = spawnSphere(1.0, 1.8, 1.0, 1.3, '#737373', 0.3);

        addWorldLabel('Producer', -5.5, 2.0, -1.2, '#fde047');
        addWorldLabel('Shared Queue', 0, 1.9, -1.2, '#d4d4d4');
        const cLbl = addWorldLabel('Consumer: Sleeping on CV', 1.8, 2.1, 1.3, '#a3a3a3');

        activeUpdateFn = (dt) => {
          simTime += dt * 0.55;
          const t = simTime % 1.0;
          if (t < 0.45) {
            // Producer pushes item into monitor
            itemOrb.setEnabled(true);
            itemOrb.position.x = -5.5 + (t / 0.45) * 5.5;
            consumer.material = getMat('#737373', 0.25);
            cLbl.el.textContent = 'Consumer: wait(lock, pred)';
          } else if (t < 0.8) {
            // notify_one() wakes consumer!
            itemOrb.position.x = 0;
            consumer.material = getMat('#09C9FF', 0.55);
            consumer.position.z = 1.3 - ((t - 0.45) / 0.35) * 2.2;
            cLbl.el.textContent = 'notify_one() -> Woke Up & Consumed!';
            cLbl.el.style.color = '#00d1bf';
          } else {
            itemOrb.setEnabled(false);
            consumer.position.z = 1.3;
            cLbl.el.style.color = '#a3a3a3';
          }
        };
      }
    },
    {
      id: 'semaphores_barriers',
      cat: '5. High-Level Sync & Tasking',
      title: 'Semaphores & Barriers (C++20)',
      sub: 'Counting permit throttling vs. phase-based thread synchronization',
      controls: [
        { id: 'syncPrimitive', label: 'Primitive', type: 'select', options: ['Counting Semaphore (Max 2 Permits)', 'std::barrier (Phase Rendezvous)'], val: 'Counting Semaphore (Max 2 Permits)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">Counting Semaphore (<span class="mono">std::counting_semaphore</span>):</strong> Maintains an internal counter of available resource permits. <span class="mono">acquire()</span> decrements (blocks if 0); <span class="mono">release()</span> increments and wakes a waiter. Unlike a mutex, semaphores have <em>no thread ownership</em>.</li>
                <li><strong class="text-emerald-300">Barrier (<span class="mono">std::barrier</span> / <span class="mono">std::latch</span>):</strong> Forces a group of <span class="mono">N</span> threads to wait at a synchronization point until <em>all</em> <span class="mono">N</span> arrive before any can proceed to the next phase. (<span class="mono">latch</span> is single-use; <span class="mono">barrier</span> is reusable across phases).</li>
            </ul>
          `,
      filename: 'semaphore_and_barrier.cpp',
      code: `#include <semaphore>
#include <barrier>
#include <thread>
#include <vector>

// 1. Counting Semaphore: limit concurrent DB connections to 2
std::counting_semaphore<2> dbPool(2);

void queryDatabase() {
  dbPool.acquire(); // Blocks if 2 threads are already inside
  // ... execute query ...
  dbPool.release(); // Returns permit
}

// 2. Reusable Phase Barrier for 4 worker threads
std::barrier syncPoint(4, []() noexcept {
  // Optional completion step executed once per phase
});

void phasedSimulation() {
  // Phase 1 work...
  syncPoint.arrive_and_wait(); // All 4 threads must reach here!
  // Phase 2 work...
}`,
      setup() {
        const isSem = (simParams.syncPrimitive || '').startsWith('Counting');
        if (isSem) {
          addWorldLabel('Counting Semaphore (2 Permits shared by 4 Threads)', 0, 4.6, 0, '#5eead4');
          spawnBox(10.0, 0.35, 3, -1, 0.2, 1.42, '#181818', 0.3);
          addWorldLabel('Resource Pool (Capacity = 2)', 2.5, 2.3, 0, '#00d1bf');
          const threads = [];
          for (let i = 0; i < 4; i++) {
            const z = -2.2 + i * 1.45;
            threads.push(spawnSphere(0.85, -4.5, 0.9, z, '#5eead4', 0.4));
          }
          activeUpdateFn = (dt) => {
            simTime += dt;
            const batch = Math.floor(simTime * 0.6) % 2;
            threads.forEach((th, idx) => {
              const active = (batch === 0 && idx < 2) || (batch === 1 && idx >= 2);
              th.position.x = active ? 2.5 : -4.5;
              th.material = getMat(active ? '#09C9FF' : '#f59e0b', 0.45);
            });
          };
        } else {
          addWorldLabel('std::barrier — Fast Threads Wait for Slowest Thread', 0, 4.6, 0, '#fde047');
          const wall = spawnBox(0.3, 2.4, 7.2, 2.0, 1.2, 0, '#FFC904', 0.45);
          const speeds = [1.5, 1.1, 0.75, 1.35];
          const orbs = speeds.map((sp, i) => {
            const z = -2.4 + i * 1.6;
            addWorldLabel(`T${i} (speed ${sp}x)`, -6.0, 1.8, z, '#ccfbf1');
            return { mesh: spawnSphere(0.85, -6.0, 0.9, z, '#5eead4', 0.4), sp };
          });
          activeUpdateFn = (dt) => {
            simTime += dt * 0.45;
            const cycle = simTime % 1.4;
            orbs.forEach(o => {
              if (cycle < 1.0) {
                const rawX = -6.0 + cycle * 9.5 * o.sp;
                o.mesh.position.x = Math.min(1.5, rawX);
                o.mesh.material = getMat(rawX >= 1.5 ? '#f59e0b' : '#5eead4', 0.45);
              } else {
                // All arrived -> barrier opens!
                o.mesh.position.x = 1.5 + ((cycle - 1.0) / 0.4) * 6.0;
                o.mesh.material = getMat('#09C9FF', 0.5);
              }
            });
            wall.material = getMat(cycle >= 1.0 ? '#09C9FF' : '#FFC904', 0.5);
          };
        }
      }
    },
    {
      id: 'futures_threadpools',
      cat: '5. High-Level Sync & Tasking',
      title: 'Futures, Promises & Thread Pools',
      sub: 'Asynchronous task results (std::async / std::future) & worker queues',
      controls: [],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">Future & Promise Channel:</strong> A <span class="mono">std::promise&lt;T&gt;</span> writes an asynchronous result (or exception) once; the paired <span class="mono">std::future&lt;T&gt;</span> blocks on <span class="mono">.get()</span> until the value is ready.</li>
                <li><strong class="text-amber-300">std::async Launch Policies:</strong> <span class="mono">std::launch::async</span> spawns a new thread immediately; <span class="mono">std::launch::deferred</span> evaluates lazily when <span class="mono">.get()</span> is called.</li>
                <li><strong class="text-emerald-300">Thread Pool:</strong> Pre-spawns a fixed pool of <span class="mono">N</span> worker threads pulling tasks from a thread-safe queue—amortizing OS thread creation/teardown overhead across thousands of fine tasks.</li>
            </ul>
          `,
      filename: 'futures_and_pool.cpp',
      code: `#include <future>
#include <iostream>

int computeHeavyTask(int x) {
  return x * x;
}

int main() {
  // Launch asynchronous task returning a std::future<int>
  std::future<int> fut = std::async(std::launch::async, computeHeavyTask, 12);

  // Caller continues doing other work concurrently...
  std::cout << "Doing main thread work while task computes...\\n";

  // Block only when result is actually needed:
  int result = fut.get(); // Returns 144
  std::cout << "Future resolved: " << result << "\\n";
}`,
      setup() {
        addWorldLabel('Thread Pool: Task Queue -> Fixed Worker Pool -> Futures', 0, 4.6, 0, '#5eead4');
        spawnBox(3.2, 1.2, 4.5, -5.5, 0.8, 0, '#202020', 0.3);
        addWorldLabel('Task Queue', -5.5, 2.0, 0, '#fde047');

        const workers = [];
        const jobs = [];
        for (let i = 0; i < 3; i++) {
          const z = -1.6 + i * 1.6;
          workers.push(spawnBox(1.8, 1.0, 1.1, 0, 0.8, z, '#14b8a6', 0.35));
          addWorldLabel(`Pool Worker ${i}`, 0, 1.7, z, '#5eead4');
          jobs.push(spawnSphere(0.65, -5.5, 1.0, z, '#FFC904', 0.55));
        }
        spawnBox(2.8, 1.2, 4.5, 5.5, 0.8, 0, '#064e3b', 0.35);
        addWorldLabel('Resolved std::future<T>', 5.5, 2.0, 0, '#6ee7b7');

        activeUpdateFn = (dt) => {
          simTime += dt * 0.65;
          jobs.forEach((j, idx) => {
            const t = (simTime + idx * 0.33) % 1.0;
            j.position.x = -5.5 + t * 11.0;
            j.material = getMat(t < 0.35 ? '#FFC904' : (t < 0.7 ? '#5eead4' : '#09C9FF'), 0.5);
            workers[idx].scaling.y = (t >= 0.35 && t <= 0.7) ? 1.28 : 1.0;
          });
        };
      }
    },
    {
      id: 'performance_metrics',
      cat: '6. Performance & Scaling',
      title: 'Speedup, Latency, Throughput, Efficiency & Scaling',
      sub: 'Strong vs. Weak Scaling, Amdahl’s Law, Gustafson’s Law, & Loss Sources',
      controls: [
        { id: 'serialFrac', label: 'Serial Fraction (s)', type: 'range', min: 5, max: 60, val: 20 }
      ],
      theory: `
            <div class="space-y-2 text-sm">
                <p><strong class="text-emerald-300">Core Metrics:</strong></p>
                <ul class="list-disc pl-4 space-y-1 text-neutral-300">
                    <li><strong>Latency vs. Throughput:</strong> <em>Latency</em> is time to complete 1 task (seconds); <em>Throughput</em> is tasks completed per unit time (ops/sec).</li>
                    <li><strong>Speedup & Efficiency:</strong> <span class="mono text-amber-300">S(P) = T₁ / Tₚ</span>; <span class="mono text-emerald-300">Efficiency E(P) = S(P) / P</span> (ideal = 1.0 or 100%).</li>
                    <li><strong>Amdahl's Law (Strong Scaling - Fixed Problem Size):</strong> <span class="mono text-rose-300">S(P) = 1 / (s + (1 - s)/P)</span>. As <span class="mono">P → ∞</span>, speedup is strictly capped at <span class="mono">1 / s</span>!</li>
                    <li><strong>Weak Scaling (Gustafson's Law):</strong> Problem size scales proportionally with <span class="mono">P</span> (constant work per core), keeping efficiency high.</li>
                    <li><strong>Sources of Performance Loss:</strong> Serial bottlenecks, thread creation/sync overhead, load imbalance (idle cores), resource contention, and communication latency.</li>
                </ul>
            </div>
          `,
      filename: 'amdahl_scaling.cpp',
      code: `#include <iostream>
#include <iomanip>

// Amdahl's Law: Maximum theoretical speedup for fixed problem size
double amdahlSpeedup(double serialFraction, int processors) {
    return 1.0 / (serialFraction + (1.0 - serialFraction) / processors);
}

int main() {
  double s = 0.20; // 20% non-parallelizable serial code -> Max speedup = 5.0x!
  for (int p : {1, 2, 4, 8, 16, 64, 1024}) {
      double sp = amdahlSpeedup(s, p);
      double eff = (sp / p) * 100.0;
      std::cout << "P=" << p << " | Speedup=" << std::fixed << std::setprecision(2)
                << sp << "x | Efficiency=" << eff << "%\\n";
  }
}`,
      setup() {
        const sPct = simParams.serialFrac || 20;
        const s = sPct / 100.0;
        const maxSp = (1 / s).toFixed(2);
        addWorldLabel(`Amdahl's Law Curve (Serial s = ${sPct}% | Asymptote Cap = ${maxSp}x)`, 0, 5.2, 0, '#5eead4');

        const procCounts = [1, 2, 4, 8, 16, 32, 64];
        procCounts.forEach((p, idx) => {
          const x = -7.5 + idx * 2.5;
          const sp = 1 / (s + (1 - s) / p);
          const h = Math.min(4.8, sp * 0.55);
          spawnBox(1.3, h, 1.3, x, h * 0.5, 0, '#2dd4bf', 0.35);
          addWorldLabel(`P=${p}: ${sp.toFixed(1)}x`, x, h + 0.55, 0, '#99f6e4');
        });

        // Red horizontal asymptote line showing 1/s limit
        const capH = Math.min(4.8, (1 / s) * 0.55);
        spawnBox(18.0, 0.1, 2.0, 0, capH, 0, '#ef4444', 0.6);
        addWorldLabel(`Max Limit 1/s = ${maxSp}x`, 7.2, capH + 0.45, 0, '#fda4af');
      }
    },
    {
      id: 'tradeoffs_granularity',
      cat: '6. Performance & Scaling',
      title: 'Trade-offs, Granularity & Parallelism Bounds',
      sub: 'Fine vs. Coarse granularity, Comm vs. Comp, Fixed/Unlimited/Scalable',
      controls: [
        { id: 'granularity', label: 'Granularity', type: 'select', options: ['Fine-Grained (High Comm Overhead)', 'Coarse-Grained (Low Comm, Risk Imbalance)', 'Balanced Medium-Grained (Optimal)'], val: 'Balanced Medium-Grained (Optimal)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">Granularity (Computation-to-Communication Ratio):</strong>
                    <br>• <em>Fine-Grained:</em> Tiny tasks, high parallelism, but dominated by synchronization & communication overhead.
                    <br>• <em>Coarse-Grained:</em> Large tasks, minimal overhead, but risks idle processors if work is uneven.</li>
                <li><strong class="text-amber-300">Key Trade-Offs:</strong> Communication vs. Computation (recomputing locally vs. sending across network); Memory vs. Parallelism (privatizing buffers avoids locks at higher RAM cost); Overhead vs. Parallelism.</li>
                <li><strong class="text-emerald-300">Parallelism Classification:</strong> <em>Fixed</em> (hardcoded thread count), <em>Unlimited</em> (theoretical PRAM model), vs. <em>Scalable</em> (adapts dynamically to <span class="mono">hardware_concurrency()</span> / MPI rank count).</li>
            </ul>
                    `,
      filename: 'granularity_chunking.cpp',
      code: `#include <thread>
#include <algorithm>

// Scalable parallelism: query hardware rather than hardcoding fixed threads
unsigned int numWorkers = std::max(1u, std::thread::hardware_concurrency());

// Tuning chunk size controls Granularity (Computation vs Overhead trade-off)
constexpr size_t GRAIN_SIZE = 4096; // Coarse enough to amortize scheduling overhead`,
      setup() {
        const g = simParams.granularity || 'Balanced Medium-Grained (Optimal)';
        addWorldLabel(g, 0, 4.6, 0, '#5eead4');
        const count = g.startsWith('Fine') ? 16 : (g.startsWith('Coarse') ? 3 : 6);
        const totalW = 14.0;
        const w = (totalW / count) * 0.72;
        const blocks = [];
        for (let i = 0; i < count; i++) {
          const x = -totalW * 0.5 + (totalW / count) * (i + 0.5);
          blocks.push(spawnBox(w, 1.2, 1.5, x, 0.8, -1.0, '#09C9FF', 0.3));
          if (i < count - 1) {
            spawnBox(0.18, 1.5, 1.8, x + (totalW / count) * 0.5, 0.9, 1.0, '#f43f5e', 0.5);
          }
        }
        addWorldLabel('Green = Useful Compute | Red = Sync/Comm Overhead', 0, 2.4, 0, '#d4d4d4');
        activeUpdateFn = (dt) => {
          simTime += dt;
          blocks.forEach((b, i) => {
            b.scaling.y = 1 + Math.sin(simTime * 4 + i * 0.5) * 0.15;
          });
        };
      }
    },
    {
      id: 'foster_design_decomposition',
      cat: '7. Parallel Design & Mapping',
      title: "Foster's Design Stages, Decompositions & Affinity",
      sub: 'PCAM (Partitioning, Communication, Agglomeration, Mapping), Block/Cyclic & Affinity',
      controls: [
        { id: 'decompMode', label: 'Decomposition / Mapping', type: 'select', options: ['Block Decomposition (Contiguous)', 'Cyclic Decomposition (Round-Robin)', 'Functional Decomposition (Pipeline)', 'Thread Affinity (Core Pinning)'], val: 'Block Decomposition (Contiguous)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">Foster's 4 Parallel Design Stages (PCAM):</strong>
                    <br>1. <strong>Partitioning:</strong> Decompose into fine tasks via <em>Data Domain Decomposition</em> (split data) or <em>Functional Decomposition</em> (split pipeline stages).
                    <br>2. <strong>Communication:</strong> Identify data exchange edges between tasks.
                    <br>3. <strong>Agglomeration:</strong> Combine fine tasks into larger chunks to reduce communication overhead.
                    <br>4. <strong>Mapping:</strong> Assign agglomerated tasks to physical processors/cores to maximize utilization & locality.</li>
                <li><strong class="text-amber-300">Block vs. Cyclic Decomposition:</strong> <em>Block</em> assigns contiguous ranges (great spatial cache locality); <em>Cyclic</em> interleaves indices <span class="mono">i % P</span>, where P is processor # (great load balancing when element work varies, e.g.: triangular matrices).</li>
                <li><strong class="text-emerald-300">Thread Affinity:</strong> Pinning a thread to a specific CPU core (<span class="mono">pthread_setaffinity_np</span>) preserves L1/L2 cache warmth and avoids cross-NUMA migration.</li>
            </ul>
          `,
      filename: 'decomposition_and_affinity.cpp',
      code: `#include <pthread.h>
#include <sched.h>
#include <vector>

// Block Decomposition: contiguous chunks [start, end)
void blockWork(int id, int P, int N) {
  int start = (id * N) / P;
  int end   = ((id + 1) * N) / P;
  for (int i = start; i < end; ++i) { /* High spatial cache locality */ }
}

// Cyclic Decomposition: stride-P round-robin
void cyclicWork(int id, int P, int N) {
  for (int i = id; i < N; i += P) { /* Balances uneven per-index workload */ }
}

// Linux Thread Affinity: pin calling thread to specific physical CPU core
void pinThreadToCore(int coreId) {
  cpu_set_t cpuset;
  CPU_ZERO(&cpuset);
  CPU_SET(coreId, &cpuset);
  pthread_setaffinity_np(pthread_self(), sizeof(cpu_set_t), &cpuset);
}`,
      setup() {
        const mode = simParams.decompMode || 'Block Decomposition (Contiguous)';
        addWorldLabel(mode, 0, 4.6, 0, '#5eead4');
        const palette = ['#5eead4', '#09C9FF', '#f59e0b', '#a855f7'];

        if (mode.startsWith('Block') || mode.startsWith('Cyclic')) {
          const isCyclic = mode.startsWith('Cyclic');
          for (let i = 0; i < 12; i++) {
            const owner = isCyclic ? (i % 4) : Math.floor(i / 3);
            const x = -7.7 + i * 1.4;
            spawnBox(1.1, 1.2, 1.3, x, 0.8, 0, palette[owner], 0.35);
            addWorldLabel(`P${owner}`, x, 1.8, 0, palette[owner]);
          }
        } else if (mode.startsWith('Functional')) {
          const stages = ['1. Fetch/Parse', '2. Transform', '3. Physics', '4. Render'];
          const packet = spawnSphere(0.7, -6.5, 1.1, 0, '#FFC904', 0.6);
          stages.forEach((st, idx) => {
            const x = -6.0 + idx * 4.0;
            spawnBox(2.5, 1.2, 1.8, x, 0.8, 0, palette[idx], 0.35);
            addWorldLabel(st, x, 2.0, 0, '#ffffff');
          });
          activeUpdateFn = (dt) => {
            simTime += dt * 0.65;
            packet.position.x = -6.0 + (simTime % 1.0) * 12.0;
          };
        } else {
          // Thread Affinity pinning
          for (let c = 0; c < 4; c++) {
            const x = -5.4 + c * 3.6;
            spawnBox(2.2, 0.5, 2.2, x, 0.3, 0, '#202020', 0.3);
            const pinned = spawnSphere(1.0, x, 1.1, 0, palette[c], 0.5);
            addWorldLabel(`Pinned T${c} -> Core ${c}`, x, 2.1, 0, palette[c]);
          }
        }
      }
    },
    {
      id: 'mpi_architecture_os',
      cat: '8. Distributed MPI',
      title: 'MPI Architecture: Processes, Linux vs. Windows & SSH',
      sub: 'SPMD vs. MPMD, MPI processes vs. C++ threads, and multi-machine SSH clusters',
      controls: [
        { id: 'mpiExec', label: 'Execution Model', type: 'select', options: ['SPMD (Same Binary, Rank Branching)', 'MPMD (Heterogeneous Binaries)', 'Distributed SSH Cluster (Linux & Windows)'], val: 'SPMD (Same Binary, Rank Branching)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">MPI Processes vs. C++ Threads:</strong> An MPI rank is a <strong>full OS process</strong> with its own isolated virtual address space (no shared variables!). Communication happens exclusively via explicit message passing, allowing seamless scaling across multiple networked machines.</li>
                <li><strong class="text-emerald-300">Linux vs. Windows Process Launching:</strong>
                    <br>• <strong>Linux (OpenMPI / MPICH):</strong> <span class="mono">mpirun</span> spawns local ranks via <span class="mono">fork()</span>/<span class="mono">exec()</span> and launches remote ranks via passwordless <strong>SSH</strong> (<span class="mono">ssh node2 orted ...</span>) using a <span class="mono">--hostfile</span>.
                    <br>• <strong>Windows (MS-MPI):</strong> Uses <span class="mono">mpiexec.exe</span> coordinating with the Windows <strong>SMPD</strong> (Service Manager) or SSH/HPC Pack to call <span class="mono">CreateProcess()</span> on each node.</li>
                <li><strong class="text-amber-300">SPMD vs. MPMD:</strong> <em>SPMD</em> runs the exact same executable on every rank, branching by <span class="mono">if (rank == 0)</span>. <em>MPMD</em> launches different executables in one communicator (<span class="mono">mpirun -np 1 ./master : -np 4 ./worker</span>).</li>
            </ul>
          `,
      filename: 'mpi_spmd_launch.sh',
      code: `# 1. SPMD Launch across 2 Linux machines over passwordless SSH:
# hostfile contents:
#   node1.cluster.edu slots=4
#   node2.cluster.edu slots=4
mpirun --hostfile hostfile -np 8 ./spmd_simulation

# 2. MPMD Launch (Distinct Coordinator + Worker binaries in MPI_COMM_WORLD):
mpirun -np 1 ./coordinator : -np 7 ./physics_worker

# 3. Windows MS-MPI Launch:
# mpiexec -n 4 spmd_simulation.exe`,
      setup() {
        const mode = simParams.mpiExec || 'SPMD (Same Binary, Rank Branching)';
        addWorldLabel(mode, 0, 4.6, 0, '#5eead4');

        if (mode.startsWith('Distributed')) {
          // Machine 1 & Machine 2 linked via SSH
          spawnBox(6.0, 0.35, 5.2, -5.0, 0.2, 0, '#202020', 0.25);
          spawnBox(6.0, 0.35, 5.2, 5.0, 0.2, 0, '#202020', 0.25);
          addWorldLabel('Machine A (192.168.1.10)', -5.0, 2.7, -1.8, '#99f6e4');
          addWorldLabel('Machine B (192.168.1.11)', 5.0, 2.7, -1.8, '#6ee7b7');

          spawnBox(4.0, 0.16, 0.2, 0, 1.2, 0, '#FFC904', 0.55);
          addWorldLabel('SSH Tunnel + TCP/InfiniBand', 0, 1.8, 0, '#fde047');

          [-6.5, -3.5].forEach((x, r) => {
            spawnBox(1.8, 1.1, 1.6, x, 0.9, 0.5, '#2dd4bf', 0.35);
            addWorldLabel(`Rank ${r}`, x, 1.9, 0.5, '#ffffff');
          });
          [3.5, 6.5].forEach((x, idx) => {
            spawnBox(1.8, 1.1, 1.6, x, 0.9, 0.5, '#09C9FF', 0.35);
            addWorldLabel(`Rank ${idx + 2}`, x, 1.9, 0.5, '#ffffff');
          });
        } else {
          const isMPMD = mode.startsWith('MPMD');
          for (let r = 0; r < 4; r++) {
            const x = -5.4 + r * 3.6;
            const isMaster = isMPMD && r === 0;
            spawnBox(2.2, 1.3, 1.8, x, 0.9, 0, isMaster ? '#f43f5e' : '#5eead4', 0.35);
            addWorldLabel(`Rank ${r}: ${isMaster ? 'master.exe' : 'sim.exe'}`, x, 2.1, 0, isMaster ? '#fda4af' : '#ccfbf1');
          }
        }
      }
    },
    {
      id: 'mpi_p2p',
      cat: '8. Distributed MPI',
      title: 'MPI Point-to-Point: Blocking vs. Non-Blocking',
      sub: 'MPI_Send / MPI_Recv vs. MPI_Isend / MPI_Irecv / MPI_Wait & Error Handling',
      controls: [
        { id: 'p2pMode', label: 'Transfer Mode', type: 'select', options: ['Blocking (MPI_Send + MPI_Recv)', 'Non-Blocking (MPI_Isend + Compute + MPI_Wait)'], val: 'Blocking (MPI_Send + MPI_Recv)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-rose-300">Synchronous / Blocking (<span class="mono">MPI_Send</span>, <span class="mono">MPI_Recv</span>):</strong> Caller blocks until the message buffer is safe to reuse (for Send) or data has completely arrived (for Recv). Beware of mutual <span class="mono">MPI_Send</span> deadlocks when buffer sizes exceed eager limits!</li>
                <li><strong class="text-emerald-300">Asynchronous / Non-Blocking (<span class="mono">MPI_Isend</span>, <span class="mono">MPI_Irecv</span>):</strong> Returns an <span class="mono">MPI_Request</span> immediately so the CPU can <strong>overlap communication with computation</strong>, then synchronizes via <span class="mono">MPI_Wait(&req, &status)</span>.</li>
                <li><strong class="text-amber-300">MPI Error Handling:</strong> By default (<span class="mono">MPI_ERRORS_ARE_FATAL</span>), errors abort the job. Setting <span class="mono">MPI_Comm_set_errhandler(comm, MPI_ERRORS_RETURN)</span> lets code inspect return codes (<span class="mono">MPI_SUCCESS</span>) and use <span class="mono">MPI_Error_string()</span>.</li>
            </ul>
          `,
      filename: 'mpi_p2p_nonblocking.cpp',
      code: `#include <mpi.h>

int main(int argc, char** argv) {
  MPI_Init(&argc, &argv);
  // Optional: return error codes instead of immediate abort
  MPI_Comm_set_errhandler(MPI_COMM_WORLD, MPI_ERRORS_RETURN);

  int rank;
  MPI_Comm_rank(MPI_COMM_WORLD, &rank);
  int data = 999;

  if (rank == 0) {
      MPI_Request req;
      MPI_Isend(&data, 1, MPI_INT, 1, /*tag=*/0, MPI_COMM_WORLD, &req);
      // Overlap independent local computation while NIC transmits data!
      MPI_Wait(&req, MPI_STATUS_IGNORE); // Ensure buffer is now safe
  } else if (rank == 1) {
      MPI_Recv(&data, 1, MPI_INT, 0, /*tag=*/0, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
  }
  MPI_Finalize();
}`,
      setup() {
        const isNonBlock = (simParams.p2pMode || '').startsWith('Non-Blocking');
        addWorldLabel(isNonBlock ? 'Non-Blocking: Rank 0 Overlaps Compute During Flight' : 'Blocking: Rank 0 & Rank 1 Stall During Transfer', 0, 4.6, 0, isNonBlock ? '#00d1bf' : '#fbbf24');

        const r0 = spawnBox(2.2, 1.3, 1.8, -5.5, 0.9, 0, '#5eead4', 0.35);
        const r1 = spawnBox(2.2, 1.3, 1.8, 5.5, 0.9, 0, '#a855f7', 0.35);
        const pkt = spawnSphere(0.65, -5.5, 1.1, 0, '#FFC904', 0.65);

        const l0 = addWorldLabel('Rank 0 (Sender)', -5.5, 2.2, 0, '#99f6e4');
        const l1 = addWorldLabel('Rank 1 (Receiver)', 5.5, 2.2, 0, '#e9d5ff');

        activeUpdateFn = (dt) => {
          simTime += dt * 0.55;
          const t = simTime % 1.0;
          pkt.position.x = -5.5 + t * 11.0;

          if (isNonBlock) {
            // Rank 0 spins/pulses actively computing while packet travels
            r0.rotation.y += dt * 3.0;
            l0.el.textContent = t < 0.85 ? 'Rank 0: Computing (Overlapped!)' : 'Rank 0: MPI_Wait()';
            l0.el.style.color = '#00d1bf';
          } else {
            r0.rotation.y = 0;
            l0.el.textContent = 'Rank 0: Blocked in MPI_Send';
            l0.el.style.color = '#fbbf24';
          }
          l1.el.textContent = t < 0.9 ? 'Rank 1: Blocked in MPI_Recv' : 'Rank 1: Received!';
        };
      }
    },
    {
      id: 'mpi_collectives',
      cat: '8. Distributed MPI',
      title: 'MPI Collectives & Communicator Groups',
      sub: 'Bcast, Scatter, Gather, Allgather, Reduce, Scan, & MPI_Comm_split',
      controls: [
        { id: 'collOp', label: 'Collective', type: 'select', options: ['MPI_Bcast (One-to-All Copy)', 'MPI_Scatter (Distribute Chunks)', 'MPI_Gather (Collect Chunks)', 'MPI_Allgather (All-to-All Collect)', 'MPI_Reduce (Sum -> Root)', 'MPI_Scan (Prefix Sum)', 'MPI_Comm_split (Sub-Communicators)'], val: 'MPI_Bcast (One-to-All Copy)' }
      ],
      theory: `
            <ul class="list-disc pl-4 space-y-1.5 text-neutral-300">
                <li><strong class="text-emerald-300">MPI_Bcast:</strong> Root sends the <em>same</em> data to all ranks in the communicator.</li>
                <li><strong class="text-amber-300">MPI_Scatter vs. MPI_Gather:</strong> <em>Scatter</em> splits a root array into equal chunks across ranks; <em>Gather</em> reassembles chunks back onto root. <em>MPI_Allgather</em> delivers the gathered array to <strong>every</strong> rank.</li>
                <li><strong class="text-emerald-300">MPI_Reduce vs. MPI_Scan:</strong> <em>Reduce</em> combines values across ranks (e.g.: <span class="mono">MPI_SUM</span>, <span class="mono">MPI_MAX</span>) onto root. <em>Scan</em> computes an inclusive <strong>parallel prefix reduction</strong> where rank <span class="mono">i</span> receives reduction of ranks <span class="mono">0..i</span>.</li>
                <li><strong class="text-purple-300">Communicator Groups (<span class="mono">MPI_Comm_split</span>):</strong> Partitions <span class="mono">MPI_COMM_WORLD</span> by <span class="mono">color</span> and <span class="mono">key</span> so collectives operate independently inside subgroups.</li>
            </ul>
            <div class="text-emerald-400 text-sm mt-2">
              MPI implementations typically use a binomial tree (hypercube-inspired) broadcast algorithm. The fundamental idea is <strong>a process that has received the message can forward it to another process</strong>.
              <ol>
                <li>Rank 0 sends to rank 1</li>
                <li>Rank 0 sends to rank 2, while rank 1 sends to rank 3</li>
                <li>Rank 0 sends to rank 4, while rank 1 sends to rank 5, and rank 2 sends to rank 6, and rank 3 sends to rank 7</li>
              </ol>
            </div>
          `,
      filename: 'mpi_collectives.cpp',
      code: `#include <mpi.h>
#include <vector>

int main(int argc, char** argv) {
  MPI_Init(&argc, &argv);
  int rank, size;
  MPI_Comm_rank(MPI_COMM_WORLD, &rank);
  MPI_Comm_size(MPI_COMM_WORLD, &size);

  int localVal = rank + 1;
  int globalSum = 0, prefixSum = 0;

  // 1. Reduce all localVals onto Rank 0
  MPI_Reduce(&localVal, &globalSum, 1, MPI_INT, MPI_SUM, 0, MPI_COMM_WORLD);

  // 2. Inclusive Prefix Sum across ranks 0..rank
  MPI_Scan(&localVal, &prefixSum, 1, MPI_INT, MPI_SUM, MPI_COMM_WORLD);

  // 3. Split into Even/Odd sub-communicators
  MPI_Comm subComm;
  MPI_Comm_split(MPI_COMM_WORLD, /*color=*/rank % 2, /*key=*/rank, &subComm);

  MPI_Comm_free(&subComm);
  MPI_Finalize();
}`,
      setup() {
        const op = simParams.collOp || 'MPI_Bcast (One-to-All Copy)';
        addWorldLabel(op, 0, 4.7, 0, '#5eead4');
        const colors = ['#5eead4', '#09C9FF', '#f59e0b', '#a855f7'];
        const ranks = [];
        for (let r = 0; r < 4; r++) {
          const x = -5.4 + r * 3.6;
          const isSplit = op.startsWith('MPI_Comm_split');
          const col = isSplit ? (r % 2 === 0 ? '#5eead4' : '#f43f5e') : colors[r];
          ranks.push(spawnBox(2.0, 1.1, 1.6, x, 0.7, 1.8, col, 0.35));
          addWorldLabel(isSplit ? `Rank ${r} (Color ${r % 2})` : `Rank ${r}`, x, 1.8, 1.8, col);
        }

        const packets = [];
        for (let r = 0; r < 4; r++) {
          const col = op.startsWith('MPI_Bcast') ? '#5eead4' : colors[r];
          packets.push(spawnSphere(0.55, -5.4 + r * 3.6, 2.5, -1.5, col, 0.6));
        }

        activeUpdateFn = (dt) => {
          simTime += dt * 0.55;
          const t = simTime % 1.0;

          packets.forEach((p, r) => {
            const rx = -5.4 + r * 3.6;
            if (op.startsWith('MPI_Bcast') || op.startsWith('MPI_Scatter')) {
              // Root (-5.4, -1.8) -> all ranks (rx, 1.8)
              p.position.x = BABYLON.Scalar.Lerp(-5.4, rx, t);
              p.position.z = BABYLON.Scalar.Lerp(-2.2, 1.8, t);
              p.position.y = 1.2 + Math.sin(t * Math.PI) * 1.5;
            } else if (op.startsWith('MPI_Gather') || op.startsWith('MPI_Reduce')) {
              // All ranks -> Root (-5.4, -2.2)
              p.position.x = BABYLON.Scalar.Lerp(rx, -5.4, t);
              p.position.z = BABYLON.Scalar.Lerp(1.8, -2.2, t);
              p.position.y = 1.2 + Math.sin(t * Math.PI) * 1.5;
            } else if (op.startsWith('MPI_Scan')) {
              // Cascade left-to-right prefix wave
              const active = (t * 4) >= r;
              p.position.set(rx, active ? 2.1 : 1.0, 1.8);
              p.scaling.setAll(active ? 1.3 : 0.8);
            } else {
              // Allgather / Comm_split pulse
              p.position.set(rx, 1.2 + Math.sin(t * Math.PI * 2 + r) * 0.9, 0);
            }
          });
        };
      }
    }
  ];

  // 4. Curriculum navigation
  let currentIdx = 0;
  let masteredSet = new Set();

  const topicListEl = document.getElementById('topic-list');
  const searchInput = document.getElementById('topic-search');
  const notesPanel = document.getElementById('notes-panel');
  const sidebarEl = document.getElementById('sidebar');

  function renderSidebar(filter = '') {
    topicListEl.innerHTML = '';
    const q = filter.trim().toLowerCase();

    MODULES.forEach((mod, idx) => {
      if (q && !mod.title.toLowerCase().includes(q) && !mod.cat.toLowerCase().includes(q) && !mod.sub.toLowerCase().includes(q)) {
        return;
      }
      const btn = document.createElement('button');
      btn.className = `topic-btn w-full text-left px-3 py-2.5 border border-transparent hover:bg-neutral-800/70 transition flex items-start justify-between gap-2 ${idx === currentIdx ? 'active' : 'text-neutral-300'}`;
      btn.innerHTML = `
            <div class="min-w-0">
                <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-400">${mod.cat}</div>
                <div class="text-sm font-semibold truncate">${idx + 1}. ${mod.title}</div>
            </div>
            <span class="text-sm ${masteredSet.has(mod.id) ? 'text-emerald-400' : 'text-neutral-600'}">✓</span>
          `;
      btn.addEventListener('click', () => {
        selectModule(idx);
        if (window.innerWidth < 1024) {
          sidebarEl.classList.add('-translate-x-[115%]');
        }
      });
      topicListEl.appendChild(btn);
    });

    document.getElementById('mastered-count').textContent = `${masteredSet.size}/${MODULES.length}`;
    document.getElementById('current-index-label').textContent = `${currentIdx + 1} / ${MODULES.length}`;
  }

  function selectModule(idx) {
    currentIdx = (idx + MODULES.length) % MODULES.length;
    const mod = MODULES[currentIdx];

    document.getElementById('header-module-badge').textContent = mod.cat;
    document.getElementById('header-topic-subtitle').textContent = mod.sub;
    document.getElementById('panel-category').textContent = `${mod.cat} • Module ${currentIdx + 1} of ${MODULES.length}`;
    document.getElementById('panel-title').textContent = mod.title;
    document.getElementById('view-theory').innerHTML = mod.theory;
    document.getElementById('code-filename').textContent = mod.filename;
    document.getElementById('code-block').textContent = mod.code;

    // Update mastered button size
    const mBtn = document.getElementById('btn-mark-mastered');
    if (masteredSet.has(mod.id)) {
      mBtn.className = 'text-[11px] font-bold px-2.5 py-1 rounded-lg border border-emerald-500/60 bg-emerald-500/20 text-emerald-300 transition';
      mBtn.textContent = '✓ Mastered';
    } else {
      mBtn.className = 'text-[11px] font-bold px-2.5 py-1 rounded-lg border border-neutral-600 bg-neutral-800 text-neutral-300 hover:border-emerald-400 hover:text-emerald-300 transition';
      mBtn.textContent = '✓ Studied';
    }

    // Build dynamic controls
    simParams = {};
    const ctrlBar = document.getElementById('sim-controls-bar');
    ctrlBar.innerHTML = '';

    if (!mod.controls || mod.controls.length === 0) {
      ctrlBar.innerHTML = `<span class="text-neutral-400 text-[11px]">Interactive 3D simulation active — orbit or click <strong class="text-emerald-300">Replay Sim</strong> to restart.</span>`;
    } else {
      mod.controls.forEach(c => {
        simParams[c.id] = c.val;
        const wrap = document.createElement('div');
        wrap.className = 'flex items-center gap-2 flex-1 min-w-[180px]';

        if (c.type === 'range') {
          wrap.innerHTML = `
              <label class="font-semibold text-neutral-300 whitespace-nowrap">${c.label}: <span class="mono text-emerald-400" id="val_${c.id}">${c.val}</span></label>
              <input type="range" min="${c.min}" max="${c.max}" value="${c.val}" class="w-full accent-emerald-400 cursor-pointer">
          `;
          wrap.querySelector('input').addEventListener('input', (e) => {
            simParams[c.id] = parseInt(e.target.value, 10);
            document.getElementById(`val_${c.id}`).textContent = simParams[c.id];
            restartCurrentSim();
          });
        } else if (c.type === 'select') {
          const opts = c.options.map(o => `<option value="${o}" ${o === c.val ? 'selected' : ''}>${o}</option>`).join('');
          wrap.innerHTML = `
              <label class="font-semibold text-neutral-300 whitespace-nowrap">${c.label}:</label>
              <select class="bg-neutral-800 text-white border border-neutral-600 rounded-lg px-2 py-1 text-sm font-semibold flex-1 cursor-pointer">${opts}</select>
          `;
          wrap.querySelector('select').addEventListener('change', (e) => {
            simParams[c.id] = e.target.value;
            restartCurrentSim();
          });
        }
        ctrlBar.appendChild(wrap);
      });
    }

    renderSidebar(searchInput.value);
    restartCurrentSim();
  }

  function restartCurrentSim() {
    clearSim();
    MODULES[currentIdx].setup();
  }

  // 5. Final exam flash quiz
  const QUIZ_BANK = [
    {
      q: "According to Amdahl's Law, if 25% of a program is strictly sequential <span class=\"mono\">(s = 0.25)</span>, what is the maximum theoretical speedup even with an infinite number of processors?",
      opts: ["2.5x", "4.0x", "8.0x", "Unlimited"],
      ans: 1,
      exp: "<span class=\"mono\">S_max = 1 / s = 1 / 0.25 = 4.0x.</span>"
    },
    {
      q: "Which C++17 synchronization wrapper locks multiple mutexes simultaneously without deadlock AND guarantees automatic unlocking if an exception is thrown?",
      opts: ["<span class=\"mono\">std::mutex::try_lock</span>", "<span class=\"mono\">std::scoped_lock</span>", "<span class=\"mono\">std::shared_lock</span>", "<span class=\"mono\">std::atomic_flag</span>"],
      ans: 1,
      exp: "In C++, <span class=\"mono\">std::scoped_lock</span> acquires exclusive ownership of one or more mutexes for a single writer or critical section, whereas <span class=\"mono\">std::shared_lock</span> acquires shared (read-only) ownership of a shared mutex so multiple reader threads can access data at the same time. Both are RAII wrappers introduced in C++17 that automatically release their locks when leaving scope."
    },
    {
      q: "Why must <span class=\"mono\">std::condition_variable::wait()</span> always be paired with a predicate loop (e.g.: <span class=\"mono\">while (!ready))?</span>",
      opts: ["To prevent priority inversion", "To guard against spurious wakeups and stolen wakeups", "Because <span class=\"mono\">notify_all()</span> unlocks the mutex", "To avoid false sharing"],
      ans: 1,
      exp: "OS thread schedulers may issue spurious wakeups even when the condition was not satisfied. A spurious wakeup happens when a thread waiting on a condition variable wakes up even though no thread signaled it, or when it wakes up and finds that the condition it was waiting for is still false."
    },
    {
      q: "What is the key difference between a Data Race and a Race Condition?",
      opts: ["They are identical terms", "A data race is unsynchronized concurrent memory access (with >=1 write); a race condition is any timing-dependent logic bug", "Data races only happen in MPI", "Race conditions only occur on GPUs"],
      ans: 1,
      exp: "You can eliminate all data races with mutexes and still have a race condition if lock ordering affects program logic."
    },
    {
      q: "In Foster's PCAM parallel design methodology, what is the purpose of Agglomeration?",
      opts: ["Pinning threads to CPU cores", "Combining fine-grained tasks into larger tasks to reduce communication/sync overhead", "Splitting an array into 1-element tasks", "Running MPMD binaries over SSH"],
      ans: 1,
      exp: "Agglomeration trades off excessive fine-grained parallelism to amortize communication and scheduling costs."
    },
    {
      q: "What happens in C++17 if a joinable <span class=\"mono\">std::thread</span> object goes out of scope without <span class=\"mono\">join()</span> or <span class=\"mono\">detach()</span> being called?",
      opts: ["It automatically detaches", "It automatically joins", "<span class=\"mono\">std::terminate()</span> is called, crashing the program", "It throws <span class=\"mono\">std::system_error</span>"],
      ans: 2,
      exp: "Unlike C++20 <span class=\"mono\">std::jthread</span>, <span class=\"mono\">std::thread</span> calls <span class=\"mono\">std::terminate()</span> if destroyed while still joinable()."
    },
    {
      q: "Which MPI collective computes an inclusive parallel prefix reduction where rank i receives the sum of values from ranks 0 through i?",
      opts: ["<span class=\"mono\">MPI_Reduce</span>", "<span class=\"mono\">MPI_Allgather</span>", "<span class=\"mono\">MPI_Scan</span>", "<span class=\"mono\">MPI_Scatter</span>"],
      ans: 2,
      exp: "<span class=\"mono\">MPI_Scan</span> performs an inclusive prefix reduction across ranks 0..i."
    },
    {
      q: "How do MPI processes differ fundamentally from <span class=\"mono\">C++ std::thread</span> workers?",
      opts: ["MPI ranks share a global heap", "MPI ranks are separate OS processes with isolated virtual memory communicating via explicit messages", "C++ threads can span multiple machines automatically", "MPI ranks cannot run on Linux"],
      ans: 1,
      exp: "Each MPI rank is a separate OS process with private memory, enabling distributed execution across machines."
    },
    {
      q: "Which decomposition strategy assigns loop iterations i % P to processor rank, improving load balance when iteration workloads vary?",
      opts: ["Block decomposition", "Cyclic decomposition", "Functional decomposition", "NUMA decomposition"],
      ans: 1,
      exp: "Cyclic (round-robin) decomposition spreads heavy and light iterations evenly across all P processors. Cyclic decomposition distributes iterations in a round-robin fashion using <span class=\"mono\">i % P</span>, spreading unevenly sized workloads evenly across all P processors. Block decomposition assigns contiguous chunks of iterations to each processor, which works well for uniform workloads and cache locality but causes load imbalance when iteration costs vary. Functional decomposition divides work by distinct tasks or pipeline stages rather than loop iterations over data. NUMA decomposition is not a standard loop partitioning strategy (NUMA refers to Non-Uniform Memory Access hardware architecture)."
    },
    {
      q: "In Flynn's Taxonomy, a GPU executing one warp instruction across 32 data lanes simultaneously, and a CPU core using an AVX2 vector instruction to add eight 32-bit floating-point numbers simultaneously in a single clock cycle, are primarily examples of:",
      opts: ["SISD", "SIMD / SIMT", "MISD", "Distributed Shared Memory"],
      ans: 1,
      exp: "SIMD (Single Instruction, Multiple Data) applies one instruction stream across many parallel data lanes."
    },
    {
      q: "What causes 'False Sharing' on a shared-memory Chip Multiprocessor (CMP), and how is it resolved in C++?",
      opts: ["Two threads read the same <span class=\"mono\">const</span> variable; resolved with <span class=\"mono\">volatile</span>", "Two threads modify independent variables that reside on the same 64-byte CPU cache line; resolved via <span class=\"mono\">alignas(64)</span> padding", "A thread forgets to call <span class=\"mono\">join()</span>; resolved with <span class=\"mono\">detach()</span>", "Two MPI ranks send messages simultaneously; resolved with <span class=\"mono\">MPI_Barrier</span>"],
      ans: 1,
      exp: "Even though the threads access logically distinct variables, cache coherence protocols (e.g.: MESI) invalidate the entire 64-byte cache line on every write, causing severe cache ping-ponging."
    },
    {
      q: "How does a Chip Multiprocessor (CMP) differ from a traditional multi-socket Symmetric Multiprocessor (SMP)?",
      opts: ["CMP integrates multiple cores onto a single silicon die sharing on-chip cache, whereas SMP connects multiple separate processor packages/sockets to shared main memory", "CMP uses distributed memory while SMP uses message passing", "SMP cannot run POSIX threads", "CMP only supports SISD instructions"],
      ans: 0,
      exp: "Modern servers often combine both: multiple CMP multi-core sockets connected together in an SMP/NUMA topology."
    },
    {
      q: "What distinguishes a Heterogeneous chip design from a Homogeneous multi-core processor?",
      opts: ["It lacks any cache hierarchy", "It integrates distinct types of compute engines—such as latency-optimized CPU cores alongside throughput-optimized GPU/NPU accelerators—on the same package", "It runs exclusively on Linux clusters", "It prohibits shared memory access"],
      ans: 1,
      exp: "Heterogeneous SoCs match each workload phase to the specialized architecture best suited for it (control-heavy logic on CPU, data-parallel math on GPU/NPU)."
    },
    {
      q: "Which components are PRIVATE to each individual thread within a multi-threaded OS process?",
      opts: ["Heap memory and global/static variables", "Open file descriptors and code segment", "Call stack, registers, and Program Counter (PC)", "Virtual address page table"],
      ans: 2,
      exp: "Threads share the process's heap, globals, code, and file descriptors, while maintaining private execution context (stack, registers, PC)."
    },
    {
      q: "What is the critical danger of calling <span class=\"mono\">std::thread::detach()</span> on a worker thread?",
      opts: ["It immediately terminates the worker thread", "The detached thread may outlive the parent scope and dereference dangling references/pointers to destroyed local stack variables", "It locks all global mutexes", "It converts the thread into an MPI process"],
      ans: 1,
      exp: "Detached daemon threads run independently of parent scope lifetimes, so passing references to local stack variables causes undefined behavior once the parent returns."
    },
    {
      q: "Which of the following is NOT one of the four necessary Coffman conditions for a Deadlock?",
      opts: ["Mutual Exclusion", "Hold and Wait", "No Preemption", "Preemptive Priority Scheduling"],
      ans: 3,
      exp: "The four Coffman conditions are Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait. Breaking any one prevents deadlock."
    },
    {
      q: "How does a Livelock differ from a Deadlock?",
      opts: ["In a livelock, threads are blocked sleeping in the OS kernel; in a deadlock, threads spin at 100% CPU", "In a livelock, threads remain runnable and continuously change state in response to each other without making forward progress", "Livelocks only occur with <span class=\"mono\">std::shared_mutex</span>", "Deadlocks automatically resolve after 1 second"],
      ans: 1,
      exp: "A classic livelock occurs when two threads detect lock contention, politely release their held locks, and retry in lockstep forever."
    },
    {
      q: "What is Thread Starvation, and what commonly causes it?",
      opts: ["A thread crashes due to divide-by-zero", "A runnable thread is perpetually denied CPU time or lock acquisition because higher-priority or greedy threads monopolize the resource", "Two threads wait on a barrier that has count 0", "A process runs out of heap memory"],
      ans: 1,
      exp: "Unfair locks or strict priority scheduling without aging can starve low-priority threads indefinitely."
    },
    {
      q: "What happens when a thread holding a raw <span class=\"mono\">std::mutex</span> terminates abnormally (e.g.: via an uncaught exception or pthread_cancel) without unlocking it?",
      opts: ["The OS automatically unlocks <span class=\"mono\">std::mutex</span>", "The mutex becomes an 'abandoned lock', leaving all other threads waiting on it deadlocked forever", "The mutex converts into a recursive mutex", "Other threads receive <span class=\"mono\">std::lock_error</span> immediately"],
      ans: 1,
      exp: "This is why RAII wrappers like <span class=\"mono\">std::lock_guard</span> and <span class=\"mono\">std::scoped_lock</span> are mandatory in C++—stack unwinding guarantees the destructor unlocks the mutex."
    },
    {
      q: "When should you use <span class=\"mono\">std::recursive_mutex</span> instead of a standard <span class=\"mono\">std::mutex</span>?",
      opts: ["When multiple different threads need simultaneous read access", "When a thread needs to acquire the same mutex multiple times (such as in recursive functions) before releasing it an equal number of times", "When synchronizing across two networked machines", "When lock-free atomic operations are needed"],
      ans: 1,
      exp: "Locking a non-recursive <span class=\"mono\">std::mutex</span> twice on the same thread causes undefined behavior (typically self-deadlock)."
    },
    {
      q: "How does <span class=\"mono\">std::mutex::try_lock()</span> behave if the mutex is already owned by another thread?",
      opts: ["It blocks the calling thread until the mutex is unlocked", "It immediately returns false without blocking so the thread can perform alternative work", "It throws <span class=\"mono\">std::runtime_error</span>", "It forcibly steals ownership of the mutex"],
      ans: 1,
      exp: "<span class=\"mono\">try_lock()</span> is non-blocking; remember that if it returns true, the caller owns the lock and must ensure it is unlocked."
    },
    {
      q: "In a Monitor synchronization pattern, what two core mechanisms work together?",
      opts: ["Busy-waiting spinlocks and <span class=\"mono\">MPI_Send</span>", "Mutual exclusion (a lock protecting shared state) and Condition Variables (allowing threads to sleep until a state predicate becomes true)", "Forking processes and shared memory segments", "Thread affinity and cyclic decomposition"],
      ans: 1,
      exp: "Monitors encapsulate shared data, enforce mutual exclusion on entry, and use condition variables to coordinate waiting threads safely."
    },
    {
      q: "How does a Counting Semaphore differ from a Mutex?",
      opts: ["A semaphore can allow up to N concurrent threads to access a resource pool and has no single-thread ownership requirement", "A semaphore can only have values 0 and 1 and must be unlocked by the same thread that locked it", "A semaphore only works inside GPU kernels", "Semaphores prevent all race conditions automatically without design"],
      ans: 0,
      exp: "Any thread can call <span class=\"mono\">release()</span> on a semaphore to increment permits, whereas a mutex enforces strict thread ownership."
    },
    {
      q: "What is the difference between C++20 <span class=\"mono\">std::latch</span> and <span class=\"mono\">std::barrier</span>?",
      opts: ["<span class=\"mono\">std::latch</span> is a single-use countdown synchronization point, whereas <span class=\"mono\">std::barrier</span> is reusable across multiple iterative phases", "<span class=\"mono\">std::barrier</span> only works for 2 threads", "<span class=\"mono\">std::latch</span> is for MPI processes only", "There is no difference"],
      ans: 0,
      exp: "Once a <span class=\"mono\">std::latch</span> reaches zero it remains permanently open; a <span class=\"mono\">std::barrier</span> resets after all participating threads arrive at each phase."
    },
    {
      q: "How does Weak Scaling (Gustafson's Law) differ from Strong Scaling (Amdahl's Law)",
      opts: ["Strong scaling grows the total workload as you add more processors; weak scaling keeps the total workload fixed.", "Strong scaling keeps the total workload fixed as you add more processors to finish faster; weak scaling grows the total workload proportionally with the processor count (keeping work per processor constant).", "Weak scaling means speedup gets worse as you add more processors.", "Strong scaling ignores serial bottlenecks"],
      ans: 1,
      exp: "Weak scaling evaluates how well a parallel system handles larger workloads in the same wall-clock time when adding more processors."
    },
    {
      q: "If a parallel program achieves a Speedup of <span class=\"mono\">S(8) = 6.0</span> on <span class=\"mono\">P = 8</span> processors, what is its Parallel Efficiency <span class=\"mono\">E(8)</span>?",
      opts: ["48.0%", "75.0%", "133.3%", "25.0%"],
      ans: 1,
      exp: "Efficiency <span class=\"mono\">E(P) = S(P) / P = 6.0 / 8 = 0.75 (75.0%)</span>."
    },
    {
      q: "What is the primary consequence of making parallel task granularity too fine-grained?",
      opts: ["Processors remain completely idle due to lack of tasks", "Synchronization, scheduling, and communication overhead dominate useful computation time, degrading speedup", "The program becomes strictly sequential", "Cache lines become infinitely large"],
      ans: 1,
      exp: "Fine-grained tasks have a low computation-to-communication ratio, causing overhead to outweigh parallel gains."
    },
    {
      q: "What is the main benefit of pinning threads to specific physical CPU cores using Thread Affinity (e.g.: pthread_setaffinity_np)?",
      opts: ["It doubles the CPU clock frequency", "It prevents the OS scheduler from migrating threads across cores/sockets, preserving L1/L2 cache warmth and local NUMA memory access", "It eliminates the need for mutexes", "It automatically vectorizes loops into AVX-512"],
      ans: 1,
      exp: "Thread migration invalidates private L1/L2 caches and can incur remote NUMA memory access penalties."
    },
    {
      q: "Why does non-blocking point-to-point MPI communication (<span class=\"mono\">MPI_Isend / MPI_Irecv + MPI_Wait</span>) often outperform blocking <span class=\"mono\">MPI_Send / MPI_Recv</span>?",
      opts: ["It compresses messages by 90%", "It allows the CPU to overlap independent local computation with network data transfer instead of stalling", "It bypasses the network card entirely", "It guarantees zero message latency"],
      ans: 1,
      exp: "Non-blocking calls initiate the transfer and return an <span class=\"mono\">MPI_Request</span> immediately, letting computation proceed until <span class=\"mono\">MPI_Wait()</span> confirms completion."
    },
    {
      q: "What is the difference between <span class=\"mono\">MPI_Scatter</span> and <span class=\"mono\">MPI_Bcast</span>?",
      opts: ["<span class=\"mono\">MPI_Bcast</span> sends the exact same data buffer from root to all ranks; <span class=\"mono\">MPI_Scatter</span> splits a root buffer into distinct equal-sized chunks and sends one chunk to each rank", "<span class=\"mono\">MPI_Scatter</span> sends data from all ranks to root", "<span class=\"mono\">MPI_Bcast</span> only works on rank 0 and rank 1", "They are aliases for the exact same function"],
      ans: 0,
      exp: "Use <span class=\"mono\">MPI_Bcast</span> for shared configuration/parameters and <span class=\"mono\">MPI_Scatter</span> for distributing partitioned array slices."
    },
    {
      q: "How does MPI_Allgather differ from MPI_Gather?",
      opts: ["<span class=\"mono\">MPI_Gather</span> collects chunks onto only the root rank, whereas <span class=\"mono\">MPI_Allgather</span> distributes the full gathered result to every rank in the communicator", "<span class=\"mono\">MPI_Allgather</span> performs a summation reduction", "<span class=\"mono\">MPI_Gather</span> requires non-blocking requests", "<span class=\"mono\">MPI_Allgather</span> only gathers from even ranks"],
      ans: 0,
      exp: "<span class=\"mono\">MPI_Allgather</span> is functionally equivalent to an <span class=\"mono\">MPI_Gather</span> followed by an <span class=\"mono\">MPI_Bcast</span> of the combined array."
    },
    {
      q: "What distinguishes SPMD (Single Program, Multiple Data) from MPMD (Multiple Program, Multiple Data) in MPI?",
      opts: ["<span class=\"mono\">SPMD</span> runs one compiled executable across all ranks (branching via rank ID), whereas <span class=\"mono\">MPMD</span> launches distinct executables (e.g.: master and worker binaries) within the same <span class=\"mono\">MPI_COMM_WORLD</span>", "<span class=\"mono\">SPMD</span> runs on Windows and <span class=\"mono\">MPMD</span> only runs on Linux", "<span class=\"mono\">MPMD</span> shares a single virtual address space across machines", "<span class=\"mono\">SPMD</span> cannot use collective operations"],
      ans: 0,
      exp: "<span class=\"mono\">SPMD</span> is the most common MPI pattern, while <span class=\"mono\">MPMD</span> is useful for coupled multi-physics simulations (e.g.: separate ocean and atmosphere executables)."
    },
    {
      q: "How does mpirun typically launch distributed MPI processes across multiple Linux machines?",
      opts: ["By spawning POSIX threads over shared RAM", "By invoking <span class=\"mono\">fork()/exec()</span> locally and using passwordless SSH (with a hostfile/machinefile) to launch remote process daemons (e.g.: orted) on cluster nodes", "By compiling C++ code directly on the network switch", "By using Windows <span class=\"mono\">CreateProcess()</span> over RDP"],
      ans: 1,
      exp: "On Linux clusters, OpenMPI/MPICH use SSH (or Slurm/PBS resource managers) to spawn independent OS processes on each remote host."
    },
    {
      q: "By default, what happens when an MPI call encounters an error, and how can a programmer intercept it instead?",
      opts: ["It returns <span class=\"mono\">-1</span> and continues; intercept with <span class=\"mono\">try/catch</span>", "The default error handler (<span class=\"mono\">MPI_ERRORS_ARE_FATAL</span>) aborts the entire MPI job; setting <span class=\"mono\">MPI_Comm_set_errhandler(comm, MPI_ERRORS_RETURN)</span> allows checking return codes", "It silently ignores the message", "It restarts the failed rank automatically"],
      ans: 1,
      exp: "Changing the communicator's error handler to <span class=\"mono\">MPI_ERRORS_RETURN</span> lets the application inspect error codes and retrieve human-readable messages via <span class=\"mono\">MPI_Error_string()</span>."
    },
    {
      q: "What does <span class=\"mono\">MPI_Comm_split(MPI_COMM_WORLD, color, key, &newComm)</span> accomplish?",
      opts: ["It splits a large message into smaller network packets", "It partitions ranks with the same 'color' into separate independent sub-communicators, ordered by 'key'", "It terminates half of the MPI processes", "It converts blocking sends into non-blocking sends"],
      ans: 1,
      exp: "Sub-communicators allow collectives like <span class=\"mono\">MPI_Bcast</span> or <span class=\"mono\">MPI_Reduce</span> to execute independently within specific row, column, or node subgroups."
    }
  ];
  let qIdx = 0, qScore = 0;
  const quizModal = document.getElementById('quiz-modal');

  function renderQuizQuestion() {
    const item = QUIZ_BANK[qIdx];
    document.getElementById('quiz-progress').textContent = `Question ${qIdx + 1} of ${QUIZ_BANK.length}`;
    document.getElementById('quiz-score').textContent = qScore;
    document.getElementById('quiz-question').innerHTML = item.q;
    const fb = document.getElementById('quiz-feedback');
    fb.classList.add('hidden');
    document.getElementById('btn-quiz-next').classList.add('hidden');

    const optsEl = document.getElementById('quiz-options');
    optsEl.innerHTML = '';
    item.opts.forEach((opt, i) => {
      const b = document.createElement('button');
      b.className = 'w-full text-left p-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-sm sm:text-sm font-medium text-neutral-200 transition';
      b.innerHTML = `${String.fromCharCode(65 + i)}. ${opt}`;
      b.addEventListener('click', () => {
        if (!fb.classList.contains('hidden')) return;
        const correct = i === item.ans;
        if (correct) { qScore++; sfx.success(); } else { sfx.hazard(); }
        document.getElementById('quiz-score').textContent = qScore;

        Array.from(optsEl.children).forEach((child, cIdx) => {
          if (cIdx === item.ans) child.classList.add('border-emerald-400', 'bg-emerald-500/20', 'text-emerald-200');
          else if (cIdx === i) child.classList.add('border-rose-400', 'bg-rose-500/20', 'text-rose-200');
        });

        fb.className = `text-sm sm:text-sm p-3 border ${correct ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200' : 'bg-rose-500/15 border-rose-500/40 text-rose-200'}`;
        fb.innerHTML = `<strong>${correct ? 'Correct!' : 'Review note:'}</strong> ${item.exp}`;
        fb.classList.remove('hidden');

        const nextBtn = document.getElementById('btn-quiz-next');
        nextBtn.textContent = qIdx < QUIZ_BANK.length - 1 ? 'Next Question →' : 'Finish Quiz';
        nextBtn.classList.remove('hidden');
      });
      optsEl.appendChild(b);
    });
  }

  // 6. Event listeners and loop
  searchInput.addEventListener('input', (e) => renderSidebar(e.target.value));
  document.getElementById('btn-prev').addEventListener('click', () => selectModule(currentIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => selectModule(currentIdx + 1));
  document.getElementById('btn-replay').addEventListener('click', () => { sfx.init(); restartCurrentSim(); });

  document.getElementById('btn-mark-mastered').addEventListener('click', () => {
    const id = MODULES[currentIdx].id;
    if (masteredSet.has(id)) masteredSet.delete(id);
    else { masteredSet.add(id); sfx.success(); }
    selectModule(currentIdx);
  });

  // Theory vs code tabs
  const tabTheory = document.getElementById('tab-theory');
  const tabCode = document.getElementById('tab-code');
  const viewTheory = document.getElementById('view-theory');
  const viewCode = document.getElementById('view-code');

  tabTheory.addEventListener('click', () => {
    tabTheory.className = 'px-3 py-1.5 text-sm font-bold rounded-t-lg bg-neutral-800 text-emerald-300 border-t border-x border-neutral-700';
    tabCode.className = 'px-3 py-1.5 text-sm font-bold rounded-t-lg text-neutral-400 hover:text-white';
    viewTheory.classList.remove('hidden');
    viewCode.classList.add('hidden');
  });

  tabCode.addEventListener('click', () => {
    tabCode.className = 'px-3 py-1.5 text-sm font-bold rounded-t-lg bg-neutral-800 text-emerald-300 border-t border-x border-neutral-700';
    tabTheory.className = 'px-3 py-1.5 text-sm font-bold rounded-t-lg text-neutral-400 hover:text-white';
    viewCode.classList.remove('hidden');
    viewTheory.classList.add('hidden');
  });

  document.getElementById('btn-copy-code').addEventListener('click', () => {
    const ta = document.createElement('textarea');
    ta.value = document.getElementById('code-block').textContent;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    const btn = document.getElementById('btn-copy-code');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy C++'; }, 1300);
  });

  // Responsive Panel Toggles
  document.getElementById('btn-toggle-sidebar').addEventListener('click', () => {
    sidebarEl.classList.toggle('-translate-x-[115%]');
  });
  document.getElementById('btn-toggle-notes').addEventListener('click', () => {
    notesPanel.classList.toggle('translate-x-[115%]');
  });
  document.getElementById('btn-close-notes').addEventListener('click', () => {
    notesPanel.classList.add('translate-x-[115%]');
  });

  document.getElementById('btn-sound').addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    document.getElementById('sound-icon').textContent = sfx.enabled ? '🔊' : '🔇';
  });

  // Camera Viewpoints
  document.getElementById('btn-cam-25d').addEventListener('click', () => {
    camera.alpha = -Math.PI / 2;
    camera.beta = Math.PI / 2.65;
    camera.radius = 27;
    camera.target = new BABYLON.Vector3(2.2, 1.8, 0);
  });
  document.getElementById('btn-cam-top').addEventListener('click', () => {
    camera.alpha = -Math.PI / 2;
    camera.beta = 0.12;
    camera.radius = 25;
    camera.target = new BABYLON.Vector3(2.0, 0, 0);
  });

  // Quiz Controls
  document.getElementById('btn-quiz').addEventListener('click', () => {
    qIdx = 0; qScore = 0;
    renderQuizQuestion();
    quizModal.classList.remove('hidden');
    quizModal.classList.add('flex');
  });
  document.getElementById('btn-close-quiz').addEventListener('click', () => {
    quizModal.classList.add('hidden');
    quizModal.classList.remove('flex');
  });
  document.getElementById('btn-quiz-next').addEventListener('click', () => {
    if (qIdx < QUIZ_BANK.length - 1) {
      qIdx++;
      renderQuizQuestion();
    } else {
      quizModal.classList.add('hidden');
      quizModal.classList.remove('flex');
    }
  });

  // Initialize First Module
  selectModule(0);

  // Main Babylon Render & 3D->2D Label Projection Loop
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    if (activeUpdateFn) activeUpdateFn(dt);

    const rw = engine.getRenderWidth();
    const rh = engine.getRenderHeight();
    const transform = scene.getTransformMatrix();
    const viewport = camera.viewport.toGlobal(rw, rh);

    for (let i = 0; i < simLabels.length; i++) {
      const lbl = simLabels[i];
      const pt = BABYLON.Vector3.Project(lbl.pos, BABYLON.Matrix.Identity(), transform, viewport);
      lbl.el.style.left = `${pt.x}px`;
      lbl.el.style.top = `${pt.y}px`;
    }
  });

  engine.runRenderLoop(() => {
    scene.render();
  });

  window.addEventListener('resize', () => {
    engine.resize();
  });
})();