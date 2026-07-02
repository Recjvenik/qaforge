import React, { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

export const GeneratePage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Generation</h1>
          <p className="page-subtitle">Generate test cases from Jira tickets or code diffs</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="card" style={{ cursor: 'pointer' }} onClick={() => navigate('/test-cases')}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>🎫</div>
          <h3 style={{ fontWeight: 700, marginBottom: 8 }}>From Jira Ticket</h3>
          <p className="text-muted text-sm">
            Enter a Jira issue key and the configured LLM will generate test cases from the ticket's requirements, acceptance criteria, and description.
          </p>
          <div className="divider" />
          <button className="btn btn-primary" onClick={() => navigate('/test-cases')}>
            <Zap size={16} /> Generate from Jira
          </button>
        </div>
        <div className="card" style={{ opacity: 0.6 }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>🔀</div>
          <h3 style={{ fontWeight: 700, marginBottom: 8 }}>From Code Diff / PR</h3>
          <p className="text-muted text-sm">
            Paste a PR URL or git diff and the LLM will analyze changed endpoints and components to generate relevant test cases.
          </p>
          <div className="divider" />
          <span className="badge badge-pending">Coming in Phase 2</span>
        </div>
      </div>
    </div>
  );
};

// ── Provider badge colours ─────────────────────────────────────────────────────

const providerColors: Record<string, string> = {
  anthropic: '#c86c31',
  openai: '#10a37f',
  gemini: '#4285f4',
  groq: '#f55036',
  ollama: '#7c3aed',
  openai_compat: '#f59e0b',
};

// ── LLM Config live-read from API ──────────────────────────────────────────────

interface LLMConfig {
  provider: string;
  provider_name: string;
  model: string;
  api_key_configured: boolean;
  free_tier: boolean;
}

interface ProviderInfo {
  name: string;
  free_tier: boolean;
  requires_key: boolean;
  key_url: string;
  default_model: string;
  models: string[];
}

