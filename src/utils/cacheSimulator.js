export const parseAddresses = (rawInput, format) => {
  if (!rawInput || !rawInput.trim()) return [];
  const parts = rawInput.split(/[\s,]+/);
  return parts.map(part => {
    let clean = part.trim();
    if (!clean) return null;
    let val;
    if (format === 'Hexadecimal') {
      if (clean.toLowerCase().startsWith('0x')) clean = clean.substring(2);
      val = parseInt(clean, 16);
    } else {
      val = parseInt(clean, 10);
    }
    if (isNaN(val)) return null;
    return val;
  }).filter(v => v !== null);
};

/** Decompose an address into its tag, index, offset bit fields */
export const decomposeAddress = (address, blockSize, numSets) => {
  const offsetBits = Math.log2(blockSize);
  const indexBits = Math.log2(numSets);
  const totalBits = 32; // Assume 32-bit addressing
  const tagBits = totalBits - indexBits - offsetBits;

  const offset = address & ((1 << offsetBits) - 1);
  const index = (address >> offsetBits) & ((1 << indexBits) - 1);
  const tag = address >> (offsetBits + indexBits);

  return {
    tag, index, offset,
    tagBits, indexBits, offsetBits,
    binary: address.toString(2).padStart(totalBits, '0'),
    tagBin: tag.toString(2).padStart(tagBits, '0'),
    indexBin: index.toString(2).padStart(indexBits, '0'),
    offsetBin: offset.toString(2).padStart(offsetBits, '0'),
    hex: '0x' + address.toString(16).toUpperCase().padStart(8, '0')
  };
};

const createCache = (size, bSize, assoc) => {
  const numBlocks = size / bSize;
  const numSets = numBlocks / assoc;
  return Array(numSets).fill(null).map(() =>
    Array(assoc).fill(null).map(() => ({ valid: false, tag: null, lastUsed: 0, insertedAt: 0 }))
  );
};

/**
 * Full cache simulation with L1, optional L2, shadow cache for 3C classification,
 * real address decomposition, and per-access code line tracking.
 * 
 * @param {Object} config - cache configuration
 * @param {Array|null} accessTrace - optional array of {address, codeLine, op} from workload generator
 */
