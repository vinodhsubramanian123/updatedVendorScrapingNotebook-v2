---
name: multi-cluster-tender-skill
description: >-
  Use this skill to decompose large, aggregated customer tender RFQs (>1 server, multi-node requests,
  multi-tier Web/App/DB architectures, or multi-sheet workbooks) into homogeneous, 100% buildable
  server clusters. Computes Diophantine cluster multipliers, datacenter rack layout (42U rack counts),
  peak facility power envelopes (kW), high-line utility derating, and rail kit coverage. **DO call
  for**: aggregated multi-server tenders, 42U rack counts and facility power envelopes. **DO NOT call
  for**: single-node BOQs (boq-eval-skill) or mixed-domain carrier allocation
  (heterogeneous-tender-modernizer).
---

# Multi-Cluster Tender Sizing & Decomposition Skill (`multi-cluster-tender-skill`)

Read [Normative Language Standard](../../rules/normative_language.md). Enforces shared datacenter infrastructure partitioning (`INV-203`) and multi-node cluster power normalization (`INV-212`).

**Purpose**: Real-world enterprise customer RFQs and tenders aggregate multiple node types (e.g., 40x General Compute nodes + 16x Database nodes + 4x GPU AI nodes) into a single spreadsheet or quote. This skill enables the agent to autonomously decompose complex multi-server tenders into distinct, homogeneous, 100% buildable configurations, evaluate each cluster independently, and synthesize total datacenter facility infrastructure (rack units, 42U rack counts, peak power kW, and rail kits).

---

## ⛔ HALT Conditions

```
HALT-MCT1: If Diophantine multiplier factorization yields no integral solution:
  emit [ERR_NON_INTEGRAL_CLUSTER_PARTITION] and prompt user to clarify node multiplier (INV-192).
  Do NOT round fractional server counts or inflate quantities.

HALT-MCT2: If facility power envelope per rack exceeds 42U thermal/power budget (>15kW without high-line derating):
  emit [ERR_RACK_POWER_ENVELOPE_EXCEEDED] and enforce rack distribution (INV-212).
```

---

## 🕒 When to Call This Skill (Trigger Conditions)

Activate this skill whenever the customer inquiry matches ANY of these criteria:
1. **Multi-Server Multiplier**: Customer specifies $>1$ server (e.g., *"Provide solution for 60x DL380 Gen12 servers"*, *"We need 12 database nodes and 24 application nodes"*).
2. **Aggregated Multi-Chassis Spreadsheet**: The uploaded BOQ workbook contains multiple server models, multiple chassis types, or multiple distinct CPU SKUs in the same BOM.
3. **Multi-Sheet Tender Workbook**: The workbook contains multiple sheets with different configuration sets (e.g. `Compute Cluster`, `Storage Tier`, `Management Nodes`).
4. **Facility Infrastructure Request**: Customer asks for datacenter footprint metrics: Total Rack Units (RU), 42U Rack Count, Peak Power Draw (kW), Utility derating, or Rail Kit coverage (`INV-20`, `INV-29`).

---

## 📍 Where This Fits in the Presales Process

- **Execution Phase**: **Phase 1 (`CANONICAL_EXECUTION_PHASES` Intake & Tender Pre-Processing)** and **Phase 5–6 (Strategy Synthesis & Datacenter Facility Sizing)**.
- **Upstream Trigger**: Receives raw multi-server tender from user or [`presales-query-router`](../presales-query-router/SKILL.md).
- **Downstream Handoff**: Passes discrete atomic cluster workbooks to [`boq-eval-skill`](../boq-eval-skill/SKILL.md) for 7-aspect physical math verification, then receives evaluated clusters back to synthesize datacenter rack and power totals.

---

## ⚙️ Core Algorithmic Capabilities & CLI Tools

### 1. Diophantine Multiplier Factorization (`multi_cluster_splitter.js`)
When an aggregated quote arrives without explicit node counts (e.g., a single line item shows 128 CPUs, 1024 DIMMs, and 48 storage controllers):
- The engine solves the integer equation:
  $$\text{Total CPUs} = \sum_{i=1}^{k} N_i \times \text{SocketsPerChassis}_i$$
- Identifies cluster boundaries by grouping distinct processor TDPs and core counts.
- Proportionally distributes memory, storage controllers, and boot devices across the factored clusters.

### 2. Multi-Line Description SKU Unpacking
Vendor quotes often pack companion accessories into the description of a parent chassis or CPU cell (e.g. a single cell reading: *"DL380 Gen12 8SFF with 2x P74573-B21, 16x P69728-B21, 1x P47777-B21"*).
- The splitter scans multi-line cells using regex `\b([A-Z0-9]{3,8}-[A-Z0-9]{3,4})\b`, extracts individual accessory SKUs, and multiplies their quantities by the cluster chassis multiplier.

