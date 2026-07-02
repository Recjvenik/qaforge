import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { ProjectsPage } from './pages/ProjectsPage';
import { TestCasesPage } from './pages/TestCasesPage';
import { TestCaseDetail } from './pages/TestCaseDetail';
import { RunsPage } from './pages/RunsPage';
import { RunDetail } from './pages/RunDetail';
import { NewRunPage } from './pages/NewRunPage';
import { GeneratePage, SettingsPage } from './pages/OtherPages';

function App() {
  return (
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<ProjectsPage />} />
            <Route path="/test-cases" element={<TestCasesPage />} />
            <Route path="/test-cases/:id" element={<TestCaseDetail />} />
            <Route path="/runs" element={<RunsPage />} />
            <Route path="/runs/new" element={<NewRunPage />} />
            <Route path="/runs/:id" element={<RunDetail />} />
            <Route path="/generate" element={<GeneratePage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
