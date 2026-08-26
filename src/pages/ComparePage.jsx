import React, { useState } from 'react';
import { useCacheConfig } from '../store/CacheConfigContext';
import { simulateCache } from '../utils/cacheSimulator';
import classes from './ComparePage.module.css';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Play } from 'lucide-react';
import { Link } from 'react-router-dom';

const ComparePage = () => {
  const { config } = useCacheConfig();
  
  const [configA, setConfigA] = useState({ cacheSize: 1024, blockSize: config.blockSize, associativity: 1, replacementPolicy: 'LRU', enableL2: false, l2CacheSize: 4096, l2Associativity: 4 });
  const [configB, setConfigB] = useState({ cacheSize: 1024, blockSize: config.blockSize, associativity: 4, replacementPolicy: 'LRU', enableL2: false, l2CacheSize: 4096, l2Associativity: 4 });
  const [results, setResults] = useState(null);

  if (!config.rawInput) {
    return (
      <div className={classes.container} style={{ textAlign: 'center', paddingTop: '10vh' }}>
        <h2>No Workload Selected</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>Configure a workload first.</p>
        <Link to="/" className="btn-primary" style={{ textDecoration: 'none' }}>Go to Config</Link>
      </div>
    );
  }

  const handleChange = (setter) => (e) => {
    const { name, value, type, checked } = e.target;
    setter(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : (name === 'replacementPolicy' ? value : Number(value)) }));
  };

  const runComparison = () => {
    const fullA = { ...configA, rawInput: config.rawInput, addressFormat: config.addressFormat };
    const fullB = { ...configB, rawInput: config.rawInput, addressFormat: config.addressFormat };
    const trace = config.accessTrace || null;

    const resA = simulateCache(fullA, trace);
    const resB = simulateCache(fullB, trace);

    // Build comparative chart
    const len = Math.min(resA.hitRateOverTime.length, resB.hitRateOverTime.length);
    const chartData = [];
    for (let i = 0; i < len; i++) {
      chartData.push({
        access: resA.hitRateOverTime[i].access,
        'Config A': resA.hitRateOverTime[i].hitRate,
        'Config B': resB.hitRateOverTime[i].hitRate
      });
    }

    setResults({ resA, resB, chartData });
  };

  const renderConfigPanel = (label, cfg, onChange, color) => (
    <div className={`card ${classes.configPanel}`}>
      <h3 className={classes.panelTitle} style={{ color }}>{label}</h3>
      <div className={classes.formRow}>
        <div>
          <label className="label">Cache Size</label>
          <select name="cacheSize" value={cfg.cacheSize} onChange={onChange} className="input-field">
            <option value={512}>512B</option><option value={1024}>1KB</option><option value={2048}>2KB</option>
            <option value={4096}>4KB</option><option value={8192}>8KB</option><option value={16384}>16KB</option>
          </select>
        </div>
        <div>
          <label className="label">Block Size</label>
          <select name="blockSize" value={cfg.blockSize} onChange={onChange} className="input-field">
            <option value={8}>8B</option><option value={16}>16B</option><option value={32}>32B</option><option value={64}>64B</option>
          </select>
        </div>
      </div>
      <div className={classes.formRow}>
        <div>
          <label className="label">Associativity</label>
          <select name="associativity" value={cfg.associativity} onChange={onChange} className="input-field">
            <option value={1}>Direct Mapped</option><option value={2}>2-way</option><option value={4}>4-way</option><option value={8}>8-way</option>
          </select>
        </div>
        <div>
          <label className="label">Replacement</label>
          <select name="replacementPolicy" value={cfg.replacementPolicy} onChange={onChange} className="input-field">
            <option value="LRU">LRU</option><option value="FIFO">FIFO</option>
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <div className={classes.container}>
      <div className={classes.header}>
        <h2>A/B Architecture Comparison</h2>
        <p>Run the same workload against two cache configurations simultaneously.</p>
      </div>

      <div className={classes.configSetup}>
        {renderConfigPanel('Config A', configA, handleChange(setConfigA), '#0070f3')}
        {renderConfigPanel('Config B', configB, handleChange(setConfigB), '#f5a623')}
      </div>

      <div className={classes.compareAction}>
        <button className="btn-primary" onClick={runComparison} style={{ padding: '12px 32px', fontSize: '1rem' }}>
          <Play size={18} /> Run A/B Test
        </button>
      </div>

      {results && (
        <>
          <div className={classes.resultsGrid}>
            <div className={`card ${classes.resultCard}`}>
              <h4 style={{ color: '#0070f3' }}>Config A</h4>
              <div className={`${classes.bigValue} ${results.resA.summary.hitRate > results.resB.summary.hitRate ? classes.better : classes.worse}`}>
                {results.resA.summary.hitRate.toFixed(2)}%
              </div>
              <div className={classes.resultDetails}>
                <span>{results.resA.summary.hits} hits / {results.resA.summary.misses} misses</span>
                <span>3C: {results.resA.summary.compulsoryMisses}C / {results.resA.summary.capacityMisses}Cap / {results.resA.summary.conflictMisses}Con</span>
              </div>
            </div>
            <div className={`card ${classes.resultCard}`}>
              <h4 style={{ color: '#f5a623' }}>Config B</h4>
              <div className={`${classes.bigValue} ${results.resB.summary.hitRate > results.resA.summary.hitRate ? classes.better : classes.worse}`}>
                {results.resB.summary.hitRate.toFixed(2)}%
              </div>
              <div className={classes.resultDetails}>
                <span>{results.resB.summary.hits} hits / {results.resB.summary.misses} misses</span>
                <span>3C: {results.resB.summary.compulsoryMisses}C / {results.resB.summary.capacityMisses}Cap / {results.resB.summary.conflictMisses}Con</span>
              </div>
            </div>
          </div>

          <div className={`card ${classes.chartContainer}`}>
            <h3 style={{ padding: '1.5rem 1.5rem 0', fontSize: '0.95rem', color: 'var(--text-secondary)' }}>Hit Rate Convergence</h3>
            <div style={{ padding: '1rem 1.5rem 1.5rem', height: '350px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={results.chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="access" stroke="#666" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} stroke="#666" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#111', border: '1px solid #333' }} />
                  <Legend />
                  <Line type="monotone" dataKey="Config A" stroke="#0070f3" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="Config B" stroke="#f5a623" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ComparePage;