### 3. Datacenter Facility Infrastructure Sizing Matrix (`INV-29`)
For any cluster where $N > 1$:
1. **Total Rack Units (RU)**:
   $$\text{Total RU} = \sum (\text{ServerCount}_i \times \text{ChassisRU}_i)$$
   *(e.g., 60x DL380 Gen12 2U nodes = 120 RU)*.
2. **Raw 42U Rack Count and Site Reserve**:
   $$\text{Raw Rack Count} = \left\lceil \frac{\text{Total RU}}{42} \right\rceil$$
   With an explicitly assumed 4 RU reserve per rack, usable space is 38 RU: $\lceil 120/38 \rceil = 4$ racks, versus $\lceil 120/42 \rceil = 3$ raw racks. The reserve is an illustrative site assumption, not a universal PDU requirement.
3. **Installed PSU Nameplate Capacity (Not Power Draw)**:
   $$\text{Installed Capacity kW} = \frac{\sum (\text{ServerCount}_i \times \text{PSU Wattage} \times \text{Installed PSU Count}_i)}{1000}$$
   State redundancy separately. Under the illustrative assumption of equal-rated supplies, 1+1 uses one supply's nominal rating per node; 4+4 uses four. These ratings precede product/input-voltage derating and do not establish workload draw, facility feed demand or cooling requirements.
   **Current implementation:** `computeClusterSizing()` in `scripts/lib/boq/multi_cluster_splitter.js` reports raw rack count and a component-power heuristic; site-adjusted rack count, total facility power and peak feed remain `null`. Do not present the worked examples below as values measured or certified by that function. CP8 owns the runtime continuation and facility-sizing gaps.
4. **High-Line 200V–240V Utility Power Derating**:
   If estimated node power draw exceeds $800\text{W}$, alert the customer to derate below 110V/120V circuits and mandate high-line 200V–240V C13/C14 PDUs (`INV-29`).
5. **Rail Kit Coverage**:
   Ensure exactly 1 Easy Install Rail Kit (e.g. `P52341-B21` / `P52343-B21`) is allocated per server node; flag as an omission if rail kit count is less than the total chassis node count (`INV-29`).

### 4. Universal Infrastructure Decomposition Archetypes (Server, Storage & Networking)

The multi-cluster decomposition engine operates generically across all enterprise domains with zero hardcoding of cluster counts, multipliers, or quantities:

1. **Server Compute Archetype**:
   - **Multi-Processor Partitioning**: Solves $\sum m_i s_i = Q_{\text{total\_cpus}}$ where $s_i$ is sockets per node (1, 2, 4, or 8). Groups by processor core/TDP profiles (e.g. Platinum vs Gold).
   - **Multi-Model Server Partitioning**: Groups distinct server chassis SKUs (e.g. 1U DL360 + 2U DL380, or 2U DL380 + 4U DL380a GPU server).
   - **Proportional Options Allocation**: Allocates memory, storage controllers, boot devices, optical transceivers, and risers dynamically using the minimal-variance integer Diophantine solver (`solveDiophantineMultiCluster`).
   - **Option Kit Normalization**: Automatically identifies server-level option kits (such as High-Performance Fan Kits) where customer quantities reflect raw component counts (e.g. 360 fans for 60 nodes) and normalizes to 1 kit per node per CLIC Rule 81354654.

2. **Storage Array Archetype**:
   - **Controller Node Clustering**: Identifies active-active dual controller node pairs (e.g. Alletra 9000 2N/4N, Alletra 6000 2N). Validates symmetric HBA and interface module population (`hbaCount % 2 === 0`).
   - **Expansion Shelf Scaling**: Detects SAS/NVMe expansion shelves (J2000, D3940) and calculates redundant daisy-chain cabling ($N_{\text{cables}} \ge N_{\text{shelves}} \times 2$).
   - **Tape Automation Partitioning**: Validates StoreEver MSL3040 Base Modules vs Expansion Modules (max 6 expansion modules per library). Calculates total cartridge slots ($40 + 40 \times N_{\text{exp}}$), drive counts, and SAS/FC transceiver-to-drive ratios.
   - **RAID Geometry Math**: Enforces minimum drive cardinality per array pool (RAID 6 $\ge 6$ SSDs, RAID 10 $\ge 4$ SSDs).

