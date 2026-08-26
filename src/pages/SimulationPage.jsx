import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useCacheConfig } from '../store/CacheConfigContext';
import { simulateCache } from '../utils/cacheSimulator';
import { Play, Pause, SkipForward, RotateCcw, Cpu, Database, Layers, ChevronRight } from 'lucide-react';
import classes from './SimulationPage.module.css';
import { Link } from 'react-router-dom';

const SimulationPage = () => {
  const { config } = useCacheConfig();

  const simulationData = useMemo(() => {
    if (config.rawInput) return simulateCache(config, config.accessTrace || null);
    return null;
  }, [config]);

  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(200);
  const logRef = useRef(null);

  useEffect(() => {
    if (simulationData) setStepIdx(0);
  }, [simulationData]);

  useEffect(() => {
    if (!playing || !simulationData) return;
    if (stepIdx >= simulationData.history.length - 1) { setPlaying(false); return; }
    const timer = setTimeout(() => setStepIdx(i => i + 1), speed);
    return () => clearTimeout(timer);
  }, [playing, stepIdx, simulationData, speed]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [stepIdx]);

  if (!simulationData || simulationData.history.length === 0) {
    return (
      <div className={classes.container} style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '80vh' }}>
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ marginBottom: '1rem' }}>No Data</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>Configure a workload first.</p>
          <Link to="/" className="btn-primary" style={{ textDecoration: 'none' }}>Go to Config</Link>
        </div>
      </div>
    );
  }

  const { history } = simulationData;
  const step = history[stepIdx];
  const total = history.length;

  // Running stats
  let hits = 0, l1Misses = 0, l2Hits = 0;
  for (let i = 0; i <= stepIdx; i++) {
    if (history[i].isHit) hits++;
    else {
      l1Misses++;
      if (history[i].isL2Hit) l2Hits++;
    }
  }
  const hitRate = ((hits / (stepIdx + 1)) * 100).toFixed(1);

  // Code lines with real highlight
  const codeLines = config.codeSnippet ? config.codeSnippet.split('\n') : [];

  return (
    <div className={classes.container}>
      {/* Transport Controls */}
      <div className={classes.topBar}>
        <div className={classes.controls}>
          <button className="btn-primary" onClick={() => setPlaying(!playing)}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button className="btn-secondary" onClick={() => { setPlaying(false); setStepIdx(Math.min(stepIdx + 1, total - 1)); }}>
            <SkipForward size={16} /> Step
          </button>
          <button className="btn-secondary" onClick={() => { setPlaying(false); setStepIdx(0); }}>
            <RotateCcw size={16} /> Reset
          </button>
          <div className={classes.speedControl}>
            <span>Speed</span>
            <input type="range" min="10" max="500" step="10" value={500 - speed} onChange={e => setSpeed(500 - Number(e.target.value))} />
          </div>
        </div>
        <div className={classes.progress}>
          <span>{stepIdx + 1} / {total}</span>
          <div className={classes.progressBar}><div className={classes.progressFill} style={{ width: `${((stepIdx + 1) / total) * 100}%` }}></div></div>
        </div>
      </div>

      <div className={classes.mainGrid}>
        {/* Column 1: Address Decomposition + Cache State */}
        <div className={classes.col1}>
          {/* Real Address Decomposition */}
          <div className={`card ${classes.decompCard}`}>
            <div className={classes.panelHeader}>Address Decomposition</div>
            <div className={classes.decompContent}>
              <div className={classes.decompAddr}>
                <span className={classes.decompLabel}>Address:</span>
                <span className={classes.decompHex}>{step.decomposition.hex}</span>
              </div>
              <div className={classes.bitField}>
                <div className={classes.bitTag} title={`Tag: ${step.decomposition.tagBits} bits`}>
                  {step.decomposition.tagBin}
                </div>
                <div className={classes.bitIndex} title={`Index: ${step.decomposition.indexBits} bits`}>
                  {step.decomposition.indexBin}
                </div>
                <div className={classes.bitOffset} title={`Offset: ${step.decomposition.offsetBits} bits`}>
                  {step.decomposition.offsetBin}
                </div>
              </div>
              <div className={classes.bitLabels}>
                <span style={{ color: '#ff6b6b' }}>Tag ({step.decomposition.tagBits}b)</span>
                <span style={{ color: '#51cf66' }}>Index ({step.decomposition.indexBits}b)</span>
                <span style={{ color: '#74c0fc' }}>Offset ({step.decomposition.offsetBits}b)</span>
              </div>
              <div className={classes.decompValues}>
                <span>Tag: {step.decomposition.tag} → Set: {step.l1Index}</span>
                <span>{step.op}</span>
              </div>
            </div>
          </div>

          {/* Data Path Visualization */}
          <div className={`card ${classes.dataPathCard}`}>
            <div className={classes.panelHeader}>Data Path</div>
            <div className={classes.dataPath}>
              <div className={`${classes.pathNode} ${step.dataSource === 'L1' ? classes.pathActive : ''}`}>
                <Cpu size={16} /> L1 Cache
                <span className={step.isHit ? classes.pathHit : classes.pathMiss}>
                  {step.isHit ? 'HIT' : 'MISS'}
                </span>
              </div>
              <ChevronRight size={16} className={classes.pathArrow} />
              {config.enableL2 && (
                <>
                  <div className={`${classes.pathNode} ${step.dataSource === 'L2' ? classes.pathActive : ''} ${step.isHit ? classes.pathSkipped : ''}`}>
                    <Layers size={16} /> L2 Cache
                    {!step.isHit && <span className={step.isL2Hit ? classes.pathHit : classes.pathMiss}>
                      {step.isL2Hit ? 'HIT' : 'MISS'}
                    </span>}
                  </div>
                  <ChevronRight size={16} className={classes.pathArrow} />
                </>
              )}
              <div className={`${classes.pathNode} ${step.dataSource === 'MAIN_MEMORY' ? classes.pathActive : ''} ${step.dataSource !== 'MAIN_MEMORY' ? classes.pathSkipped : ''}`}>
                <Database size={16} /> DRAM
                {step.dataSource === 'MAIN_MEMORY' && <span className={classes.pathFetch}>FETCH</span>}
              </div>
            </div>
          </div>

          {/* L1 Cache State */}
          {step.cacheSnapshot && (
            <div className={`card ${classes.cacheStateCard}`}>
              <div className={classes.panelHeader}>L1 Cache State (Set-Associative View)</div>
              <div className={classes.cacheTable}>
                <div className={classes.cacheHeaderRow}>
                  <span className={classes.cacheColSet}>Set</span>
                  {Array.from({ length: config.associativity }, (_, i) => (
                    <span key={i} className={classes.cacheColWay}>Way {i}</span>
                  ))}
                </div>
                {step.cacheSnapshot.map((set, sIdx) => (
                  <div key={sIdx} className={`${classes.cacheRow} ${sIdx === step.l1Index ? classes.cacheRowActive : ''}`}>
                    <span className={classes.cacheColSet}>{sIdx}</span>
                    {set.map((block, wIdx) => {
                      const isTarget = sIdx === step.l1Index && wIdx === step.l1HitWay;
                      return (
                        <span key={wIdx} className={`${classes.cacheColWay} ${classes.cacheBlock} ${block.valid ? classes.blockValid : ''} ${isTarget && step.isHit ? classes.blockHit : ''} ${isTarget && !step.isHit ? classes.blockMiss : ''}`}>
                          {block.valid ? `T:${block.tag}` : '—'}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Column 2: Code Trace + Access Log + Stats */}
        <div className={classes.col2}>
          {/* Live Stats */}
          <div className={classes.statsRow}>
            <div className={`card ${classes.statBox}`}><span className={classes.statLabel}>L1 Hit Rate</span><span className={classes.statVal} style={{ color: 'var(--success)' }}>{hitRate}%</span></div>
            <div className={`card ${classes.statBox}`}><span className={classes.statLabel}>L1 Hits</span><span className={classes.statVal}>{hits}</span></div>
            <div className={`card ${classes.statBox}`}><span className={classes.statLabel}>L1 Misses</span><span className={classes.statVal} style={{ color: 'var(--danger)' }}>{l1Misses}</span></div>
            {config.enableL2 && <div className={`card ${classes.statBox}`}><span className={classes.statLabel}>L2 Hits</span><span className={classes.statVal} style={{ color: '#f5a623' }}>{l2Hits}</span></div>}
          </div>

          {/* Real Code Trace */}
          <div className={`card ${classes.codePanel}`}>
            <div className={classes.panelHeader}>Source Code Trace</div>
            <div className={classes.codeContent}>
              {codeLines.map((line, i) => (
                <div key={i} className={`${classes.codeLine} ${step.codeLine === i ? classes.codeLineActive : ''}`}>
                  <span className={classes.lineNum}>{i + 1}</span>
                  <span className={classes.lineText}>{line}</span>
                  {step.codeLine === i && <span className={classes.lineMarker}>◄ {step.op}</span>}
                </div>
              ))}
            </div>
          </div>

          {/* Access Log */}
          <div className={`card ${classes.logPanel}`}>
            <div className={classes.panelHeader}>Access Log (last 50)</div>
            <div className={classes.logContent} ref={logRef}>
              {history.slice(Math.max(0, stepIdx - 49), stepIdx + 1).map((h, i) => (
                <div key={i} className={classes.logEntry}>
                  <span className={classes.logStep}>#{h.step}</span>
                  <span className={classes.logAddr}>{h.decomposition.hex}</span>
                  <span className={classes.logOp}>{h.op}</span>
                  <span className={h.isHit ? classes.logHit : (h.isL2Hit ? classes.logL2Hit : classes.logMiss)}>
                    {h.isHit ? 'L1 HIT' : (h.isL2Hit ? 'L2 HIT' : 'MISS')}
                  </span>
                  {h.missType && <span className={classes.logMissType}>{h.missType}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SimulationPage;
