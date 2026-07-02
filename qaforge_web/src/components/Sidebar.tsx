import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  FlaskConical,
  ClipboardList,
  Play,
  Settings,
  Layers,
  Zap,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">⚡</div>
        <span className="sidebar-logo-text">QAForge</span>
      </div>

      <nav className="sidebar-nav">
        <span className="sidebar-section-label">Workspace</span>

        <NavLink
          to="/"
          end
          className={({ isActive }) => isActive ? 'active' : ''}
        >
          <Layers size={16} />
          Projects
        </NavLink>

        <NavLink
          to="/test-cases"
          className={({ isActive }) => isActive ? 'active' : ''}
        >
          <ClipboardList size={16} />
          Test Cases
        </NavLink>

        <NavLink
          to="/runs"
          className={({ isActive }) => isActive ? 'active' : ''}
        >
          <Play size={16} />
          Test Runs
        </NavLink>

        <span className="sidebar-section-label" style={{ marginTop: '8px' }}>Tools</span>

        <NavLink
          to="/generate"
          className={({ isActive }) => isActive ? 'active' : ''}
        >
          <Zap size={16} />
          AI Generate
        </NavLink>

        <NavLink
          to="/settings"
          className={({ isActive }) => isActive ? 'active' : ''}
        >
          <Settings size={16} />
          Settings
        </NavLink>
      </nav>

      <div style={{ padding: '16px 20px', borderTop: '1px solid var(--color-border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <FlaskConical size={14} style={{ color: 'var(--color-primary)' }} />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
            QAForge v1.0
          </span>
        </div>
      </div>
    </aside>
  );
};