3. **Networking & Fabric Archetype**:
   - **Spine / Leaf Tier Partitioning**: Decomposes enterprise network tenders into Core/Spine switches (e.g. Aruba CX 8325 32-port 100G) and Access/Leaf/ToR switches (e.g. CX 6300 48-port 1G/10G).
   - **Port-to-Transceiver Parity**: Validates that optical transceivers (SFP28, QSFP28) and DAC/AOC patch cables match physical port populations without orphaned optics.
   - **Fibre Channel SAN Fabric Redundancy**: Validates dual-fabric SAN redundancy (Fabric A + Fabric B), detecting single points of failure (`sanSwitchCount === 1` when FC HBAs are present).
   - **Synergy Composable Fabrics**: Validates mezzanine-to-interconnect bay mapping: Bay 1/4 (Mezz 1), Bay 2/5 (Mezz 2), Bay 3/6 (Mezz 3), preventing Ethernet-to-FC fabric cross-talk.

### 5. The "Atomic Icon" Principle & Proportional License/Service Partitioning (INV-179)
- **The Cross-Icon Pooling Trap**: In HPE OCA/CLIC solutions with multiple server icons, CLIC permits software licenses (e.g. 40x `E5Y35AAE` OneView) to be pooled under a single icon because order-level validation tallies $40 \ge 40$. However, cloning, splitting, or quoting Icon #1 independently leaves it with 0 licenses, triggering fatal Process Control block:
  `Product#: P73282-B21 Rule#: 81322276 Item/Subitem: 0100/01 PROCESS CONTROL CONFIGURATION: OVERRIDE REQUIRES APPROVAL ... requires at least 1 COM SKU to be quoted as well.`
- **Atomic Icon Invariant**: Every configured server icon or cluster in a multi-node/multi-cluster tender MUST be an independently buildable atomic unit in complete isolation.
- **Proportional Allocation Formulations**:
  1. *Mandatory Management Software (CLIC Rule 81322276)*: Every ProLiant Gen11 and Gen12 CTO chassis (`P73282-B21`, `P76706-B21`, `P52534-B21`, `P52560-B21`) requires exactly $1$ qualifying COM or OneView license per server allocated directly inside its own icon manifest:
     $$\text{Licenses}_{\text{Icon } i} = N_i \quad (\text{Eligible: Base } R7A11AAE, \text{Ext } R7A12AAE / S2E10AAE / S5E59AAE-S5E61AAE, \text{OV } E5Y43A / P8B31A / E5Y35AAE, \text{Track } P8B25A / E5Y36A / E5Y44A)$$
  2. *On-Box BMC Licenses*: Allocate $N_i$ units of `BD505A` (iLO Advanced) per icon. Note that iLO Advanced is an on-box BMC license and does NOT satisfy the COM/OneView fleet management mandate (orthogonal layers).
  3. *Pointnext Hardware Support*: Tech Care Basic (`HU4B2A3` parent + $N_i$ child support e.g. `HU4B2A30C4V`) must be allocated directly to each icon.
  4. *Service Credits*: Proportionally partitioned ($N_i / \sum N \times \text{Credits}$) or isolated in a dedicated solution-level Services container; never lumped arbitrarily into a single compute icon.
- **Automated Partitioning Enforcement**: `multi_cluster_splitter.js:applyClusterManagementAndSupportPolicy` automatically inspects partitioned clusters and injects or tags mandatory Base COM SKU `R7A11AAE` (1 per server) and parent/child Tech Care support if missing from the icon manifest.

---

## 💻 CLI Commands & Direct Execution

### 1. Partition an Aggregated Multi-Cluster Workbook into Discrete Workbooks
```bash
# Decomposes an aggregated tender Excel sheet into individual cluster workbooks
node -e "
const { splitAndWriteClusterWorkbooks } = require('./scripts/lib/boq/multi_cluster_splitter.js');
const res = splitAndWriteClusterWorkbooks('path/to/tender.xlsx', 'outputs/temp/');
console.log('Total Servers:', res.totalChassis, 'Clusters:', res.clusterCount);
res.workbooks.forEach(w => console.log('  ->', w.clusterName, w.multiplier + 'x', w.filePath));
"
```

### 2. Parallel Evaluation Across Multiple Clusters / Sheets
```bash
# Evaluates multi-sheet or multi-cluster tender in parallel
npm run eval:multi -- path/to/tender.xlsx --json
```

---

## 📋 Standardized Output Contract (What to Present to the Customer)

When completing a multi-cluster tender evaluation, the agent MUST present:
1. **Cluster Partitioning Summary Table**:
   - Cluster Name (e.g. `Cluster #1: High-Compute DB Nodes`, `Cluster #2: Standard App Nodes`)
   - Node Count ($N$)
   - Processor Model & Core Count per Node
   - RAM per Node & Total Cluster RAM
   - Per-Node CapEx & Extended Cluster CapEx
