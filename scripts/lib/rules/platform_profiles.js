'use strict';
/**
 * scripts/lib/rules/platform_profiles.js
 *
 * Generic Platform Profile & Domain Rules Layer
 *
 * Decouples hardware-specific physical constraints, slot capacities,
 * lifecycle horizons, detection heuristics, and memory channel rules from
 * presales evaluation algorithms.
 *
 * Allows any enterprise server, storage array, SAN switch, or tape library
 * (across HPE ProLiant Gen11/Gen12, Dell PowerEdge 16G/17G, Cisco UCS, etc.)
 * to be onboarded by registering its profile here without altering the engine.
 */

const GENERIC_DETECTION_PATTERNS = {
  isCpu: (desc = '', sku = '') =>
    /\b(processor|cpu|xeon|epyc)\b/i.test(desc) && !/\b(cable|heatsink|enablement|bracket|retainer|carrier|thermal|socket\s+cover)\b/i.test(desc),
  isPcieCard: (desc = '', sku = '') =>
    /\b(adapter|hba|nic|pcie card|ethernet)\b/i.test(desc) && !/\b(ocp|mezzanine|flr)\b/i.test(desc),
  isOcp: (desc = '', sku = '') =>
    /\b(ocp|ocp3|flr)\b/i.test(desc) && !/\b(cable|enablement)\b/i.test(desc),
  isStorageController: (desc = '', sku = '') =>
    /\b(smart array|tri-mode|raid controller|storage controller|megaraid|perc)\b/i.test(desc) &&
    !/\b(battery|cable|bbu)\b/i.test(desc),
  isBattery: (desc = '', sku = '') =>
    /\b(battery|capacitor|cache battery|smart storage battery|bbu)\b/i.test(desc) && !/\b(cable|enablement)\b/i.test(desc),
  isMemory: (desc = '', sku = '') =>
    /\b(memory|dimm|rdimm|lrdimm|mrdimm|ddr[45]|registered\s+smart\s+kit)\b/i.test(desc),
  isDrive: (desc = '', sku = '') =>
    /\b(ssd|hdd|nvme|sas|sata|drive)\b/i.test(desc) &&
    !/\b(boot device|ns204i|boss|cage|backplane|tray|cbl)\b/i.test(desc),
  isBootDevice: (desc = '', sku = '') =>
    /\b(boot device|ns204i|boss|m\.2 boot)\b/i.test(desc) && !/\b(cable|enablement)\b/i.test(desc)
};

