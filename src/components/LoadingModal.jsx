import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Terminal } from 'lucide-react';
import classes from './LoadingModal.module.css';

const LoadingModal = ({ isOpen, onComplete, isABTest = false }) => {
  const [logs, setLogs] = useState([]);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setLogs([]);
      setProgress(0);
      return;
    }

    const sequence = isABTest ? [
      { text: "> Initializing Dual-Architecture Profiler...", delay: 200, prog: 10 },
      { text: "> Allocating Main Memory Grids...", delay: 500, prog: 25 },
      { text: "> Booting Cache Architecture A...", delay: 900, prog: 40 },
      { text: "> Booting Cache Architecture B...", delay: 1200, prog: 55 },
      { text: "> Compiling Workload Code...", delay: 1600, prog: 70 },
      { text: "> Tracing Memory Access Strides...", delay: 2100, prog: 85 },
      { text: "> Preparing Telemetry Channels...", delay: 2600, prog: 95 },
      { text: "> DONE. Launching Dashboard.", delay: 3000, prog: 100 }
    ] : [
      { text: "> Initializing Hardware Profiler Core...", delay: 200, prog: 10 },
      { text: "> Booting L1 Cache Controller...", delay: 500, prog: 30 },
      { text: "> Booting L2 Cache Controller...", delay: 900, prog: 45 },
      { text: "> Compiling Target Workload...", delay: 1400, prog: 65 },
      { text: "> Tracing 3 C's Miss Patterns...", delay: 1900, prog: 80 },
      { text: "> Pre-computing Telemetry Data...", delay: 2400, prog: 95 },
      { text: "> DONE. Launching Dashboard.", delay: 2800, prog: 100 }
    ];

    const timeouts = sequence.map((step) => 
      setTimeout(() => {
        setLogs(prev => [...prev, step.text]);
        setProgress(step.prog);
        if (step.prog === 100) {
          setTimeout(onComplete, 300); // small delay after reaching 100%
        }
      }, step.delay)
    );

    return () => timeouts.forEach(clearTimeout);
  }, [isOpen, onComplete, isABTest]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          className={classes.overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div 
            className={classes.modal}
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: -20 }}
          >
            <div className={classes.header}>
              <Terminal size={18} color="var(--text-secondary)"/>
              <h3>Profiling Analysis Sequence</h3>
            </div>
            <div className={classes.body}>
              <div className={classes.terminal}>
                {logs.map((log, i) => (
                  <div key={i} className={classes.logLine}>{log}</div>
                ))}
              </div>
              <div className={classes.progressBarContainer}>
                <div className={classes.progressBar} style={{ width: `${progress}%` }}></div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default LoadingModal;
