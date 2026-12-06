# ParallelCraft
An interactive 2.5D/3D Parallel Computing & Concurrency Study Lab built with Babylon.js, tailored for reviewing a full college-level parallel computing curriculum.
```
Run `npm install` to install all dependencies.
Run `npm run dev` to launch the local development server.
```
## What's Inside
- Interactive 2.5D/3D Stage & Web Audio Cues: Every module animates the underlying hardware, thread scheduling, lock contention, or network packets in real time with adjustable controls (e.g., core count, Amdahl serial fraction, granularity, and MPI collectives).
- Complete Course Coverage & C++17/20 + MPI Code Examples:
	- Foundations & Architectures: Sequential vs. Parallel execution, Flynn's Taxonomy (SISD, SIMD, MISD, MIMD), Shared vs. Distributed Memory (false sharing, NUMA/bus contention), CMP, SMP, Heterogeneous CPU+GPU+NPU designs, and Clusters.
	- Threads, Processes & Lifecycle: OS Processes vs. POSIX/std::thread, Concurrent vs. Parallel execution, and join(), detach(), std::jthread, and std::terminate() hazards.
	- Synchronization & Liveness Hazards: Data Races vs. Race Conditions, std::atomic, std::mutex, std::shared_mutex, std::recursive_mutex, try_lock(), RAII std::scoped_lock, Abandoned Locks, Deadlocks (Coffman conditions), Livelocks, Thread Starvation, and Thread Death.
	- High-Level Sync & Performance Laws: Monitors & Condition Variables (spurious wakeup predicate loops), Counting Semaphores, std::barrier, Futures/Promises & Thread Pools, Amdahl's & Gustafson's Laws (Strong vs. Weak scaling, Speedup, Latency, Throughput, Efficiency), Granularity, Foster's PCAM stages, Block/Cyclic/Functional decomposition, and Thread Affinity.
	- Distributed MPI: MPI processes vs. C++ threads, Linux (fork/exec + SSH) vs. Windows (SMPD/CreateProcess), SPMD vs. MPMD, Blocking vs. Non-blocking P2P (MPI_Isend/MPI_Wait), Error Handlers, Collectives (Bcast, Scatter, Gather, Allgather, Reduce, Scan), and MPI_Comm_split.
- Exam Readiness Mode: Includes progress tracking (✓ Studied) across modules and a built-in Exam Quiz with instant explanations.