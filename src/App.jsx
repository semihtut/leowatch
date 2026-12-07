import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/layout/Layout';
import LandingPage from './pages/LandingPage';
import Dashboard from './pages/Dashboard';
import BriefingPage from './pages/BriefingPage';
import ThreatPulse from './pages/ThreatPulse';
import Favorites from './pages/Favorites';
import Archive from './pages/Archive';
import About from './pages/About';
import Platforms from './pages/Platforms';
import PlatformPage from './pages/PlatformPage';

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route element={<Layout />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="pulse" element={<ThreatPulse />} />
            <Route path="favorites" element={<Favorites />} />
            <Route path="briefing/:id" element={<BriefingPage />} />
            <Route path="archive" element={<Archive />} />
            <Route path="platforms" element={<Platforms />} />
            <Route path="platforms/:id" element={<PlatformPage />} />
            <Route path="about" element={<About />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