export const simulateCache = (config, accessTrace = null) => {
  const { cacheSize, blockSize, associativity, replacementPolicy, rawInput, addressFormat,
          enableL2, l2CacheSize, l2Associativity } = config;

  // If no accessTrace provided, parse raw addresses (custom input mode)
  let addresses;
  let codeLineMap = null;
  if (accessTrace && accessTrace.length > 0) {
    addresses = accessTrace.map(a => a.address);
    codeLineMap = accessTrace.map(a => ({ codeLine: a.codeLine, op: a.op || 'READ' }));
  } else {
    addresses = parseAddresses(rawInput, addressFormat);
  }

  if (addresses.length === 0) {
    return { history: [], summary: { hits: 0, misses: 0, l2Hits: 0, l2Misses: 0, compulsoryMisses: 0, capacityMisses: 0, conflictMisses: 0, totalAccesses: 0, hitRate: 0, missRate: 0, l2HitRate: 0 } };
  }

  // L1 Setup
  const l1NumBlocks = cacheSize / blockSize;
  const l1NumSets = l1NumBlocks / associativity;
  let l1Cache = createCache(cacheSize, blockSize, associativity);

  // L2 Setup
  let l2Cache = null;
  let l2NumSets = 0;
  if (enableL2) {
    const l2NumBlocks = l2CacheSize / blockSize;
    l2NumSets = l2NumBlocks / l2Associativity;
    l2Cache = createCache(l2CacheSize, blockSize, l2Associativity);
  }

  // Shadow Cache (Fully Associative LRU with same number of L1 blocks) for 3C classification
  let shadowCache = Array(l1NumBlocks).fill(null).map(() => ({ valid: false, blockAddr: null, lastUsed: 0 }));
  let seenBlocks = new Set();

  let history = [];
  let hits = 0, misses = 0, l2Hits = 0, l2Misses = 0;
  let compulsoryMisses = 0, capacityMisses = 0, conflictMisses = 0;
  let globalCounter = 0;

  // Memory access frequency map for heatmap
  const accessFrequency = new Map();

  addresses.forEach((address, accessIdx) => {
    globalCounter++;

    // Track frequency
    const blockAddr = Math.floor(address / blockSize);
    accessFrequency.set(blockAddr, (accessFrequency.get(blockAddr) || 0) + 1);

    const l1Index = blockAddr % l1NumSets;
    const l1Tag = Math.floor(blockAddr / l1NumSets);

    // Real address decomposition
    const decomposition = decomposeAddress(address, blockSize, l1NumSets);

    // --- Shadow Cache (Fully Associative LRU) ---
    let shadowHit = false;
    for (let i = 0; i < l1NumBlocks; i++) {
      if (shadowCache[i].valid && shadowCache[i].blockAddr === blockAddr) {
        shadowHit = true;
        shadowCache[i].lastUsed = globalCounter;
        break;
      }
    }
    if (!shadowHit) {
      let replaceIdx = 0;
      let minUsed = Infinity;
      let foundEmpty = false;
      for (let i = 0; i < l1NumBlocks; i++) {
        if (!shadowCache[i].valid) { replaceIdx = i; foundEmpty = true; break; }
        if (shadowCache[i].lastUsed < minUsed) { minUsed = shadowCache[i].lastUsed; replaceIdx = i; }
      }
      shadowCache[replaceIdx] = { valid: true, blockAddr, lastUsed: globalCounter };
    }

    // --- L1 Access ---
    const l1Set = l1Cache[l1Index];
    let isL1Hit = false;
    let l1HitWay = -1;
    let missType = null;
    let evictedTag = null;

    for (let i = 0; i < associativity; i++) {
      if (l1Set[i].valid && l1Set[i].tag === l1Tag) {
        isL1Hit = true;
        l1HitWay = i;
        l1Set[i].lastUsed = globalCounter;
        hits++;
        break;
      }
    }

    let isL2Hit = false;
    let l2Index = -1;

    if (!isL1Hit) {
      misses++;

      // 3C Classification
      if (!seenBlocks.has(blockAddr)) {
        missType = 'Compulsory';
        compulsoryMisses++;
        seenBlocks.add(blockAddr);
      } else if (shadowHit) {
        missType = 'Conflict';
        conflictMisses++;
      } else {
        missType = 'Capacity';
        capacityMisses++;
      }

      // --- L2 Access ---
      if (enableL2) {
        l2Index = blockAddr % l2NumSets;
        const l2Tag = Math.floor(blockAddr / l2NumSets);
        const l2Set = l2Cache[l2Index];

        for (let i = 0; i < l2Associativity; i++) {
          if (l2Set[i].valid && l2Set[i].tag === l2Tag) {
            isL2Hit = true;
            l2Set[i].lastUsed = globalCounter;
            l2Hits++;
            break;
          }
        }

        if (!isL2Hit) {
          l2Misses++;
          // Insert into L2 (LRU)
          let emptyL2 = -1;
          for (let i = 0; i < l2Associativity; i++) {
            if (!l2Set[i].valid) { emptyL2 = i; break; }
          }
          if (emptyL2 !== -1) {
            l2Set[emptyL2] = { valid: true, tag: l2Tag, lastUsed: globalCounter };
          } else {
            let replaceWay = 0, minUsed = l2Set[0].lastUsed;
            for (let i = 1; i < l2Associativity; i++) {
              if (l2Set[i].lastUsed < minUsed) { minUsed = l2Set[i].lastUsed; replaceWay = i; }
            }
            l2Set[replaceWay] = { valid: true, tag: l2Tag, lastUsed: globalCounter };
          }
        }
      }

      // Insert into L1
      let emptyL1 = -1;
      for (let i = 0; i < associativity; i++) {
        if (!l1Set[i].valid) { emptyL1 = i; break; }
      }
      if (emptyL1 !== -1) {
        l1Set[emptyL1] = { valid: true, tag: l1Tag, lastUsed: globalCounter, insertedAt: globalCounter };
        l1HitWay = emptyL1;
      } else {
        let replaceWay = 0;
        if (replacementPolicy === 'LRU') {
          let minUsed = l1Set[0].lastUsed;
          for (let i = 1; i < associativity; i++) {
            if (l1Set[i].lastUsed < minUsed) { minUsed = l1Set[i].lastUsed; replaceWay = i; }
          }
        } else if (replacementPolicy === 'FIFO') {
          let minIns = l1Set[0].insertedAt;
          for (let i = 1; i < associativity; i++) {
            if (l1Set[i].insertedAt < minIns) { minIns = l1Set[i].insertedAt; replaceWay = i; }
          }
        }
        evictedTag = l1Set[replaceWay].tag;
        l1Set[replaceWay] = { valid: true, tag: l1Tag, lastUsed: globalCounter, insertedAt: globalCounter };
        l1HitWay = replaceWay;
      }
    }

    // Snapshot for first 300 accesses only (performance)
    let cacheSnapshot = null;
    let l2Snapshot = null;
    if (globalCounter <= 300) {
      cacheSnapshot = l1Cache.map(s => s.map(b => ({ ...b })));
      if (enableL2) l2Snapshot = l2Cache.map(s => s.map(b => ({ ...b })));
    }

    history.push({
      step: globalCounter,
      address,
      blockAddress: blockAddr,
      decomposition,
      isHit: isL1Hit,
      isL2Hit,
      l1Index,
      l2Index,
      l1HitWay,
      missType,
      evictedTag,
      codeLine: codeLineMap ? codeLineMap[accessIdx].codeLine : null,
      op: codeLineMap ? codeLineMap[accessIdx].op : 'READ',
      dataSource: isL1Hit ? 'L1' : (enableL2 && isL2Hit ? 'L2' : 'MAIN_MEMORY'),
      cacheSnapshot,
      l2Snapshot
    });
  });

  // Build heatmap data (sorted by frequency)
  const heatmapData = Array.from(accessFrequency.entries())
    .map(([block, count]) => ({ blockAddress: block, count, hex: '0x' + (block * blockSize).toString(16).toUpperCase() }))
    .sort((a, b) => b.count - a.count);

  // Working set size over time
  const workingSetOverTime = [];
  const wsSet = new Set();
  const sampleRate = Math.max(1, Math.floor(addresses.length / 100));
  addresses.forEach((addr, i) => {
    wsSet.add(Math.floor(addr / blockSize));
    if (i % sampleRate === 0 || i === addresses.length - 1) {
      workingSetOverTime.push({ access: i, uniqueBlocks: wsSet.size });
    }
  });

  // Cumulative hit rate over time
  const hitRateOverTime = [];
  let runHits = 0;
  addresses.forEach((_, i) => {
    if (history[i].isHit) runHits++;
    if (i % sampleRate === 0 || i === addresses.length - 1) {
      hitRateOverTime.push({ access: i, hitRate: (runHits / (i + 1)) * 100 });
    }
  });

  return {
    history,
    heatmapData,
    workingSetOverTime,
    hitRateOverTime,
    summary: {
      hits, misses, l2Hits, l2Misses,
      compulsoryMisses, capacityMisses, conflictMisses,
      totalAccesses: addresses.length,
      hitRate: addresses.length > 0 ? (hits / addresses.length) * 100 : 0,
      missRate: addresses.length > 0 ? (misses / addresses.length) * 100 : 0,
      l2HitRate: (l2Hits + l2Misses) > 0 ? (l2Hits / (l2Hits + l2Misses)) * 100 : 0,
      uniqueBlocks: seenBlocks.size,
      l1NumSets,
      l1NumBlocks,
      blockSize,
      associativity
    }
  };
};