// Historical product observations, not live orderability or acceptance evidence.
// Consumers must verify exact scope and current catalog/portal evidence before
// selecting replacements, support suffixes or manufacturing dependencies.
const PLATFORM_PROFILES = {
  // --- COMPUTE PLATFORMS (HPE ProLiant) ---
  'HPE_PROLIANT_DL380_GEN11': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen11',
    formFactor: '2U Rack',
    maxSockets: 2,
    baseChassis: { sku: 'P52534-B21', description: 'HPE ProLiant DL380 Gen11 8SFF NC Configure-to-order Server' },
    baseChassis24Sff: { sku: 'P52535-B21', description: 'HPE ProLiant DL380 Gen11 24SFF NC Configure-to-order Server' },
    detection: GENERIC_DETECTION_PATTERNS,
    memoryArchitecture: {
      generation: 'DDR5',
      channelsPerSocket: 8,
      dimmsPerChannel: 2,
      maxDimmsPerSocket: 16,
      maxDimmsPerChassis: 32,
      minCpuForMaxDimms: 2,
      speedMt: 5600,
      allowMixedCapacities: false, // OCA hard stop if mixed
      validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 12, 16],
      skus: {
        '16GB': { bto: 'P64705-B21', fio: 'P64705-F21', desc: 'HPE 16GB 1Rx8 DDR5-5600 Smart FIO Memory Kit' },
        '32GB': { bto: 'P64706-B21', fio: 'P64706-F21', desc: 'HPE 32GB 2Rx8 DDR5-5600 Smart FIO Memory Kit' },
        '64GB': { bto: 'P64707-B21', fio: 'P64707-F21', desc: 'HPE 64GB 2Rx4 DDR5-5600 Smart FIO Memory Kit' },
        '96GB': { bto: 'P64708-B21', fio: 'P64708-F21', desc: 'HPE 96GB 2Rx4 DDR5-5600 Smart FIO Memory Kit' },
        '128GB': { bto: 'P69976-B21', fio: 'P69976-F21', desc: 'HPE 128GB 2Rx4 DDR5-5600 Smart FIO Memory Kit' }
      }
    },
    slots: {
      primaryRiserSlots: 3,
      secondaryRiserSlots: 3,
      tertiaryRiserSlots: 2,
      maxPcieEthernetPerChassis: 3, // OCA subcategory selection constraint
      ocpSlots: 2, // OCP1 (internal OROC storage) + OCP2 (rear networking)
      maxCentralizedCacheBattery: 1 // Rule 81354647
    },
    enablementKits: {
      secondaryRiser: { sku: 'P48802-B21', description: 'HPE ProLiant DL380 Gen11 2U x8/x16/x8 Secondary Riser Kit' },
      tertiaryRiser: { sku: 'P48804-B21', description: 'HPE ProLiant DL380 Gen11 2U x16/x16 Tertiary Riser Kit' },
      ocp2Networking: { sku: 'P48828-B21', description: 'HPE ProLiant DL300 Gen11 2U OCP2 x16 Enablement Kit' },
      ocp2Cpu1Cabling: { sku: 'P51911-B21', description: 'HPE ProLiant DL380 Gen11 CPU1 to OCP2 x8 Enablement Kit' },
      storageBatteryEnablementCable: { sku: 'P48918-B21', description: 'HPE ProLiant Storage Controller Enablement Cable Kit' },
      fanKit: { sku: 'P48820-B21', description: 'HPE ProLiant DL380/DL560 Gen11 2U High Performance Fan Kit', fansPerKit: 6 },
      heatsinkKit: { sku: 'P48818-B21', description: 'HPE ProLiant DL380/DL560 Gen11 High Performance 2U Heat Sink Kit', minSockets: 2 },
      driveCage8SffTriMode: { sku: 'P48813-B21', description: 'HPE ProLiant DL380 Gen11 2U 8SFF x1 Tri-Mode U.3 Drive Cage Kit' },
      railKit: { sku: 'P52341-B21', description: 'HPE ProLiant DL3XX Gen11 Easy Install Rail 3 Kit' }
    },
    defaultSupportPolicy: {
      hardwareSupportSku: 'HU4B2A3', // HPE 3Y Tech Care Basic Service
      hardwareSupportChildSku: 'HU4B2A300DK',
      cloudManagementSaaS: 'R7A11AAE', // HPE Compute Ops Management Standard 3Y Upfront SaaS
      cloudManagementFio: 'S1A05A',
      powerJumperCord: 'R1C65A'
    },
    lifecycleHorizons: {
      'P40430-B21': { activeUntil: '2028-06-30', status: 'ACTIVE_ORDERABLE' },
      'P67095-B21': { activeUntil: '2027-07-31', status: 'ACTIVE_ORDERABLE' },
      'P67091-B21': { activeUntil: '2027-07-31', status: 'ACTIVE_ORDERABLE' },
      'P52534-B21': { activeUntil: '2028-04-30', status: 'ACTIVE_ORDERABLE' },
      'P48820-B21': { activeUntil: '2029-06-30', status: 'ACTIVE_ORDERABLE' },
      'P38997-B21': { activeUntil: '2029-06-30', status: 'ACTIVE_ORDERABLE' },
      'P28028-B21': { activeUntil: '2024-10-31', status: 'OBSOLETE_END_OF_SALE' }
    },
    activeReplacements: {
      'P28028-B21': { replacement: 'P40430-B21', desc: 'HPE 300GB SAS 12G 10K SFF BC HDD', reason: '15K SAS drives reached End-of-Sale 10/31/2024; active factory 10K equivalent' },
      '870753-B21': { replacement: 'P40430-B21', desc: 'HPE 300GB SAS 12G 10K SFF BC HDD', reason: 'Legacy Gen10 SC drive replaced by active Gen11 BC carrier' },
      '881457-B21': { replacement: 'P28352-B21', desc: 'HPE 2.4TB SAS 12G 10K SFF BC 512e HDD', reason: 'Legacy Gen10 SC drive replaced by active Gen11 BC carrier' },
      'P49052-B21': { replacement: 'P49053-B21', desc: 'HPE 3.2TB SAS 24G Mixed Use SFF BC SSD', reason: 'Legacy Gen10 SC drive replaced by active Gen11 BC carrier' },
      'P08421-B21': { replacement: 'P26262-B21', desc: 'Broadcom BCM57414 Ethernet 10/25Gb 2-port SFP28 Adapter', reason: 'Active Gen11 PCIe adapter' }
    }
  },

  'HPE_PROLIANT_DL380_GEN12': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen12',
    formFactor: '2U Rack',
    maxSockets: 2,
    baseChassis: { sku: 'P73282-B21', description: 'HPE ProLiant DL380 Gen12 8SFF NC Configure-to-order Server' },
    baseChassis24Sff: { sku: 'P73283-B21', description: 'HPE ProLiant DL380 Gen12 24SFF NC Configure-to-order Server' },
    detection: GENERIC_DETECTION_PATTERNS,
    memoryArchitecture: {
      generation: 'DDR5',
      channelsPerSocket: 8,
      dimmsPerChannel: 2,
      maxDimmsPerSocket: 16,
      maxDimmsPerChassis: 32,
      minCpuForMaxDimms: 2,
      speedMt: 6400,
      allowMixedCapacities: false,
      validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 12, 16],
      skus: {
        '32GB': { bto: 'P74878-B21', fio: 'P74878-F21', desc: 'HPE 32GB 2Rx8 DDR5-6400 Smart FIO Memory Kit' },
        '64GB': { bto: 'P74879-B21', fio: 'P74879-F21', desc: 'HPE 64GB 2Rx4 DDR5-6400 Smart FIO Memory Kit' },
        '96GB': { bto: 'P74880-B21', fio: 'P74880-F21', desc: 'HPE 96GB 2Rx4 DDR5-6400 Smart FIO Memory Kit' },
        '128GB': { bto: 'P74881-B21', fio: 'P74881-F21', desc: 'HPE 128GB 2Rx4 DDR5-6400 Smart FIO Memory Kit' }
      }
    },
    slots: {
      primaryRiserSlots: 3,
      secondaryRiserSlots: 3,
      tertiaryRiserSlots: 2,
      maxPcieEthernetPerChassis: 4,
      ocpSlots: 2,
      maxCentralizedCacheBattery: 1
    },
    enablementKits: {
      secondaryRiser: { sku: 'P76453-B21', description: 'HPE ProLiant DL380 Gen12 2U x16/x16 Secondary Riser Kit' },
      ocp2Networking: { sku: 'P72203-B21', description: 'HPE ProLiant DL380 Gen12 OCP2 Slot Enablement Cable Kit' },
      fanKit: { sku: 'P48820-B21', description: 'HPE ProLiant DL380/DL560 Gen11 2U High Performance Fan Kit', fansPerKit: 6 },
      heatsinkKit: { sku: 'P74792-B21', description: 'HPE ProLiant Compute DL380 Gen12 2U High Performance Heat Sink Kit', minSockets: 2 },
      driveCage8SffTriMode: { sku: 'P75741-B21', description: 'HPE ProLiant DL380 Gen12 8SFF Tri-Mode Drive Cage Kit' },
      railKit: { sku: 'P52341-B21', description: 'HPE ProLiant DL3XX Gen12 Easy Install Rail 3 Kit' }
    },
    defaultSupportPolicy: {
      hardwareSupportSku: 'HU4B2A30C4V',
      cloudManagementSaaS: 'R7A11AAE',
      cloudManagementFio: 'S1A05A',
      powerJumperCord: 'R1C65A'
    }
  },

  'HPE_PROLIANT_DL380A_GEN12': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen12',
    formFactor: '4U Rack',
    maxSockets: 2,
    baseChassis: { sku: 'P74700-B21', description: 'HPE ProLiant Compute DL380a Gen12 4SFF CTO Server' },
    baseChassisGpu: { sku: 'P76706-B21', description: 'HPE ProLiant Compute DL380a Gen12 8DW/16SW CTO Server' },
    detection: GENERIC_DETECTION_PATTERNS,
    memoryArchitecture: {
      generation: 'DDR5',
      channelsPerSocket: 8,
      dimmsPerChannel: 2,
      maxDimmsPerSocket: 16,
      maxDimmsPerChassis: 32,
      minCpuForMaxDimms: 2,
      speedMt: 6400,
      allowMixedCapacities: false,
      validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 12, 16],
      skus: {
        '32GB': { bto: 'P74878-B21', fio: 'P74878-F21', desc: 'HPE 32GB 2Rx8 DDR5-6400 Smart FIO Memory Kit' },
        '64GB': { bto: 'P74879-B21', fio: 'P74879-F21', desc: 'HPE 64GB 2Rx4 DDR5-6400 Smart FIO Memory Kit' },
        '96GB': { bto: 'P74880-B21', fio: 'P74880-F21', desc: 'HPE 96GB 2Rx4 DDR5-6400 Smart FIO Memory Kit' },
        '128GB': { bto: 'P74881-B21', fio: 'P74881-F21', desc: 'HPE 128GB 2Rx4 DDR5-6400 Smart FIO Memory Kit' }
      }
    },
    slots: {
      primaryRiserSlots: 4,
      secondaryRiserSlots: 0,
      tertiaryRiserSlots: 0,
      maxPcieEthernetPerChassis: 4,
      ocpSlots: 2,
      maxCentralizedCacheBattery: 1
    },
    storageArchitecture: {
      sff: {
        baseBays: 4,
        baysPerCage: 4,
        maxCages: 2,
        maxFrontBays: 8,
        cageSku: 'P74710-B21',
        cageDesc: 'HPE ProLiant DL380a Gen12 4SFF Front Drive Cage Kit'
      },
      lff: {
        baseBays: 4,
        baysPerCage: 4,
        maxCages: 3,
        maxFrontBays: 12,
        cageSku: 'P75743-B21',
        cageDesc: 'HPE ProLiant DL380 Gen12 4LFF Drive Cage Kit'
      },
      edsff: {
        baseBays: 4,
        baysPerCage: 4,
        maxCages: 2,
        maxFrontBays: 8,
        cageSku: 'P74712-B21',
        cageDesc: 'HPE ProLiant DL380a Gen12 4EDSFF Front Drive Cage Kit'
      },
      enablement: {
        directControllerLimit: 8,
        expanderSku: 'P55806-B21',
        expanderDesc: 'HPE ProLiant Tri-Mode Switch Card',
        controllerCableSku: 'P76700-B21',
        controllerCableDesc: 'HPE ProLiant Compute DL380a Gen12 NVMe to Tri-Mode PCIe FIO Cable Kit',
        defaultStorageController: {
          sku: 'P76458-B21',
          desc: 'HPE MR408i-o Gen12 Storage Controller'
        },
        smartStorageBattery: {
          sku: 'P01367-B21',
          desc: 'HPE 96W Smart Storage Lithium-ion Battery with 260mm Cable Kit'
        }
      }
    },
    enablementKits: {
      frontCageSff: { sku: 'P74710-B21', description: 'HPE ProLiant DL380a Gen12 4SFF Front Drive Cage Kit' },
      frontCageEdsff: { sku: 'P74712-B21', description: 'HPE ProLiant DL380a Gen12 4EDSFF Front Drive Cage Kit' },
      storageControllerCable: { sku: 'P76700-B21', description: 'HPE ProLiant Compute DL380a Gen12 NVMe to Tri-Mode PCIe FIO Cable Kit' },
      storageBattery: { sku: 'P01367-B21', description: 'HPE 96W Smart Storage Lithium-ion Battery with 260mm Cable Kit' },
      defaultStorageController: { sku: 'P76458-B21', description: 'HPE MR408i-o Gen12 Storage Controller' },
      fanKit: { sku: 'P79656-B21', description: 'HPE ProLiant Compute DL380a Gen12 Front Chassis Fan Module Kit', fansPerKit: 6 },
      heatsinkKit: { sku: 'P74792-B21', description: 'HPE ProLiant Compute DL380 Gen12 2U High Performance Heat Sink Kit', minSockets: 2 },
      railKit: { sku: 'P69770-B21', description: 'HPE ProLiant Compute DL380a Gen12 Ball Bearing Rail Kit' }
    },
    defaultSupportPolicy: {
      hardwareSupportSku: 'HU4B2A30C4V',
      cloudManagementSaaS: 'R7A11AAE',
      cloudManagementFio: 'S1A05A',
      powerJumperCord: 'R1C65A'
    }
  },

  'HPE_PROLIANT_DL360_GEN11': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen11',
    formFactor: '1U Rack',
    maxSockets: 2,
    baseChassis: { sku: 'P52532-B21', description: 'HPE ProLiant DL360 Gen11 8SFF NC Configure-to-order Server' },
    detection: GENERIC_DETECTION_PATTERNS,
    memoryArchitecture: {
      generation: 'DDR5',
      channelsPerSocket: 8,
      dimmsPerChannel: 2,
      maxDimmsPerSocket: 16,
      maxDimmsPerChassis: 32,
      minCpuForMaxDimms: 2,
      speedMt: 5600,
      allowMixedCapacities: false,
      validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 12, 16]
    },
    slots: {
      primaryRiserSlots: 2,
      secondaryRiserSlots: 1,
      maxPcieEthernetPerChassis: 2,
      ocpSlots: 2
    }
  },

  // --- COMPUTE PLATFORMS (Dell PowerEdge for Cross-Vendor Parity) ---
  'DELL_POWEREDGE_R770': {
    domain: 'server',
    vendor: 'Dell',
    family: 'PowerEdge',
    generation: '17G',
    formFactor: '2U Rack',
    maxSockets: 2,
    baseChassis: { sku: 'R770-CTO', description: 'Dell PowerEdge R770 Server' },
    detection: GENERIC_DETECTION_PATTERNS,
    memoryArchitecture: {
      generation: 'DDR5',
      channelsPerSocket: 8,
      dimmsPerChannel: 2,
      maxDimmsPerSocket: 16,
      maxDimmsPerChassis: 32,
      minCpuForMaxDimms: 2,
      speedMt: 6400,
      allowMixedCapacities: false
    },
    targetHpeEquivalent: 'HPE_PROLIANT_DL380_GEN12'
  },

  'DELL_POWEREDGE_R760': {
    domain: 'server',
    vendor: 'Dell',
    family: 'PowerEdge',
    generation: '16G',
    formFactor: '2U Rack',
    maxSockets: 2,
    baseChassis: { sku: 'R760-CTO', description: 'Dell PowerEdge R760 Server' },
    detection: GENERIC_DETECTION_PATTERNS,
    memoryArchitecture: {
      generation: 'DDR5',
      channelsPerSocket: 8,
      dimmsPerChannel: 2,
      maxDimmsPerSocket: 16,
      maxDimmsPerChassis: 32,
      minCpuForMaxDimms: 2,
      speedMt: 5600,
      allowMixedCapacities: false
    },
    targetHpeEquivalent: 'HPE_PROLIANT_DL380_GEN11'
  },

  // --- SYNTHETIC VENDOR CONFORMANCE (Vendor-X) ---
  'VENDOR_X_SERVER_X1': {
    domain: 'server',
    vendor: 'Vendor-X',
    family: 'ServerX',
    generation: 'Gen1',
    formFactor: '1U Rack',
    maxSockets: 2,
    baseChassis: { sku: 'VX-SRV-X1', description: 'Vendor-X Server X1 CTO Chassis' },
    detection: GENERIC_DETECTION_PATTERNS,
    memoryArchitecture: {
      generation: 'DDR5',
      channelsPerSocket: 8,
      dimmsPerChannel: 1,
      maxDimmsPerSocket: 8,
      maxDimmsPerChassis: 16,
      minCpuForMaxDimms: 2,
      speedMt: 4800,
      allowMixedCapacities: false
    },
    targetHpeEquivalent: 'HPE_PROLIANT_DL380_GEN12'
  },

  // --- STORAGE PLATFORMS ---
  'HPE_MSA_2060': {
    domain: 'storage',
    vendor: 'HPE',
    family: 'MSA SAN Storage',
    formFactor: '2U Rack',
    architecture: 'Dual Active-Active Controllers',
    baseSffBays: 24,
    maxExpansionEnclosures: 3,
    enclosureSku: 'R0Q40B', // HPE MSA 2060 SAS 12G 2U 24-disk SFF Drive Enclosure
    enclosureBays: 24,
    maxTotalDrives: 96,
    supportedMedia: ['SAS SSD', 'SAS 10K HDD', 'SAS 15K HDD'],
    hostProtocols: ['16Gb FC', '32Gb FC', '10GbE iSCSI', '25GbE iSCSI', '12G SAS'],
    defaultSupportPolicy: {
      hardwareSupportSku: 'HU4B2A3',
      hardwareSupportChildSku: 'HU4B2A300DK'
    }
  },

  // --- SAN SWITCHING PLATFORMS ---
  'HPE_STOREFABRIC_SN3600B': {
    domain: 'networking',
    subDomain: 'san_fabric',
    vendor: 'HPE / Brocade',
    family: 'StoreFabric B-Series',
    formFactor: '1U Rack',
    protocol: '32Gb Fibre Channel',
    basePortsActive: 8,
    maxPorts: 24,
    upgradePackSku: 'R7M09A', // HPE SN3600B 8-port 32Gb Short Wave FC Upgrade LTU + 8x SFPs
    portsPerUpgradePack: 8,
    optics: '32Gb SFP+ Short Wave',
    powerSupplies: 1, // Single fixed PSU with PDU jumper cord R1C65A
    jumperCordSku: 'R1C65A',
    defaultSupportPolicy: {
      hardwareSupportSku: 'HU4B4A3', // HPE 3Y Tech Care Basic Switch Service
      hardwareSupportChildSku: 'HU4B4A3ZTL'
    }
  },

  // --- TAPE ARCHIVE PLATFORMS ---
  'HPE_STOREEVER_MSL3040': {
    domain: 'archive',
    vendor: 'HPE',
    family: 'StoreEver Tape Library',
    formFactor: '3U Base Module (Scalable to 42U)',
    baseModuleSku: 'Q6Q62C',
    baseSlots: 40,
    expansionModuleSku: 'Q6Q63A',
    expansionSlotsPerModule: 40,
    maxDrivesPerModule: 3,
    driveGenerations: ['LTO-9 FC', 'LTO-8 FC', 'LTO-7 FC', 'LTO-9 SAS'],
    defaultLto9FcDriveSku: 'R6Q74A',
    mediaSkus: {
      lto9Data: 'Q2079A',
      lto9BarcodePack: 'Q2079AN',
      cleaningCartridge: 'C7978A',
      encryptionLtu: 'Q8K43AAE'
    },
    defaultSupportPolicy: {
      hardwareSupportSku: 'HU4B2A3',
      hardwareSupportChildSku: 'HU4B2A3YJR'
    }
  },
  'HPE_PROLIANT_DL145_GEN11': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen11',
    formFactor: '2U Edge Rack (Short Depth)',
    maxSockets: 1,
    ocpSlots: 1,
    basePcieSlots: 1,
    memoryArchitecture: { generation: 'DDR5', channelsPerSocket: 6, dimmsPerChannel: 1, maxDimmsPerSocket: 6, maxDimmsPerChassis: 6, validBalancedCountsPerSocket: [1, 2, 4, 6] }
  },
  'HPE_PROLIANT_DL325_GEN11': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen11',
    formFactor: '1U Rack',
    maxSockets: 1,
    ocpSlots: 1,
    basePcieSlots: 2,
    memoryArchitecture: { generation: 'DDR5', channelsPerSocket: 12, dimmsPerChannel: 1, maxDimmsPerSocket: 12, maxDimmsPerChassis: 12, validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 10, 12] }
  },
  'HPE_PROLIANT_DL345_GEN11': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen11',
    formFactor: '2U Rack',
    maxSockets: 1,
    ocpSlots: 1,
    basePcieSlots: 3,
    memoryArchitecture: { generation: 'DDR5', channelsPerSocket: 12, dimmsPerChannel: 1, maxDimmsPerSocket: 12, maxDimmsPerChassis: 12, validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 10, 12] }
  },
  'HPE_PROLIANT_DL360_GEN12': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant Compute DL',
    generation: 'Gen12',
    formFactor: '1U Rack',
    maxSockets: 2,
    ocpSlots: 2,
    basePcieSlots: 2,
    memoryArchitecture: { generation: 'DDR5', channelsPerSocket: 8, dimmsPerChannel: 2, maxDimmsPerSocket: 16, maxDimmsPerChassis: 32, validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 12, 16] }
  },
  'HPE_PROLIANT_DL385_GEN11': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant DL',
    generation: 'Gen11',
    formFactor: '2U Rack',
    maxSockets: 2,
    ocpSlots: 2,
    basePcieSlots: 3,
    memoryArchitecture: { generation: 'DDR5', channelsPerSocket: 12, dimmsPerChannel: 1, maxDimmsPerSocket: 12, maxDimmsPerChassis: 24, validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 10, 12] }
  },
  'HPE_PROLIANT_DL580_GEN12': {
    domain: 'server',
    vendor: 'HPE',
    family: 'ProLiant Compute DL',
    generation: 'Gen12',
    formFactor: '4U Rack',
    maxSockets: 4,
    ocpSlots: 2,
    basePcieSlots: 8,
    memoryArchitecture: { generation: 'DDR5', channelsPerSocket: 8, dimmsPerChannel: 2, maxDimmsPerSocket: 16, maxDimmsPerChassis: 64, validBalancedCountsPerSocket: [1, 2, 4, 6, 8, 12, 16] }
  },
  'HPE_SYNERGY_12000_FRAME': {
    domain: 'composable',
    vendor: 'HPE',
    family: 'Synergy',
    generation: '12000',
    formFactor: '10U Blade Frame',
    maxComputeBays: 12,
    interconnectBays: 6,
    validPsuCounts: [6, 12],
    psuSku: 'P44074-B21'
  },
  'HPE_ALLETRA_MP_B10000': {
    domain: 'storage',
    vendor: 'HPE',
    family: 'Alletra Storage MP',
    formFactor: '2U+ Multi-Node',
    variants: {
      B10100: { chassisSku: 'S0B84A', switchless: true, maxInternalDrives: 24, minJbofs: 0, maxJbofs: 3 },
      B10200: { chassisSku: 'S1R06A', switchless: false, maxInternalDrives: 0, minJbofs: 1, maxJbofs: 8, requiresNvmeOfSwitches: true }
    }
  },
  'HPE_STOREFABRIC_SN6700B': {
    domain: 'networking',
    subDomain: 'san_fabric',
    vendor: 'HPE / Brocade',
    family: 'StoreFabric B-Series',
    formFactor: '1U Rack',
    protocol: '64Gb Fibre Channel',
    basePortsActive: 24,
    maxPorts: 64
  }
};

