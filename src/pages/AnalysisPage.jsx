import React, { useMemo, useState } from 'react';
import { useCacheConfig } from '../store/CacheConfigContext';
import { simulateCache } from '../utils/cacheSimulator';
import classes from './AnalysisPage.module.css';
import { Link } from 'react-router-dom';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  BarChart, Bar
} from 'recharts';
import { AlertCircle, Lightbulb, Zap, Download, Calculator } from 'lucide-react';

const AnalysisPage = () => {
  const { config } = useCacheConfig();
  const [l1HitTime, setL1HitTime] = useState(1);
  const [l2HitTime, setL2HitTime] = useState(10);
  const [memTime, setMemTime] = useState(100);

  const simulationData = useMemo(() => {
    if (config.rawInput) return simulateCache(config, config.accessTrace || null);
    return null;
  }, [config]);

  if (!simulationData || simulationData.summary.totalAccesses === 0) {
    return (
      <div className={classes.container} style={{ textAlign: 'center', paddingTop: '10vh' }}>
        <h2>No Profile Data</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>Run a workload first.</p>
        <Link to="/" className="btn-primary" style={{ textDecoration: 'none' }}>Go to Config</Link>
      </div>
    );
  }

  const { summary, heatmapData, workingSetOverTime, hitRateOverTime } = simulationData;

  // 3C Pie data
  const pieData = [
    { name: 'Compulsory', value: summary.compulsoryMisses, color: '#0070f3' },
    { name: 'Capacity', value: summary.capacityMisses, color: '#f5a623' },
    { name: 'Conflict', value: summary.conflictMisses, color: '#ff0080' }
  ].filter(d => d.value > 0);

  // AMAT calculation
  const l1MissRate = summary.missRate / 100;
  const l2MissRate = config.enableL2 ? (1 - summary.l2HitRate / 100) : 1;
  const amat = config.enableL2
    ? l1HitTime + l1MissRate * (l2HitTime + l2MissRate * memTime)
    : l1HitTime + l1MissRate * memTime;

  // Heuristic insights
  let dominantMiss = 'Compulsory';
  let maxMiss = summary.compulsoryMisses;
  if (summary.capacityMisses > maxMiss) { dominantMiss = 'Capacity'; maxMiss = summary.capacityMisses; }
  if (summary.conflictMisses > maxMiss) { dominantMiss = 'Conflict'; }

  let insights = [];
  if (summary.missRate < 5) {
    insights.push({ type: 'success', icon: <Lightbulb size={18} />, title: 'Excellent Performance', text: `Hit rate of ${summary.hitRate.toFixed(1)}% — the working set (${summary.uniqueBlocks} blocks) fits well within L1.` });
  } else {
    if (dominantMiss === 'Compulsory') {
      insights.push({ type: 'info', icon: <Lightbulb size={18} />, title: 'Cold Start Misses Dominate', text: `${summary.compulsoryMisses} first-time accesses to unique blocks.\nFix: Increase block size to prefetch adjacent data (spatial locality). Current: ${config.blockSize}B.` });
    }
    if (dominantMiss === 'Capacity') {
      insights.push({ type: 'warning', icon: <AlertCircle size={18} />, title: 'Working Set Exceeds Cache', text: `Working set: ${summary.uniqueBlocks} blocks × ${config.blockSize}B = ${summary.uniqueBlocks * config.blockSize}B.\nL1 capacity: ${config.cacheSize}B (${summary.l1NumBlocks} blocks).\nFix: Increase cache size or apply loop tiling to reduce active working set.` });
    }
    if (dominantMiss === 'Conflict') {
      insights.push({ type: 'danger', icon: <Zap size={18} />, title: 'Set Conflicts', text: `Cache has capacity for the working set but addresses collide in the same sets.\n${summary.conflictMisses} conflict misses with ${config.associativity}-way associativity.\nFix: Increase associativity or change data alignment.` });
    }
  }

  if (config.enableL2) {
    insights.push({ type: 'info', icon: <Lightbulb size={18} />, title: 'L2 Effectiveness', text: `L2 absorbed ${summary.l2Hits} of ${summary.misses} L1 misses (${summary.l2HitRate.toFixed(1)}% L2 hit rate).\n${summary.l2Misses} accesses went to main memory.` });
  }

  // Top 10 hottest blocks for bar chart
  const hotBlocks = heatmapData.slice(0, 15);

  // Export report
  const exportReport = () => {
    const lines = [
      'Cache Profiler Report',
      '=====================',
      '',
      `Workload: ${config.workloadType}`,
      `L1: ${config.cacheSize}B, ${config.blockSize}B blocks, ${config.associativity}-way, ${config.replacementPolicy}`,
      config.enableL2 ? `L2: ${config.l2CacheSize}B, ${config.l2Associativity}-way` : 'L2: Disabled',
      '',
      'Summary',
      '-------',
      `Total Accesses: ${summary.totalAccesses}`,
      `L1 Hit Rate: ${summary.hitRate.toFixed(2)}%`,
      `L1 Miss Rate: ${summary.missRate.toFixed(2)}%`,
      `L2 Hit Rate: ${summary.l2HitRate.toFixed(2)}%`,
      '',
      '3C Miss Classification',
      '----------------------',
      `Compulsory: ${summary.compulsoryMisses}`,
      `Capacity: ${summary.capacityMisses}`,
      `Conflict: ${summary.conflictMisses}`,
      '',
      'AMAT Calculation',
      '----------------',
      `L1 Hit Time: ${l1HitTime} cycles`,
      `L2 Hit Time: ${l2HitTime} cycles`,
      `Memory Time: ${memTime} cycles`,
      `AMAT: ${amat.toFixed(2)} cycles`,
      '',
      `Unique Blocks Accessed: ${summary.uniqueBlocks}`,
      `Working Set Size: ${summary.uniqueBlocks * config.blockSize} bytes`,
      '',
      'Top Hottest Memory Blocks',
      '-------------------------',
      ...hotBlocks.map(b => `${b.hex}: ${b.count} accesses`)
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cache_report_${config.workloadType}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={classes.container}>
      <div className={classes.header}>
        <div>
          <h2>Optimization Insights</h2>
          <p>Quantitative analysis with real data from your profiling run</p>
        </div>
        <button className="btn-secondary" onClick={exportReport}>
          <Download size={16} /> Export Report
        </button>
      </div>

      {/* Summary Stats */}
      <div className={classes.statsGrid}>
        <div className={`card ${classes.statCard}`}>
          <span className={classes.statLabel}>Total Accesses</span>
          <span className={classes.statValue}>{summary.totalAccesses.toLocaleString()}</span>
        </div>
        <div className={`card ${classes.statCard}`}>
          <span className={classes.statLabel}>L1 Hit Rate</span>
          <span className={`${classes.statValue} ${classes.hit}`}>{summary.hitRate.toFixed(2)}%</span>
        </div>
        <div className={`card ${classes.statCard}`}>
          <span className={classes.statLabel}>L1 Miss Rate</span>
          <span className={`${classes.statValue} ${classes.miss}`}>{summary.missRate.toFixed(2)}%</span>
        </div>
        <div className={`card ${classes.statCard}`}>
          <span className={classes.statLabel}>Unique Blocks</span>
          <span className={classes.statValue}>{summary.uniqueBlocks}</span>
        </div>
      </div>

      {/* Row 1: 3C Pie + AMAT Calculator */}
      <div className={classes.row2}>
        <div className={`card ${classes.chartCard}`}>
          <h3 className={classes.cardTitle}>3 C's Miss Classification</h3>
          {summary.misses === 0 ? (
            <div className={classes.emptyState}>Zero misses!</div>
          ) : (
            <div style={{ width: '100%', height: '220px' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={pieData} innerRadius={55} outerRadius={75} paddingAngle={5} dataKey="value">
                    {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#111', border: '1px solid #333' }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className={classes.legendGrid}>
            <span><span style={{ color: '#0070f3' }}>■</span> Compulsory: {summary.compulsoryMisses}</span>
            <span><span style={{ color: '#f5a623' }}>■</span> Capacity: {summary.capacityMisses}</span>
            <span><span style={{ color: '#ff0080' }}>■</span> Conflict: {summary.conflictMisses}</span>
          </div>
        </div>

        <div className={`card ${classes.amatCard}`}>
          <h3 className={classes.cardTitle}><Calculator size={16} /> AMAT Calculator</h3>
          <div className={classes.amatInputs}>
            <div className={classes.amatField}>
              <label className="label">L1 Hit Time (cycles)</label>
              <input type="number" className="input-field" value={l1HitTime} onChange={e => setL1HitTime(Number(e.target.value))} min={1} />
            </div>
            {config.enableL2 && (
              <div className={classes.amatField}>
                <label className="label">L2 Hit Time (cycles)</label>
                <input type="number" className="input-field" value={l2HitTime} onChange={e => setL2HitTime(Number(e.target.value))} min={1} />
              </div>
            )}
            <div className={classes.amatField}>
              <label className="label">Memory Time (cycles)</label>
              <input type="number" className="input-field" value={memTime} onChange={e => setMemTime(Number(e.target.value))} min={1} />
            </div>
          </div>
          <div className={classes.amatFormula}>
            <div className={classes.amatFormulaText}>
              AMAT = {l1HitTime} + {(l1MissRate).toFixed(3)} × ({config.enableL2 ? `${l2HitTime} + ${l2MissRate.toFixed(3)} × ${memTime}` : memTime})
            </div>
            <div className={classes.amatResult}>
              = <strong>{amat.toFixed(2)} cycles</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Hit Rate Over Time + Working Set */}
      <div className={classes.row2}>
        <div className={`card ${classes.chartCard}`}>
          <h3 className={classes.cardTitle}>Hit Rate Over Time</h3>
          <div style={{ width: '100%', height: '200px' }}>
            <ResponsiveContainer>
              <LineChart data={hitRateOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="access" stroke="#666" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} stroke="#666" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#111', border: '1px solid #333' }} />
                <Line type="monotone" dataKey="hitRate" stroke="var(--accent-primary)" strokeWidth={2} dot={false} name="Hit Rate (%)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className={`card ${classes.chartCard}`}>
          <h3 className={classes.cardTitle}>Working Set Growth</h3>
          <div style={{ width: '100%', height: '200px' }}>
            <ResponsiveContainer>
              <LineChart data={workingSetOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="access" stroke="#666" tick={{ fontSize: 11 }} />
                <YAxis stroke="#666" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#111', border: '1px solid #333' }} />
                <Line type="stepAfter" dataKey="uniqueBlocks" stroke="#51cf66" strokeWidth={2} dot={false} name="Unique Blocks" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Memory Hotspot Bar Chart */}
      <div className={`card ${classes.chartCard}`} style={{ padding: '1.5rem' }}>
        <h3 className={classes.cardTitle}>Memory Access Hotspots (Top 15 Blocks)</h3>
        <div style={{ width: '100%', height: '200px' }}>
          <ResponsiveContainer>
            <BarChart data={hotBlocks}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="hex" stroke="#666" tick={{ fontSize: 10 }} angle={-45} textAnchor="end" height={60} />
              <YAxis stroke="#666" tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#111', border: '1px solid #333' }} />
              <Bar dataKey="count" fill="var(--accent-primary)" name="Access Count" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Insights */}
      <div className={classes.insightsSection}>
        <h3 className={classes.cardTitle}>Heuristic Recommendations</h3>
        <div className={classes.insightsList}>
          {insights.map((ins, i) => (
            <div key={i} className={`${classes.insightAlert} ${classes[ins.type]}`}>
              <div className={classes.alertHeader}>{ins.icon} <strong>{ins.title}</strong></div>
              <div className={classes.alertBody}>{ins.text}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AnalysisPage;
