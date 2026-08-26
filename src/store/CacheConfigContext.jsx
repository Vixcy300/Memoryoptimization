import React, { createContext, useState, useContext } from 'react';

const CacheConfigContext = createContext();

export const useCacheConfig = () => useContext(CacheConfigContext);

export const CacheConfigProvider = ({ children }) => {
  const [config, setConfig] = useState({
    // L1 Cache
    cacheSize: 1024,
    blockSize: 16,
    associativity: 2,
    replacementPolicy: 'LRU',
    
    // L2 Cache
    enableL2: true,
    l2CacheSize: 16384,
    l2Associativity: 4,
    
    // Workload
    workloadType: 'sequential',
    codeSnippet: '',
    rawInput: '',
    addressFormat: 'Hexadecimal',
    accessTrace: null  // Array of {address, codeLine, op} from workload generator
  });

  return (
    <CacheConfigContext.Provider value={{ config, setConfig }}>
      {children}
    </CacheConfigContext.Provider>
  );
};
