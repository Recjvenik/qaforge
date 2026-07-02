import React, { useState } from 'react';
import { Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import { RequiredTestData } from '../api/client';

interface DynamicDataFormProps {
  fields: RequiredTestData[];
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
}

export const DynamicDataForm: React.FC<DynamicDataFormProps> = ({
  fields,
  values,
  onChange,
}) => {
  const [visibleSecrets, setVisibleSecrets] = useState<Set<string>>(new Set());

  const handleChange = (key: string, value: string) => {
    onChange({ ...values, [key]: value });
  };

  const toggleSecretVisibility = (key: string) => {
    setVisibleSecrets(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (fields.length === 0) {
    return (
      <div className="alert alert-info" style={{ marginBottom: 0 }}>
        No runtime data required for selected test cases.
      </div>
    );
  }

  return (
    <div className="flex-col gap-4" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {fields.map((field) => {
        const isSecret = field.secret || field.type === 'secret';
        const isEnum = field.type === 'enum';
        const isVisible = visibleSecrets.has(field.key);

        return (
          <div key={field.key} className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">
              {field.key}
              {isSecret && (
                <span
                  style={{
                    marginLeft: 8,
                    fontSize: '0.7rem',
                    color: 'var(--color-warning)',
                    background: 'var(--color-warning-bg)',
                    padding: '1px 6px',
                    borderRadius: 4,
                    border: '1px solid var(--color-warning-border)',
                  }}
                >
                  SECRET
                </span>
              )}
            </label>
            {field.description && (
              <span className="form-hint" style={{ marginTop: -4 }}>{field.description}</span>
            )}
            {isEnum ? (
              <select
                className="form-select"
                value={values[field.key] || ''}
                onChange={e => handleChange(field.key, e.target.value)}
              >
                <option value="">Select {field.key}…</option>
                {(field.options || []).map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            ) : (
              <div style={{ position: 'relative' }}>
                <input
                  className="form-input"
                  type={isSecret && !isVisible ? 'password' : 'text'}
                  value={values[field.key] || ''}
                  onChange={e => handleChange(field.key, e.target.value)}
                  placeholder={isSecret ? '••••••••' : `Enter ${field.key}`}
                  style={isSecret ? { fontFamily: isVisible ? 'inherit' : 'var(--font-mono)' } : {}}
                />
                {isSecret && (
                  <button
                    type="button"
                    onClick={() => toggleSecretVisibility(field.key)}
                    style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--color-text-muted)',
                      padding: 4,
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

// ── Deduplication helper ───────────────────────────────────────────────────

export function mergeRequiredTestData(
  casesData: RequiredTestData[][]
): RequiredTestData[] {
  const seen = new Map<string, RequiredTestData>();
  for (const fields of casesData) {
    for (const field of fields) {
      if (!seen.has(field.key)) {
        seen.set(field.key, field);
      }
    }
  }
  return Array.from(seen.values());
}
