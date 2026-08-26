import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { useCacheConfig } from '../store/CacheConfigContext';
import { Cpu, Code2, Play, Layers, Upload, FileText } from 'lucide-react';
import classes from './ConfigPage.module.css';
import { useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { workloads } from '../utils/workloadGenerator';

const ConfigPage = () => {
  const { config, setConfig } = useCacheConfig();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [customAddresses, setCustomAddresses] = useState('');

  useEffect(() => {
    if (!config.codeSnippet) {
      handleWorkloadChange({ target: { value: 'matrix-unoptimized' } });
    }
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setConfig((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : (name === 'replacementPolicy' || name === 'addressFormat' || name === 'workloadType' ? value : Number(value))
    }));
  };

  const handleWorkloadChange = (e) => {
    const type = e.target.value;
    const workload = workloads[type];

    if (type === 'custom') {
      setConfig(prev => ({
        ...prev,
        workloadType: type,
        codeSnippet: workload.code,
        rawInput: customAddresses,
        accessTrace: null
      }));
      return;
    }

    const trace = workload.generateWithTrace();
    const addresses = trace.map(a => a.address);
    const rawStr = addresses.map(a => '0x' + a.toString(16).toUpperCase()).join(', ');

    setConfig(prev => ({
      ...prev,
      workloadType: type,
      codeSnippet: workload.code,
      rawInput: rawStr,
      accessTrace: trace
    }));
  };

  const handleEditorChange = (value) => {
    setConfig(prev => ({ ...prev, codeSnippet: value }));
  };

  const handleCustomAddressChange = (e) => {
    const val = e.target.value;
    setCustomAddresses(val);
    if (config.workloadType === 'custom') {
      setConfig(prev => ({ ...prev, rawInput: val, accessTrace: null }));
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target.result;
      setCustomAddresses(text);
      setConfig(prev => ({
        ...prev,
        workloadType: 'custom',
        codeSnippet: `// Loaded from file: ${file.name}\n// ${text.split(/[\s,\n]+/).filter(Boolean).length} addresses parsed`,
        rawInput: text,
        accessTrace: null
      }));
    };
    reader.readAsText(file);
  };

  const startSimulation = () => {
    if (!config.rawInput || !config.rawInput.trim()) {
      alert('No memory addresses to simulate. Select a workload or enter custom addresses.');
      return;
    }
    navigate('/simulation');
  };

  return (
    <motion.div
      className={classes.container}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className={classes.header}>
        <h2>Cache Profiler Configuration</h2>
        <p>Configure your cache hierarchy and select a workload to analyze.</p>
      </div>

      <div className={classes.grid}>
        {/* Left column: Hardware config */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className={`card ${classes.card}`}>
            <div className={classes.cardHeader}>
              <Cpu className={classes.icon} size={20} />
              <h3>L1 Cache</h3>
            </div>
            <div className={classes.formGrid}>
              <div className={classes.formGroup}>
                <label className="label">Cache Size</label>
                <select name="cacheSize" value={config.cacheSize} onChange={handleChange} className="input-field">
                  <option value={512}>512 B</option>
                  <option value={1024}>1 KB</option>
                  <option value={2048}>2 KB</option>
                  <option value={4096}>4 KB</option>
                  <option value={8192}>8 KB</option>
                  <option value={16384}>16 KB</option>
                  <option value={32768}>32 KB</option>
                </select>
              </div>
              <div className={classes.formGroup}>
                <label className="label">Block Size</label>
                <select name="blockSize" value={config.blockSize} onChange={handleChange} className="input-field">
                  <option value={8}>8 B</option>
                  <option value={16}>16 B</option>
                  <option value={32}>32 B</option>
                  <option value={64}>64 B</option>
                  <option value={128}>128 B</option>
                </select>
              </div>
              <div className={classes.formGroup}>
                <label className="label">Associativity</label>
                <select name="associativity" value={config.associativity} onChange={handleChange} className="input-field">
                  <option value={1}>Direct Mapped</option>
                  <option value={2}>2-way Set</option>
                  <option value={4}>4-way Set</option>
                  <option value={8}>8-way Set</option>
                </select>
              </div>
              <div className={classes.formGroup}>
                <label className="label">Replacement Policy</label>
                <select name="replacementPolicy" value={config.replacementPolicy} onChange={handleChange} className="input-field">
                  <option value="LRU">LRU</option>
                  <option value="FIFO">FIFO</option>
                </select>
              </div>
            </div>
            {/* Live cache geometry readout */}
            <div className={classes.geometryReadout}>
              <span>Sets: {(config.cacheSize / config.blockSize) / config.associativity}</span>
              <span>Blocks: {config.cacheSize / config.blockSize}</span>
              <span>Offset bits: {Math.log2(config.blockSize)}</span>
              <span>Index bits: {Math.log2((config.cacheSize / config.blockSize) / config.associativity)}</span>
              <span>Tag bits: {32 - Math.log2(config.blockSize) - Math.log2((config.cacheSize / config.blockSize) / config.associativity)}</span>
            </div>
          </div>

          <div className={`card ${classes.card}`}>
            <div className={classes.cardHeader}>
              <Layers className={classes.icon} size={20} />
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                <h3>L2 Cache</h3>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input type="checkbox" name="enableL2" checked={config.enableL2} onChange={handleChange} />
                  Enable
                </label>
              </div>
            </div>
            <div className={classes.formGrid} style={{ opacity: config.enableL2 ? 1 : 0.4, pointerEvents: config.enableL2 ? 'auto' : 'none' }}>
              <div className={classes.formGroup}>
                <label className="label">Cache Size</label>
                <select name="l2CacheSize" value={config.l2CacheSize} onChange={handleChange} className="input-field">
                  <option value={4096}>4 KB</option>
                  <option value={16384}>16 KB</option>
                  <option value={32768}>32 KB</option>
                  <option value={65536}>64 KB</option>
                  <option value={131072}>128 KB</option>
                  <option value={262144}>256 KB</option>
                </select>
              </div>
              <div className={classes.formGroup}>
                <label className="label">Associativity</label>
                <select name="l2Associativity" value={config.l2Associativity} onChange={handleChange} className="input-field">
                  <option value={4}>4-way Set</option>
                  <option value={8}>8-way Set</option>
                  <option value={16}>16-way Set</option>
                </select>
              </div>
            </div>
          </div>

          {/* Custom Address Input */}
          {config.workloadType === 'custom' && (
            <div className={`card ${classes.card}`}>
              <div className={classes.cardHeader}>
                <FileText className={classes.icon} size={20} />
                <h3>Custom Addresses</h3>
                <button className="btn-secondary" style={{ marginLeft: 'auto' }} onClick={() => fileInputRef.current?.click()}>
                  <Upload size={14} /> Upload .txt
                </button>
                <input ref={fileInputRef} type="file" accept=".txt,.csv" style={{ display: 'none' }} onChange={handleFileUpload} />
              </div>
              <textarea
                className={classes.addressTextarea}
                placeholder="Enter hex addresses separated by commas, spaces, or newlines: &#10;0x1000, 0x1004, 0x1008, 0x2000 ..."
                value={customAddresses}
                onChange={handleCustomAddressChange}
                rows={6}
              />
            </div>
          )}
        </div>

        {/* Right column: Workload + Editor */}
        <div className={`card ${classes.card} ${classes.editorCard}`}>
          <div className={classes.cardHeader}>
            <Code2 className={classes.icon} size={20} />
            <h3>Target Workload</h3>
            <div style={{ marginLeft: 'auto', width: '220px' }}>
              <select value={config.workloadType} onChange={handleWorkloadChange} className="input-field">
                <option value="sequential">Sequential Traversal</option>
                <option value="matrix-unoptimized">Matrix Multiply (Unoptimized)</option>
                <option value="matrix-tiled">Matrix Multiply (Tiled)</option>
                <option value="image-blur">Image Blur Filter</option>
                <option value="linked-list">Linked List Traversal</option>
                <option value="custom">Custom Address Trace</option>
              </select>
            </div>
          </div>
          <div className={classes.editorWrapper}>
            <Editor
              height="100%"
              defaultLanguage="cpp"
              theme="vs-dark"
              value={config.codeSnippet}
              onChange={handleEditorChange}
              options={{ minimap: { enabled: false }, fontSize: 13, fontFamily: 'Fira Code, monospace', scrollBeyondLastLine: false, padding: { top: 16 }, readOnly: config.workloadType !== 'custom' }}
            />
          </div>
          <div className={classes.editorFooter}>
            <span>{config.rawInput ? config.rawInput.split(/[\s,]+/).filter(Boolean).length : 0} memory accesses</span>
          </div>
        </div>
      </div>

      <div className={classes.footer}>
        <button onClick={startSimulation} className="btn-primary" style={{ padding: '10px 24px' }}>
          <Play size={16} /> Run Profiler
        </button>
      </div>
    </motion.div>
  );
};

export default ConfigPage;
