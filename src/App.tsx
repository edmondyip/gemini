import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { DitherLabPage } from './pages/DitherLabPage';
import { HomePage } from './pages/HomePage';
import { LogPage } from './pages/LogPage';
import { Mesh2SpriteDemoPage } from './pages/Mesh2SpriteDemoPage';
import { NanoBananaPage } from './pages/NanoBananaPage';
import { NeonRainPage } from './pages/NeonRainPage';
import { SunlitPoolPage } from './pages/SunlitPoolPage';

function Mesh2StackRedirect() {
  useEffect(() => {
    window.location.replace(
      '/mesh2stack/' + window.location.search + window.location.hash
    );
  }, []);
  return null;
}

function Mesh2StackDriftRedirect() {
  useEffect(() => {
    window.location.replace(
      '/mesh2stack/drift/' + window.location.search + window.location.hash
    );
  }, []);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/mesh2stack" element={<Mesh2StackRedirect />} />
        <Route path="/mesh2stack/drift" element={<Mesh2StackDriftRedirect />} />
        <Route path="/mesh2sprite" element={<Mesh2SpriteDemoPage />} />
        <Route path="/nanobanana3" element={<NanoBananaPage />} />
        <Route path="/nanobanana3/" element={<NanoBananaPage />} />
        <Route path="/pool" element={<SunlitPoolPage />} />
        <Route path="/neon-rain" element={<NeonRainPage />} />
        <Route
          path="/"
          element={
            <Layout>
              <HomePage />
            </Layout>
          }
        />
        <Route
          path="/dither"
          element={
            <Layout>
              <DitherLabPage />
            </Layout>
          }
        />
        <Route
          path="/log"
          element={
            <Layout>
              <LogPage />
            </Layout>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