2. **Datacenter Facility Infrastructure Sizing Box**:
   The following are worked arithmetic examples using assumed chassis sizes and PSU populations. Product SKUs, accessories, redundancy support and electrical constraints require exact catalog/vendor and site evidence; these examples provide none. Actual workload draw remains unknown without an evidenced estimate or measurement.
   - **Standard Enterprise Compute Example (60x DL380 Gen12 2U Nodes)**:
   ```
   ====================================================================
   🏢 DATACENTER FACILITY & POWER ENVELOPE SIZING (60x NODES TOTAL)
   ====================================================================
   • Total Rack Space Required : 120 RU
   • Raw 42U Rack Count        : 3 Racks (no site reserve)
   • With Assumed 4 RU Reserve : 4 Racks (38 RU usable per rack)
   • Installed PSU Capacity   : 192.0 kW (60 x 2 x 1600W)
   • Nominal 1+1 Capacity      : 96.0 kW before derating (assumed redundancy)
   • Actual / Peak Power Draw : Unknown; requires evidenced load and site inputs
   • Utility / PDU Selection  : Requires product and site validation
   • Rail Kit Coverage         : 60x HPE Easy Install Rail Kits (P52341-B21)
   • Server Management         : 60x HPE iLO Advanced Licenses included
   ====================================================================
   ```
   - **High-Density AI GPU Cluster Example (20x DL380a Gen12 TensorScale Nodes with 8x H200 NVL)**:
   ```
   ====================================================================
   🤖 AI ACCELERATOR FACILITY & POWER ENVELOPE SIZING (20x DL380a NODES)
   ====================================================================
   • Total Server Count        : 20 Nodes (160x NVIDIA H200 NVL GPUs)
   • Total Rack Space Required : 80 RU (20x 4U Chassis)
   • Raw 42U Rack Count        : 2 Racks (no site reserve)
   • With Assumed 4 RU Reserve : 3 Racks (38 RU usable per rack)
   • Per-Node Installed PSUs   : 19.2 kW nameplate (8 x 2400W assumed)
   • Nominal 4+4 Capacity      : 9.6 kW per node before derating
   • Cluster Installed PSUs    : 384 kW nameplate / 192 kW nominal 4+4 capacity
   • Actual / Peak Power Draw : Unknown; no training-load measurement supplied
   • Thermal & PDU Selection  : Requires product and site validation
   • Interconnect & Cabling    : 80x GPU 16-pin power kits (P74700-B21), 40x Switchboards (P74714-B21)
   • Rail Kit Coverage         : 20x HPE ProLiant Compute DL380a Gen12 Ball Bearing Rail Kits (P69770-B21)
   ====================================================================
   ```
3. **Discrete 7-Aspect Certification for EACH Cluster**:
   Confirm that every individual cluster passes 100% buildability with 0 errors before presenting the overall tender solution.
4. **Universal Tender Quantity Conservation & Delivery Gate (`INV-192`, `INV-196`)**:
   Every multi-cluster partition output must compute the universal quantity conservation ledger via `scripts/lib/boq/quantity_conservation.js`:
   - Customer Requested Quantity ($Q_{\text{req}}$)
   - Partitioned Allocated Total ($\sum_c Q_c \times M_c$)
   - Delta ($\Delta = Q_{\text{alloc}} - Q_{\text{req}}$)
   - Status: `CONSERVED_EXACT` ($\Delta = 0$), `SURPLUS_BUFFER` ($\Delta > 0$), `MANDATORY_POLICY_ADDITION` (enablement kits/licensing), or `RESIDUAL_DEFICIT` ($\Delta < 0$).
   - **Strict Delivery Gate B18**: If any SKU exhibits a deficit ($\Delta < 0$) or non-integer malformed quantity, delivery authorization is strictly blocked (`customerDisposition = 'DELIVERY_BLOCKED_UNBUILDABLE'`). `splitAndWriteClusterWorkbooks` rejects uncertified exports lacking `DeliveryAuthorization` (`INV-128`). Disclose any approved symmetry buffers transparently in the tender remarks.


### Icon-owned SLA selection (owner learning, 2026-09-22)

Use **Components → target icon → Services (right-hand icon controls) → Edit → exact dropdown selection**. The aggregate Services page can behave inconsistently. Leave both “apply to all icons” and “apply to all nodes” unchecked unless the user explicitly requests bulk application. Store service SKU, suffix, term, tier and retention with the owning icon/configuration ID. Defaults are resolved independently for each icon; never propagate one icon’s SLA to another. Verify the per-icon BOM and complete solution BOM, then rerun CLIC for the final manifest. This applies to mixed server/storage/networking configurations, including DL380 and Synergy.