function _mergeSubSection(manifestSection, staticSection) {
  if (!manifestSection) return staticSection;
  if (!staticSection) return manifestSection;
  return { ...staticSection, ...manifestSection };
}

function _mergeProfileWithManifest(manifest, staticProfile) {
  if (!manifest) return staticProfile;
  if (!staticProfile) return manifest;
  return {
    ...staticProfile,
    ...manifest,
    memoryArchitecture: _mergeSubSection(manifest.memoryArchitecture, staticProfile.memoryArchitecture),
    slots: _mergeSubSection(manifest.slots, staticProfile.slots),
    defaultSupportPolicy: _mergeSubSection(manifest.defaultSupportPolicy, staticProfile.defaultSupportPolicy)
  };
}

/**
 * Retrieve an exact profile or an unambiguous model suffix. Checks declarative
 * ProductCapabilityManifest JSON files first, merging/falling back to PLATFORM_PROFILES.
 * @param {string} platformKey
 * @returns {object|null}
 */
function getPlatformProfile(platformKey = '') {
  if (!platformKey) return null;
  const cleanKey = String(platformKey).trim().toUpperCase().replace(/[-\s]+/g, '_');
  let staticProfile = PLATFORM_PROFILES[cleanKey] || null;
  if (!staticProfile && /\d/.test(cleanKey)) {
    const matches = Object.entries(PLATFORM_PROFILES).filter(([key]) => key.endsWith(`_${cleanKey}`));
    if (matches.length === 1) staticProfile = matches[0][1];
  }
  const { resolveManifestForKey } = require('./product_manifest_loader.js');
  const manifest = resolveManifestForKey(platformKey);
  return _mergeProfileWithManifest(manifest, staticProfile);
}

module.exports = {
  GENERIC_DETECTION_PATTERNS,
  PLATFORM_PROFILES,
  getPlatformProfile
};
