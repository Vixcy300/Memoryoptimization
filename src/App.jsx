import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { CacheConfigProvider } from './store/CacheConfigContext';
import Navbar from './components/Navbar';
import ConfigPage from './pages/ConfigPage';
import SimulationPage from './pages/SimulationPage';
import AnalysisPage from './pages/AnalysisPage';
import ComparePage from './pages/ComparePage';

function App() {
  return (
    <CacheConfigProvider>
      <Router>
        <div className="app-container">
          <Navbar />
          <main>
            <Routes>
              <Route path="/" element={<ConfigPage />} />
              <Route path="/simulation" element={<SimulationPage />} />
              <Route path="/analysis" element={<AnalysisPage />} />
              <Route path="/compare" element={<ComparePage />} />
            </Routes>
          </main>
        </div>
      </Router>
    </CacheConfigProvider>
  );
}

export default App;