export const SettingsPage: React.FC = () => {
  const [llmConfig, setLlmConfig] = useState<LLMConfig | null>(null);
  const [providers, setProviders] = useState<Record<string, ProviderInfo>>({});
  const [loadingLlm, setLoadingLlm] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<LLMConfig>('/generation/llm-config/'),
      api.get<{ providers: Record<string, ProviderInfo> }>('/generation/llm-providers/'),
    ]).then(([cfg, prov]) => {
      setLlmConfig(cfg.data);
      setProviders(prov.data.providers);
    }).finally(() => setLoadingLlm(false));
  }, []);

  const envVars = [
    { key: 'LLM_PROVIDER', desc: 'Active provider (anthropic / openai / gemini / groq / ollama / openai_compat)' },
    { key: 'LLM_API_KEY', desc: 'API key for the chosen provider (not needed for ollama)' },
    { key: 'LLM_MODEL', desc: 'Override the default model (leave blank to use provider default)' },
    { key: 'LLM_BASE_URL', desc: 'Required for ollama and openai_compat providers' },
    { key: 'ANTHROPIC_API_KEY', desc: 'Legacy key — used when LLM_PROVIDER=anthropic and LLM_API_KEY is blank' },
    { key: 'JIRA_BASE_URL', desc: 'Your Jira instance URL (e.g. https://yourco.atlassian.net)' },
    { key: 'JIRA_USER_EMAIL', desc: 'Jira user email for API auth' },
    { key: 'JIRA_API_TOKEN', desc: 'Jira API token (generate in Jira → Settings → Security)' },
    { key: 'SECRET_ENCRYPTION_KEY', desc: 'Fernet key for encrypting stored credentials' },
    { key: 'CELERY_TASK_ALWAYS_EAGER', desc: 'True = run tasks synchronously (no Redis needed for dev)' },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Platform configuration &amp; LLM provider status</p>
        </div>
      </div>

      {/* Active LLM status card */}
      <div className="card mb-6">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
          <div
            style={{
              width: 44, height: 44, borderRadius: 12,
              background: llmConfig ? (providerColors[llmConfig.provider] || '#6b7280') : '#374151',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22,
            }}
          >
            🤖
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem' }}>Active LLM Provider</div>
            {loadingLlm ? (
              <div className="spinner" style={{ width: 16, height: 16, marginTop: 4 }} />
            ) : llmConfig ? (
              <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="badge" style={{
                  background: providerColors[llmConfig.provider] || '#6b7280',
                  color: '#fff', borderColor: 'transparent',
                }}>
                  {llmConfig.provider_name}
                </span>
                <span className="chip" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                  {llmConfig.model}
                </span>
                {llmConfig.free_tier && (
                  <span className="badge badge-approved">🆓 Free Tier</span>
                )}
                {llmConfig.api_key_configured
                  ? <span className="badge badge-approved">🔑 Key configured</span>
                  : <span className="badge badge-failed">⚠️ No API key set</span>
                }
              </div>
            ) : (
              <span className="text-muted text-sm">Could not load LLM config from API</span>
            )}
          </div>
        </div>

        <p className="text-muted text-sm">
          Change the provider by editing <code className="font-mono">qaforge_api/.env</code> and restarting Django.
        </p>
      </div>

      {/* Provider comparison table */}
      <div className="card mb-6">
        <div style={{ fontWeight: 700, marginBottom: 16 }}>Supported LLM Providers</div>
        <div className="table-container" style={{ marginBottom: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Free Tier</th>
                <th>API Key</th>
                <th>Default Model</th>
                <th>LLM_PROVIDER value</th>
                <th>Get Key</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(providers).map(([key, info]) => (
                <tr key={key} style={llmConfig?.provider === key ? { background: 'var(--color-bg-hover)' } : {}}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {llmConfig?.provider === key && (
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: providerColors[key] || '#10b981', display: 'inline-block' }} />
                      )}
                      <span style={{ fontWeight: 500 }}>{info.name}</span>
                    </div>
                  </td>
                  <td>
                    {info.free_tier
                      ? <span className="badge badge-approved">Yes</span>
                      : <span className="badge badge-draft">No</span>
                    }
                  </td>
                  <td>
                    {info.requires_key
                      ? <span className="text-muted text-sm">Required</span>
                      : <span className="badge badge-approved">Not needed</span>
                    }
                  </td>
                  <td>
                    <code style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: 'var(--color-primary)' }}>
                      {info.default_model}
                    </code>
                  </td>
                  <td>
                    <code style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)' }}>
                      {key}
                    </code>
                  </td>
                  <td>
                    {info.requires_key ? (
                      <a
                        href={info.key_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        Get Key ↗
                      </a>
                    ) : (
                      <a
                        href={info.key_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        Install ↗
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick-start snippets */}
      <div className="card mb-6">
        <div style={{ fontWeight: 700, marginBottom: 16 }}>Quick Start — .env Snippets</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[
            {
              label: '🦙 Ollama (local, completely free)',
              code: `LLM_PROVIDER=ollama\nLLM_MODEL=llama3.2\n# Then run: ollama pull llama3.2`,
              color: '#7c3aed',
            },
            {
              label: '⚡ Groq (free tier, fastest inference)',
              code: `LLM_PROVIDER=groq\nLLM_API_KEY=gsk_...\nLLM_MODEL=llama-3.3-70b-versatile\n# Get free key: console.groq.com`,
              color: '#f55036',
            },
            {
              label: '💎 Google Gemini (free tier)',
              code: `LLM_PROVIDER=gemini\nLLM_API_KEY=AIza...\nLLM_MODEL=gemini-1.5-flash\n# Get free key: aistudio.google.com`,
              color: '#4285f4',
            },
            {
              label: '🤝 Together AI (free credits on sign-up)',
              code: `LLM_PROVIDER=openai_compat\nLLM_API_KEY=...\nLLM_BASE_URL=https://api.together.xyz/v1\nLLM_MODEL=meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo`,
              color: '#f59e0b',
            },
          ].map(({ label, code, color }) => (
            <div key={label}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: 6, color }}>{label}</div>
              <div className="code-block" style={{ padding: '10px 14px', fontSize: '0.82rem' }}>{code}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Full env var reference */}
      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: 16 }}>All Environment Variables</div>
        <p className="text-muted text-sm mb-4">
          Edit <code className="font-mono">qaforge_api/.env</code> — then restart the Django server.
        </p>
        {envVars.map(({ key, desc }) => (
          <div key={key} style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--color-border)', alignItems: 'flex-start' }}>
            <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--color-primary)', minWidth: 230, flexShrink: 0 }}>{key}</code>
            <span className="text-muted text-sm">{desc}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

