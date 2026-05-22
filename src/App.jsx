import { useState, useEffect, useMemo } from 'react';
import {
  ChevronRight, ChevronDown, X, GitBranch, Layers, Workflow,
  Sparkles, ArrowRight, Download, RotateCcw, Plus, Minus, Edit3
} from 'lucide-react';

// =============================================================================
// INITIAL DATA — loaded from editorial-ai-tool-v2.json at the repo root.
// Edit that file to change the seed data; the app picks up changes on rebuild.
// =============================================================================

import seedData from '../editorial-ai-tool-v2.json';

const TAXONOMY_INITIAL = seedData.taxonomy;
const SCENARIOS = seedData.scenarios;
const WORKFLOWS_INITIAL = seedData.workflows;
const PAPER_REFERENCE = seedData.paperReference;
const EXPORT_SCHEMA = seedData.schema;

// =============================================================================
// STYLE TOKENS
// =============================================================================

const C = {
  cream: '#f7f3eb', paper: '#fdfbf6',
  ink: '#1a1614', inkSoft: '#5c554d', inkSofter: '#8a8276',
  border: '#d6cfc2', borderSoft: '#e8e1d3',
  accent: '#1e3a5f', accentWarm: '#a04a2c',
  highlight: '#fcf3d9', editing: '#fef6e0',
};

const APPLICABILITY = {
  none:         { label: 'None',         color: '#8a8276', bg: '#ece7da', dot: '#c2bbac' },
  emerging:     { label: 'Emerging',     color: '#9a6b1f', bg: '#fbeed0', dot: '#d4a13a' },
  available:    { label: 'Available',    color: '#1e3a5f', bg: '#dce6f1', dot: '#3a6a9c' },
  commoditized: { label: 'Commoditized', color: '#2d5238', bg: '#d9e7dc', dot: '#4a7a59' },
};
const MODE = {
  human:        { label: 'Human only',   color: '#5c554d', bg: '#ece7da' },
  augmentation: { label: 'Augmentation', color: '#1e3a5f', bg: '#dce6f1' },
  either:       { label: 'Either',       color: '#5a3a6b', bg: '#e6dcec' },
  automation:   { label: 'Automation',   color: '#a04a2c', bg: '#f3dccf' },
};
const ACTION = {
  human:   { label: 'Human-only',  color: '#5c554d', bg: '#ece7da' },
  monitor: { label: 'Monitor',     color: '#1e3a5f', bg: '#dce6f1' },
  pilot:   { label: 'Pilot',       color: '#9a6b1f', bg: '#fbeed0' },
  adopt:   { label: 'Adopt',       color: '#2d5238', bg: '#d9e7dc' },
  build:   { label: 'Build',       color: '#a04a2c', bg: '#f3dccf' },
};
const OPPORTUNITY = {
  none:         { label: 'No gap',          color: '#8a8276' },
  technical:    { label: 'Technical gap',   color: '#9a6b1f' },
  economic:     { label: 'Economic gap',    color: '#1e3a5f' },
  unrecognized: { label: 'Unrecognized',    color: '#a04a2c' },
};
const RISK_TYPES = {
  'misinformation':        { label: 'Misinformation',        color: '#8b1d1d', bg: '#f5dcdc', from: 'Create information (3.2)' },
  'dangerous-knowledge':   { label: 'Dangerous knowledge',   color: '#5a0e0e', bg: '#ebcaca', from: 'Provide information (3.2)' },
  'undisclosed-influence': { label: 'Undisclosed influence', color: '#a04a2c', bg: '#f3dccf', from: 'Sell (3.2)' },
  'accountability':        { label: 'Accountability',        color: '#9a4a1a', bg: '#f5dfc4', from: 'Decide (3.2)' },
  'brand-voice':           { label: 'Brand voice',           color: '#7a3a0a', bg: '#f0dbc0', from: 'Comms-specific' },
  'rights-clearance':      { label: 'Rights / IP',           color: '#5a3a6b', bg: '#e6dcec', from: 'Comms-specific' },
  'privacy':               { label: 'Privacy',               color: '#2d4a6b', bg: '#d9e2ec', from: 'Comms-specific' },
};
const SEVERITY = { low: 1, medium: 2, high: 3 };

const newId = () => Math.random().toString(36).slice(2, 9);
const DEFAULT_PHASES = ['Planning', 'Writing', 'Editing', 'Design', 'Distribution', 'Analytics'];

// =============================================================================
// HELPERS
// =============================================================================

function resolveActivity(activity, taxonomy, scenario) {
  const parent = taxonomy[activity.parent];
  const override = scenario?.overrides?.[activity.parent] || {};
  const effectiveParent = parent ? { ...parent, ...override } : null;

  const applicability = activity.inherited?.applicability && effectiveParent ? effectiveParent.applicability : activity.applicability;
  const mode = activity.inherited?.mode && effectiveParent ? effectiveParent.mode : activity.mode;
  const riskTypes = activity.inherited?.riskTypes && effectiveParent ? effectiveParent.riskTypes : activity.riskTypes;

  const scenarioChanged = scenario?.id !== 'baseline' && override.applicability && activity.inherited?.applicability;

  return { ...activity, applicability, mode, riskTypes, _scenarioChanged: scenarioChanged, _parent: parent };
}

// =============================================================================
// MICRO-COMPONENTS
// =============================================================================

function Dot({ color, size = 8 }) {
  return <span style={{ display: 'inline-block', width: size, height: size, borderRadius: '50%', backgroundColor: color }} />;
}

function Pill({ children, color, bg, style }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 2,
      fontSize: 10, fontFamily: 'JetBrains Mono, monospace', fontWeight: 500,
      letterSpacing: '0.04em', textTransform: 'uppercase',
      color, backgroundColor: bg, ...style
    }}>{children}</span>
  );
}

function InheritMark({ inherited, scenarioChanged }) {
  if (scenarioChanged) return <span title="Changed by active scenario" style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.accentWarm, fontWeight: 600, letterSpacing: '0.05em' }}>★ SCENARIO</span>;
  if (inherited) return <span title="Inherited from parent generic activity" style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.inkSofter, letterSpacing: '0.05em' }}>↑ inherited</span>;
  return <span title="Overrides parent default" style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.accentWarm, letterSpacing: '0.05em' }}>⇲ override</span>;
}

function RiskBadge({ riskType, severity, onRemove }) {
  const info = RISK_TYPES[riskType];
  if (!info) return null;
  const sevDots = '●'.repeat(SEVERITY[severity]) + '○'.repeat(3 - SEVERITY[severity]);
  return (
    <span title={`${info.label} · ${severity} · ${info.from}`} style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 6px', borderRadius: 2,
      fontSize: 10, fontFamily: 'JetBrains Mono, monospace',
      color: info.color, backgroundColor: info.bg
    }}>
      <span style={{ fontSize: 7, letterSpacing: 1 }}>{sevDots}</span>
      <span style={{ letterSpacing: '0.02em' }}>{info.label}</span>
      {onRemove && (
        <button onClick={(e) => { e.stopPropagation(); onRemove(); }} style={{
          marginLeft: 2, padding: 0, background: 'none', border: 'none',
          cursor: 'pointer', color: info.color, opacity: 0.6, display: 'flex'
        }} title="Remove risk type">
          <X size={10} />
        </button>
      )}
    </span>
  );
}

// =============================================================================
// EDITING MICRO-COMPONENTS
// =============================================================================

const styledSelect = (active) => ({
  fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
  padding: '3px 22px 3px 8px', borderRadius: 2,
  fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase',
  border: `1px solid ${active ? C.accentWarm : C.border}`,
  cursor: 'pointer', appearance: 'none',
  backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='8' height='6' viewBox='0 0 8 6'><path fill='%231a1614' d='M0 0l4 6 4-6z'/></svg>")`,
  backgroundRepeat: 'no-repeat', backgroundPosition: 'right 6px center',
});

function EnumEdit({ value, options, onChange, palette, parentValue, inherited, onToggleInherit, disableInherit }) {
  const info = palette[value] || { label: value, color: C.ink, bg: C.borderSoft };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{ ...styledSelect(false), color: info.color, backgroundColor: info.bg }}
      >
        {options.map(opt => (
          <option key={opt} value={opt}>{(palette[opt]?.label || opt).toUpperCase()}</option>
        ))}
      </select>
      {!disableInherit && parentValue !== undefined && (
        <button
          onClick={onToggleInherit}
          title={inherited ? 'Currently inheriting from parent. Click to override.' : 'Currently overriding. Click to inherit from parent.'}
          style={{
            background: 'none', border: 'none', padding: '2px 4px',
            cursor: 'pointer',
            fontSize: 9, fontFamily: 'JetBrains Mono, monospace',
            color: inherited ? C.inkSofter : C.accentWarm,
            letterSpacing: '0.05em'
          }}
        >
          {inherited ? '↑ inherited' : '⇲ override'}
        </button>
      )}
    </div>
  );
}

function TextEdit({ value, onChange, multiline, placeholder, fontFamily, fontSize, fontStyle }) {
  const styles = {
    width: '100%',
    fontFamily: fontFamily || 'Fraunces, Georgia, serif',
    fontSize: fontSize || 13,
    fontStyle: fontStyle || 'normal',
    color: C.ink,
    backgroundColor: C.editing,
    border: `1px solid ${C.borderSoft}`,
    padding: '6px 8px',
    borderRadius: 2,
    resize: multiline ? 'vertical' : 'none',
    lineHeight: 1.5,
  };
  return multiline ? (
    <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={3} style={styles} />
  ) : (
    <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={styles} />
  );
}

function RiskTypeEditor({ riskTypes, onChange, inherited, onToggleInherit, parentValue }) {
  const [addingType, setAddingType] = useState('');
  const [addingSev, setAddingSev] = useState('medium');

  function add() {
    if (!addingType) return;
    if (riskTypes.some(r => r.type === addingType)) return;
    onChange([...riskTypes, { type: addingType, severity: addingSev }]);
    setAddingType('');
    setAddingSev('medium');
  }
  function remove(idx) { onChange(riskTypes.filter((_, i) => i !== idx)); }
  function updateSev(idx, sev) { onChange(riskTypes.map((r, i) => i === idx ? { ...r, severity: sev } : r)); }

  const availableTypes = Object.keys(RISK_TYPES).filter(t => !riskTypes.some(r => r.type === t));

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <InheritMark inherited={inherited} />
        {parentValue !== undefined && (
          <button
            onClick={onToggleInherit}
            style={{
              background: 'none', border: 'none', padding: '2px 4px',
              cursor: 'pointer', fontSize: 9, fontFamily: 'JetBrains Mono, monospace',
              color: C.accentWarm, letterSpacing: '0.05em',
              textDecoration: 'underline'
            }}
          >
            {inherited ? 'override' : 'inherit'}
          </button>
        )}
      </div>
      {riskTypes.length === 0 ? (
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 12, fontStyle: 'italic', color: C.inkSofter, marginBottom: 8 }}>
          No risks {inherited ? 'inherited' : 'set'}.
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {riskTypes.map((r, i) => (
            <span key={i} style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '2px 6px', borderRadius: 2,
              fontSize: 10, fontFamily: 'JetBrains Mono, monospace',
              color: RISK_TYPES[r.type].color, backgroundColor: RISK_TYPES[r.type].bg
            }}>
              <span style={{ letterSpacing: '0.02em' }}>{RISK_TYPES[r.type].label}</span>
              {!inherited && (
                <>
                  <select value={r.severity} onChange={e => updateSev(i, e.target.value)} style={{
                    fontFamily: 'JetBrains Mono, monospace', fontSize: 9,
                    border: 'none', background: 'transparent', cursor: 'pointer',
                    color: RISK_TYPES[r.type].color, padding: '0 2px'
                  }}>
                    <option value="low">low</option>
                    <option value="medium">med</option>
                    <option value="high">high</option>
                  </select>
                  <button onClick={() => remove(i)} style={{
                    background: 'none', border: 'none', padding: 0,
                    cursor: 'pointer', display: 'flex',
                    color: RISK_TYPES[r.type].color, opacity: 0.6
                  }}>
                    <X size={10} />
                  </button>
                </>
              )}
              {inherited && <span style={{ fontSize: 9, marginLeft: 2 }}>· {r.severity}</span>}
            </span>
          ))}
        </div>
      )}
      {!inherited && availableTypes.length > 0 && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6 }}>
          <select value={addingType} onChange={e => setAddingType(e.target.value)} style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
            padding: '3px 6px', border: `1px solid ${C.border}`, borderRadius: 2,
            backgroundColor: C.paper, color: C.ink, flex: 1
          }}>
            <option value="">+ add risk type...</option>
            {availableTypes.map(t => <option key={t} value={t}>{RISK_TYPES[t].label}</option>)}
          </select>
          {addingType && (
            <>
              <select value={addingSev} onChange={e => setAddingSev(e.target.value)} style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
                padding: '3px 6px', border: `1px solid ${C.border}`, borderRadius: 2,
                backgroundColor: C.paper, color: C.ink
              }}>
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
              </select>
              <button onClick={add} style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
                padding: '3px 10px', border: `1px solid ${C.ink}`, borderRadius: 2,
                backgroundColor: C.ink, color: C.cream, cursor: 'pointer'
              }}>add</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ListEditor({ items, onChange, placeholder }) {
  const [adding, setAdding] = useState('');
  function add() {
    if (!adding.trim()) return;
    onChange([...items, adding.trim()]);
    setAdding('');
  }
  function remove(idx) { onChange(items.filter((_, i) => i !== idx)); }
  function update(idx, val) { onChange(items.map((it, i) => i === idx ? val : it)); }

  return (
    <div>
      {items.length === 0 ? (
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 12, fontStyle: 'italic', color: C.inkSofter, marginBottom: 8 }}>
          None tracked.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
          {items.map((it, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="text" value={it}
                onChange={e => update(i, e.target.value)}
                style={{
                  flex: 1, fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
                  padding: '4px 8px', border: `1px solid ${C.borderSoft}`,
                  borderRadius: 2, backgroundColor: C.editing, color: C.ink
                }}
              />
              <button onClick={() => remove(i)} style={{
                background: 'none', border: 'none', padding: 4, cursor: 'pointer',
                color: C.inkSofter, display: 'flex'
              }}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          type="text" value={adding}
          onChange={e => setAdding(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') add(); }}
          placeholder={placeholder}
          style={{
            flex: 1, fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
            padding: '4px 8px', border: `1px solid ${C.border}`, borderRadius: 2,
            backgroundColor: C.paper, color: C.ink
          }}
        />
        <button onClick={add} disabled={!adding.trim()} style={{
          fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
          padding: '4px 10px', border: `1px solid ${C.ink}`, borderRadius: 2,
          backgroundColor: adding.trim() ? C.ink : C.borderSoft,
          color: adding.trim() ? C.cream : C.inkSofter,
          cursor: adding.trim() ? 'pointer' : 'not-allowed'
        }}>
          <Plus size={10} />
        </button>
      </div>
    </div>
  );
}

function PrereqEditor({ selected, options, onChange }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 200, overflowY: 'auto' }}>
      {options.length === 0 ? (
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 12, fontStyle: 'italic', color: C.inkSofter }}>
          No other activities available.
        </div>
      ) : options.map(opt => {
        const checked = selected.includes(opt.id);
        return (
          <label key={opt.id} style={{
            display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer',
            padding: '3px 6px', borderRadius: 2,
            backgroundColor: checked ? C.editing : 'transparent'
          }}>
            <input
              type="checkbox" checked={checked}
              onChange={() => onChange(checked ? selected.filter(s => s !== opt.id) : [...selected, opt.id])}
              style={{ accentColor: C.ink }}
            />
            <span style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 12, color: C.ink }}>
              {opt.activity}
            </span>
            <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 9, color: C.inkSofter, marginLeft: 'auto' }}>
              {opt.phase}
            </span>
          </label>
        );
      })}
    </div>
  );
}

// =============================================================================
// ACTIVITY CARD (display only — open detail panel to edit)
// =============================================================================

function ActivityCard({ activity, resolved, onClick, allActivities }) {
  const appl = APPLICABILITY[resolved.applicability];
  const mode = MODE[resolved.mode] || MODE.human;
  const action = ACTION[activity.action];
  const opp = OPPORTUNITY[activity.opportunityType] || OPPORTUNITY.none;
  const prereqNames = activity.prerequisites.map(pid => allActivities.find(a => a.id === pid)?.activity).filter(Boolean);

  return (
    <div
      onClick={onClick}
      style={{
        backgroundColor: C.paper,
        border: `1px solid ${C.border}`,
        borderLeft: resolved._scenarioChanged ? `3px solid ${C.accentWarm}` : `3px solid ${appl.dot}`,
        padding: '14px 16px', cursor: 'pointer', position: 'relative',
        transition: 'box-shadow 0.15s'
      }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(26, 22, 20, 0.08)'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = 'none'; }}
    >
      {resolved._parent && (
        <div style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.inkSofter, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
          {resolved._parent.subdomain} › {resolved._parent.name}
        </div>
      )}
      <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 17, fontWeight: 500, color: C.ink, lineHeight: 1.25, marginBottom: 8, letterSpacing: '-0.01em' }}>
        {activity.activity}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        <Pill color={appl.color} bg={appl.bg}><Dot color={appl.dot} />{appl.label}</Pill>
        <Pill color={mode.color} bg={mode.bg}>{mode.label}</Pill>
      </div>
      {resolved.riskTypes.length > 0 && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
          {resolved.riskTypes.map((r, i) => <RiskBadge key={i} riskType={r.type} severity={r.severity} />)}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${C.borderSoft}` }}>
        <Pill color={action.color} bg={action.bg}>→ {action.label}</Pill>
        {activity.opportunityType !== 'none' && (
          <span style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: opp.color, letterSpacing: '0.04em' }}>
            {opp.label}
          </span>
        )}
      </div>
      <div style={{ position: 'absolute', top: 8, right: 12 }}>
        <InheritMark inherited={activity.inherited?.applicability} scenarioChanged={resolved._scenarioChanged} />
      </div>
      {prereqNames.length > 0 && (
        <div style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.inkSofter, marginTop: 8, letterSpacing: '0.03em' }}>
          ← {prereqNames.join(' · ')}
        </div>
      )}
      {activity.usingAI && (
        <div style={{ position: 'absolute', bottom: 8, right: 12, fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.accent, letterSpacing: '0.05em' }}>
          ✓ IN USE
        </div>
      )}
    </div>
  );
}

// =============================================================================
// VIEWS
// =============================================================================

function PhaseView({ workflow, activities, scenario, taxonomy, onSelect, onAddActivity }) {
  const grouped = useMemo(() => {
    const g = {};
    workflow.phases.forEach(p => g[p] = []);
    activities.forEach(a => { if (g[a.phase]) g[a.phase].push(a); });
    return g;
  }, [workflow, activities]);

  if (activities.length === 0) {
    return (
      <div style={{ padding: 60, textAlign: 'center', color: C.inkSofter, fontFamily: 'Fraunces, Georgia, serif' }}>
        <div style={{ fontStyle: 'italic', fontSize: 16, marginBottom: 16 }}>
          No activities mapped yet for this workflow.
        </div>
        <button
          onClick={() => onAddActivity(workflow.phases[0])}
          style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
            padding: '8px 16px', border: `1px solid ${C.ink}`, borderRadius: 2,
            backgroundColor: C.ink, color: C.cream, cursor: 'pointer',
            letterSpacing: '0.08em', textTransform: 'uppercase',
            display: 'inline-flex', alignItems: 'center', gap: 6
          }}
        >
          <Plus size={12} /> Add your first activity
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${workflow.phases.length}, minmax(260px, 1fr))`, gap: 14, padding: '0 24px 32px' }}>
      {workflow.phases.map(phase => (
        <div key={phase}>
          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSoft, marginBottom: 12, paddingBottom: 8, borderBottom: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span>{phase}</span>
            <span style={{ color: C.inkSofter }}>{grouped[phase].length}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {grouped[phase].map(a => {
              const resolved = resolveActivity(a, taxonomy, scenario);
              return <ActivityCard key={a.id} activity={a} resolved={resolved} onClick={() => onSelect({ kind: 'activity', id: a.id })} allActivities={activities} />;
            })}
            <button
              onClick={() => onAddActivity(phase)}
              style={{
                padding: '10px 12px',
                border: `1px dashed ${C.border}`,
                backgroundColor: 'transparent',
                color: C.inkSofter,
                fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
                letterSpacing: '0.06em', textTransform: 'uppercase',
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = C.ink; e.currentTarget.style.color = C.ink; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.inkSofter; }}
            >
              <Plus size={10} /> Add activity
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function DomainView({ activities, scenario, taxonomy, onSelect }) {
  const grouped = useMemo(() => {
    const g = {};
    activities.forEach(a => {
      const parent = taxonomy[a.parent];
      if (!parent) return;
      if (!g[parent.domain]) g[parent.domain] = {};
      if (!g[parent.domain][parent.subdomain]) g[parent.domain][parent.subdomain] = [];
      g[parent.domain][parent.subdomain].push(a);
    });
    return g;
  }, [activities, taxonomy]);

  const domainOrder = ['Think', 'Do', 'Interact'];

  return (
    <div style={{ padding: '0 24px 32px' }}>
      {domainOrder.filter(d => grouped[d]).map(domain => (
        <div key={domain} style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginBottom: 14, paddingBottom: 8, borderBottom: `2px solid ${C.ink}` }}>
            <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 28, fontWeight: 600, color: C.ink, letterSpacing: '-0.02em' }}>{domain}</div>
            <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.inkSofter, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {domain === 'Think' && 'Act on information'}
              {domain === 'Do' && 'Act on physical objects'}
              {domain === 'Interact' && 'Act with other actors'}
            </div>
          </div>
          {Object.entries(grouped[domain]).map(([subdomain, acts]) => (
            <div key={subdomain} style={{ marginBottom: 20 }}>
              <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSoft, marginBottom: 10 }}>
                {subdomain} · <span style={{ color: C.inkSofter }}>{acts.length} activities</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 10 }}>
                {acts.map(a => {
                  const resolved = resolveActivity(a, taxonomy, scenario);
                  return <ActivityCard key={a.id} activity={a} resolved={resolved} onClick={() => onSelect({ kind: 'activity', id: a.id })} allActivities={activities} />;
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function TreeView({ activities, scenario, taxonomy, onSelect }) {
  const [expanded, setExpanded] = useState(() => new Set(Object.keys(taxonomy)));
  const childMap = useMemo(() => {
    const m = {};
    activities.forEach(a => { if (!m[a.parent]) m[a.parent] = []; m[a.parent].push(a); });
    return m;
  }, [activities]);
  const genericTree = useMemo(() => {
    const t = {};
    Object.values(taxonomy).forEach(g => {
      if (!t[g.domain]) t[g.domain] = {};
      if (!t[g.domain][g.subdomain]) t[g.domain][g.subdomain] = [];
      t[g.domain][g.subdomain].push(g);
    });
    return t;
  }, [taxonomy]);

  const toggle = (id) => setExpanded(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const domainOrder = ['Think', 'Do', 'Interact'];

  return (
    <div style={{ padding: '0 24px 32px' }}>
      <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontStyle: 'italic', color: C.inkSoft, fontSize: 14, marginBottom: 20, maxWidth: 720, lineHeight: 1.55 }}>
        Click any <strong>generic activity</strong> (Write, Edit, Decide…) to edit its default values — changes ripple to every child that inherits.
        Click any <strong>child activity</strong> to edit it directly. This implements Sections 2.1 and 3.3.
      </div>

      {domainOrder.filter(d => genericTree[d]).map(domain => (
        <div key={domain} style={{ marginBottom: 28 }}>
          <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 22, fontWeight: 600, color: C.ink, marginBottom: 14, letterSpacing: '-0.01em' }}>
            {domain}
          </div>
          {Object.entries(genericTree[domain]).map(([sd, generics]) => (
            <div key={sd} style={{ marginBottom: 16, marginLeft: 12 }}>
              <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSoft, marginBottom: 8 }}>
                {sd}
              </div>
              {generics.map(g => {
                const isOpen = expanded.has(g.id);
                const children = childMap[g.id] || [];
                const override = scenario?.overrides?.[g.id];
                const effectiveAppl = override?.applicability || g.applicability;
                const applInfo = APPLICABILITY[effectiveAppl];
                const isChanged = !!override?.applicability;

                return (
                  <div key={g.id} style={{ marginLeft: 12, marginBottom: 6 }}>
                    <div
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px',
                        backgroundColor: isChanged ? C.highlight : 'transparent',
                        borderLeft: isChanged ? `3px solid ${C.accentWarm}` : `3px solid ${applInfo.dot}`,
                        cursor: 'pointer',
                      }}
                      onClick={() => onSelect({ kind: 'generic', id: g.id })}
                      onMouseEnter={e => { e.currentTarget.style.backgroundColor = isChanged ? C.highlight : C.borderSoft; }}
                      onMouseLeave={e => { e.currentTarget.style.backgroundColor = isChanged ? C.highlight : 'transparent'; }}
                    >
                      {children.length > 0 ? (
                        <button
                          onClick={e => { e.stopPropagation(); toggle(g.id); }}
                          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex' }}
                        >
                          {isOpen ? <ChevronDown size={14} color={C.inkSoft} /> : <ChevronRight size={14} color={C.inkSoft} />}
                        </button>
                      ) : <span style={{ width: 14 }} />}
                      <Edit3 size={11} color={C.inkSofter} />
                      <span style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 16, color: C.ink, fontWeight: 500 }}>{g.name}</span>
                      <Pill color={applInfo.color} bg={applInfo.bg}>
                        <Dot color={applInfo.dot} />{applInfo.label}
                      </Pill>
                      {isChanged && (
                        <span style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.accentWarm, fontWeight: 600, letterSpacing: '0.05em' }}>★ SCENARIO</span>
                      )}
                      <span style={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace', color: C.inkSofter, marginLeft: 'auto' }}>
                        {children.length} {children.length === 1 ? 'child' : 'children'}
                      </span>
                    </div>
                    {isOpen && children.map(a => {
                      const resolved = resolveActivity(a, taxonomy, scenario);
                      const childAppl = APPLICABILITY[resolved.applicability];
                      return (
                        <div
                          key={a.id}
                          onClick={() => onSelect({ kind: 'activity', id: a.id })}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 10,
                            padding: '6px 12px 6px 36px', marginLeft: 14,
                            cursor: 'pointer', borderLeft: `1px dashed ${C.border}`,
                          }}
                          onMouseEnter={e => { e.currentTarget.style.backgroundColor = C.borderSoft; }}
                          onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                        >
                          <span style={{ color: C.inkSofter, fontSize: 12 }}>↳</span>
                          <span style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 14, color: C.ink }}>{a.activity}</span>
                          <Pill color={childAppl.color} bg={childAppl.bg} style={{ fontSize: 9 }}>
                            <Dot color={childAppl.dot} size={6} />{childAppl.label}
                          </Pill>
                          <InheritMark inherited={a.inherited?.applicability} scenarioChanged={resolved._scenarioChanged} />
                          <span style={{ marginLeft: 'auto', fontSize: 10, color: C.inkSofter, fontFamily: 'JetBrains Mono, monospace' }}>{a.phase}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// =============================================================================
// DETAIL PANEL — EDITABLE
// =============================================================================

function SectionLabel({ children }) {
  return (
    <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSoft, marginBottom: 8, fontWeight: 600, marginTop: 18 }}>
      {children}
    </div>
  );
}

function PropRow({ label, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0', borderBottom: `1px dashed ${C.borderSoft}` }}>
      <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.inkSofter, letterSpacing: '0.06em', textTransform: 'uppercase', width: 110, paddingTop: 4 }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' }}>{children}</div>
    </div>
  );
}

function ActivityDetail({ activity, resolved, taxonomy, allActivities, onUpdate, onDelete, onClose }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!activity) return null;
  const parent = resolved._parent;

  const updateField = (field, value) => {
    onUpdate({ [field]: value });
  };

  const updateInherited = (field, value) => {
    onUpdate({ inherited: { ...activity.inherited, [field]: value } });
  };

  const otherActivities = allActivities.filter(a => a.id !== activity.id);

  return (
    <div style={{
      position: 'fixed', top: 0, right: 0, bottom: 0, width: 460,
      backgroundColor: C.paper, borderLeft: `1px solid ${C.border}`,
      boxShadow: '-12px 0 32px rgba(26, 22, 20, 0.08)',
      overflowY: 'auto', zIndex: 50,
      padding: '20px 24px 60px'
    }}>
      <button onClick={onClose} style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 6 }}>
        <X size={18} color={C.inkSoft} />
      </button>

      <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSofter, marginBottom: 6 }}>
        {activity.phase} · Activity
      </div>

      <TextEdit value={activity.activity} onChange={v => updateField('activity', v)}
        fontFamily="Fraunces, Georgia, serif" fontSize={22} />

      <div style={{ marginTop: 8 }}>
        <TextEdit value={activity.description} onChange={v => updateField('description', v)}
          fontFamily="Fraunces, Georgia, serif" fontSize={13} fontStyle="italic" multiline
          placeholder="Description…" />
      </div>

      {/* Parent generic */}
      {parent && (
        <div style={{ backgroundColor: C.cream, padding: 12, marginTop: 18, border: `1px solid ${C.borderSoft}` }}>
          <div style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.inkSofter, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
            Inherits from
          </div>
          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: C.ink }}>
            {parent.domain} → {parent.subdomain} → <strong>{parent.name}</strong>
          </div>
        </div>
      )}

      <SectionLabel>Properties</SectionLabel>

      <PropRow label="Applicability">
        <EnumEdit
          value={resolved.applicability}
          options={Object.keys(APPLICABILITY)}
          palette={APPLICABILITY}
          onChange={v => { updateField('applicability', v); if (activity.inherited?.applicability) updateInherited('applicability', false); }}
          parentValue={parent?.applicability}
          inherited={activity.inherited?.applicability}
          onToggleInherit={() => updateInherited('applicability', !activity.inherited?.applicability)}
        />
        {resolved._scenarioChanged && (
          <span style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.accentWarm, fontWeight: 600, letterSpacing: '0.05em' }}>★ SCENARIO</span>
        )}
      </PropRow>

      <PropRow label="Mode">
        <EnumEdit
          value={resolved.mode}
          options={Object.keys(MODE)}
          palette={MODE}
          onChange={v => { updateField('mode', v); if (activity.inherited?.mode) updateInherited('mode', false); }}
          parentValue={parent?.mode}
          inherited={activity.inherited?.mode}
          onToggleInherit={() => updateInherited('mode', !activity.inherited?.mode)}
        />
      </PropRow>

      <PropRow label="Action">
        <EnumEdit
          value={activity.action}
          options={Object.keys(ACTION)}
          palette={ACTION}
          onChange={v => updateField('action', v)}
          disableInherit
        />
      </PropRow>

      <PropRow label="Opportunity">
        <EnumEdit
          value={activity.opportunityType}
          options={Object.keys(OPPORTUNITY)}
          palette={OPPORTUNITY}
          onChange={v => updateField('opportunityType', v)}
          disableInherit
        />
      </PropRow>

      <PropRow label="In use?">
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input
            type="checkbox" checked={activity.usingAI}
            onChange={e => updateField('usingAI', e.target.checked)}
            style={{ accentColor: C.accent }}
          />
          <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: C.ink }}>
            {activity.usingAI ? 'currently using AI' : 'not currently using AI'}
          </span>
        </label>
      </PropRow>

      <SectionLabel>Risk types · Section 3.2</SectionLabel>
      <RiskTypeEditor
        riskTypes={resolved.riskTypes}
        onChange={v => { updateField('riskTypes', v); if (activity.inherited?.riskTypes) updateInherited('riskTypes', false); }}
        inherited={activity.inherited?.riskTypes}
        onToggleInherit={() => updateInherited('riskTypes', !activity.inherited?.riskTypes)}
        parentValue={parent?.riskTypes}
      />

      <SectionLabel>Rationale</SectionLabel>
      <TextEdit value={activity.rationale} onChange={v => updateField('rationale', v)} multiline placeholder="Why this rating?" />

      <SectionLabel>Evidence · AI tools that perform this activity</SectionLabel>
      <ListEditor
        items={activity.evidence}
        onChange={v => updateField('evidence', v)}
        placeholder="+ add a tool name…"
      />

      <SectionLabel>Prerequisites · Section 4 process structure</SectionLabel>
      <PrereqEditor
        selected={activity.prerequisites}
        options={otherActivities}
        onChange={v => updateField('prerequisites', v)}
      />

      <SectionLabel>Notes</SectionLabel>
      <TextEdit value={activity.notes} onChange={v => updateField('notes', v)} multiline placeholder="Internal notes, status, blockers…" />

      <div style={{ marginTop: 32, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
        {!confirmDelete ? (
          <button
            onClick={() => setConfirmDelete(true)}
            style={{
              fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
              padding: '6px 12px', border: `1px solid ${C.accentWarm}`, borderRadius: 2,
              backgroundColor: 'transparent', color: C.accentWarm, cursor: 'pointer',
              letterSpacing: '0.08em', textTransform: 'uppercase',
              display: 'inline-flex', alignItems: 'center', gap: 6
            }}
          >
            <Minus size={11} /> Delete this activity
          </button>
        ) : (
          <div style={{
            padding: 12, backgroundColor: C.highlight,
            border: `1px solid ${C.accentWarm}`
          }}>
            <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 13, color: C.ink, marginBottom: 10, lineHeight: 1.5 }}>
              Delete <strong>{activity.activity}</strong>? Other activities referencing it as a prerequisite will be cleaned up.
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setConfirmDelete(false)} style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
                padding: '5px 12px', border: `1px solid ${C.ink}`, borderRadius: 2,
                backgroundColor: C.paper, color: C.ink, cursor: 'pointer',
                letterSpacing: '0.06em', textTransform: 'uppercase'
              }}>Cancel</button>
              <button onClick={() => { onDelete(); onClose(); }} style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
                padding: '5px 12px', border: `1px solid ${C.accentWarm}`, borderRadius: 2,
                backgroundColor: C.accentWarm, color: C.cream, cursor: 'pointer',
                letterSpacing: '0.06em', textTransform: 'uppercase'
              }}>Delete</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function GenericDetail({ generic, scenario, taxonomy, activities, onUpdate, onClose }) {
  if (!generic) return null;
  const override = scenario?.overrides?.[generic.id];
  const effectiveAppl = override?.applicability || generic.applicability;
  const isScenarioChanged = !!override?.applicability;

  const updateField = (field, value) => onUpdate(generic.id, { [field]: value });

  const children = activities.filter(a => a.parent === generic.id);
  const inheritingChildren = children.filter(a => a.inherited?.applicability);

  return (
    <div style={{
      position: 'fixed', top: 0, right: 0, bottom: 0, width: 460,
      backgroundColor: C.paper, borderLeft: `1px solid ${C.border}`,
      boxShadow: '-12px 0 32px rgba(26, 22, 20, 0.08)',
      overflowY: 'auto', zIndex: 50, padding: '20px 24px 60px'
    }}>
      <button onClick={onClose} style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 6 }}>
        <X size={18} color={C.inkSoft} />
      </button>

      <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSofter, marginBottom: 6 }}>
        Generic activity
      </div>

      <TextEdit value={generic.name} onChange={v => updateField('name', v)} fontFamily="Fraunces, Georgia, serif" fontSize={22} />

      <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: C.inkSoft, marginTop: 8 }}>
        {generic.domain} → {generic.subdomain}
      </div>

      {isScenarioChanged && (
        <div style={{ backgroundColor: C.highlight, padding: 10, marginTop: 12, border: `1px solid ${C.accentWarm}` }}>
          <div style={{ fontSize: 9, fontFamily: 'JetBrains Mono, monospace', color: C.accentWarm, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            ★ Active scenario overrides this generic
          </div>
          <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 12, color: C.ink, lineHeight: 1.5 }}>
            Applicability shown as <strong>{APPLICABILITY[effectiveAppl].label}</strong> due to scenario. Switch to the "Today" scenario to edit the baseline.
          </div>
        </div>
      )}

      <SectionLabel>Default values (inherited by children)</SectionLabel>

      <PropRow label="Applicability">
        <EnumEdit
          value={generic.applicability}
          options={Object.keys(APPLICABILITY)}
          palette={APPLICABILITY}
          onChange={v => updateField('applicability', v)}
          disableInherit
        />
      </PropRow>

      <PropRow label="Mode">
        <EnumEdit
          value={generic.mode}
          options={Object.keys(MODE)}
          palette={MODE}
          onChange={v => updateField('mode', v)}
          disableInherit
        />
      </PropRow>

      <SectionLabel>Default risk types</SectionLabel>
      <RiskTypeEditor riskTypes={generic.riskTypes} onChange={v => updateField('riskTypes', v)} inherited={false} />

      {generic.note && (
        <>
          <SectionLabel>Note</SectionLabel>
          <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 13, fontStyle: 'italic', color: C.inkSoft, lineHeight: 1.55 }}>
            {generic.note}
          </div>
        </>
      )}

      <SectionLabel>Children · {children.length} {children.length === 1 ? 'activity' : 'activities'}</SectionLabel>
      {children.length === 0 ? (
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 12, fontStyle: 'italic', color: C.inkSofter }}>
          No activities currently parented to this generic.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {children.map(c => (
            <div key={c.id} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '4px 8px', backgroundColor: C.cream,
              border: `1px solid ${C.borderSoft}`
            }}>
              <span style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 13, color: C.ink }}>{c.activity}</span>
              <InheritMark inherited={c.inherited?.applicability} />
              <span style={{ marginLeft: 'auto', fontSize: 9, color: C.inkSofter, fontFamily: 'JetBrains Mono, monospace' }}>{c.phase}</span>
            </div>
          ))}
        </div>
      )}

      <div style={{
        marginTop: 16, padding: 10, backgroundColor: C.cream,
        border: `1px dashed ${C.border}`, fontFamily: 'Fraunces, Georgia, serif',
        fontSize: 12, fontStyle: 'italic', color: C.inkSoft, lineHeight: 1.5
      }}>
        Changing applicability or mode here will propagate to <strong>{inheritingChildren.length}</strong> {inheritingChildren.length === 1 ? 'child' : 'children'} that currently inherit those values. Overriding children stay unchanged (the platypus case from Section 2.1).
      </div>
    </div>
  );
}

// =============================================================================
// SCENARIO BANNER + EXPORT
// =============================================================================

// =============================================================================
// CREATION DIALOGS
// =============================================================================

function ModalFrame({ title, subtitle, children, onClose }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, backgroundColor: 'rgba(26, 22, 20, 0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 20
    }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{
        backgroundColor: C.paper, padding: 28, width: '100%', maxWidth: 480,
        border: `1px solid ${C.ink}`, boxShadow: '0 12px 48px rgba(0,0,0,0.2)',
        maxHeight: '90vh', overflowY: 'auto', position: 'relative'
      }}>
        <button onClick={onClose} style={{
          position: 'absolute', top: 12, right: 12,
          background: 'none', border: 'none', cursor: 'pointer', padding: 6
        }}>
          <X size={16} color={C.inkSoft} />
        </button>
        <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSofter, marginBottom: 4 }}>
          {subtitle}
        </div>
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 24, fontWeight: 600, color: C.ink, marginBottom: 20, letterSpacing: '-0.02em' }}>
          {title}
        </div>
        {children}
      </div>
    </div>
  );
}

function DialogField({ label, hint, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.inkSoft, marginBottom: 4, fontWeight: 600 }}>
        {label}
      </div>
      {hint && (
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontStyle: 'italic', fontSize: 12, color: C.inkSofter, marginBottom: 6, lineHeight: 1.5 }}>
          {hint}
        </div>
      )}
      {children}
    </div>
  );
}

function NewActivityDialog({ workflow, taxonomy, defaultPhase, onSubmit, onClose }) {
  const [phase, setPhase] = useState(defaultPhase || workflow.phases[0]);
  const [activity, setActivity] = useState('');
  const [description, setDescription] = useState('');
  const [parent, setParent] = useState(Object.keys(taxonomy)[0]);

  function submit() {
    if (!activity.trim()) return;
    onSubmit({
      phase,
      activity: activity.trim(),
      description: description.trim(),
      parent
    });
    onClose();
  }

  // Group taxonomy by domain for the dropdown
  const groupedTax = useMemo(() => {
    const g = {};
    Object.values(taxonomy).forEach(t => {
      const k = `${t.domain} › ${t.subdomain}`;
      if (!g[k]) g[k] = [];
      g[k].push(t);
    });
    return g;
  }, [taxonomy]);

  const inputStyle = {
    width: '100%', fontFamily: 'Fraunces, Georgia, serif', fontSize: 14,
    padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 2,
    backgroundColor: C.paper, color: C.ink, boxSizing: 'border-box'
  };
  const selectStyle = {
    width: '100%', fontFamily: 'JetBrains Mono, monospace', fontSize: 12,
    padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 2,
    backgroundColor: C.paper, color: C.ink, boxSizing: 'border-box', cursor: 'pointer'
  };

  return (
    <ModalFrame
      title="Add activity"
      subtitle={`To ${workflow.name}`}
      onClose={onClose}
    >
      <DialogField label="Phase" hint="Which step of the workflow does this activity belong to?">
        <select value={phase} onChange={e => setPhase(e.target.value)} style={selectStyle}>
          {workflow.phases.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
      </DialogField>

      <DialogField label="Activity name" hint="Use a verb-object pair: 'Write subject line', 'Source images', 'Schedule send'. This is the paper's atomicity principle.">
        <input
          type="text" value={activity}
          onChange={e => setActivity(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') submit(); }}
          placeholder="e.g., Draft article body"
          style={inputStyle}
          autoFocus
        />
      </DialogField>

      <DialogField label="Description (optional)">
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="One-line description of what this activity is"
          rows={2}
          style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
        />
      </DialogField>

      <DialogField label="Parent generic activity" hint="The new activity will inherit applicability, mode, and risk defaults from this parent. You can override any of these later.">
        <select value={parent} onChange={e => setParent(e.target.value)} style={selectStyle}>
          {Object.entries(groupedTax).map(([group, items]) => (
            <optgroup key={group} label={group}>
              {items.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </optgroup>
          ))}
        </select>
      </DialogField>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
        <button onClick={onClose} style={{
          fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
          padding: '7px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
          backgroundColor: C.paper, color: C.ink, cursor: 'pointer',
          letterSpacing: '0.06em', textTransform: 'uppercase'
        }}>Cancel</button>
        <button
          onClick={submit}
          disabled={!activity.trim()}
          style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
            padding: '7px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
            backgroundColor: activity.trim() ? C.ink : C.borderSoft,
            color: activity.trim() ? C.cream : C.inkSofter,
            cursor: activity.trim() ? 'pointer' : 'not-allowed',
            letterSpacing: '0.06em', textTransform: 'uppercase'
          }}
        >Add activity</button>
      </div>
    </ModalFrame>
  );
}

function NewWorkflowDialog({ existingNames, onSubmit, onClose }) {
  const [name, setName] = useState('');
  const [phases, setPhases] = useState([...DEFAULT_PHASES]);
  const [newPhase, setNewPhase] = useState('');

  function submit() {
    if (!name.trim() || phases.length === 0) return;
    onSubmit({ name: name.trim(), phases });
    onClose();
  }
  function addPhase() {
    if (!newPhase.trim()) return;
    setPhases([...phases, newPhase.trim()]);
    setNewPhase('');
  }
  function removePhase(idx) {
    setPhases(phases.filter((_, i) => i !== idx));
  }

  const inputStyle = {
    width: '100%', fontFamily: 'Fraunces, Georgia, serif', fontSize: 14,
    padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 2,
    backgroundColor: C.paper, color: C.ink, boxSizing: 'border-box'
  };

  const nameError = name.trim() && existingNames.includes(name.trim().toLowerCase());

  return (
    <ModalFrame title="Add workflow" subtitle="New workflow" onClose={onClose}>
      <DialogField label="Workflow name" hint="E.g., Podcast, Print magazine, Press release, Social campaign">
        <input
          type="text" value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') submit(); }}
          placeholder="e.g., Podcast"
          style={{ ...inputStyle, borderColor: nameError ? C.accentWarm : C.border }}
          autoFocus
        />
        {nameError && (
          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.accentWarm, marginTop: 4 }}>
            A workflow with this name already exists.
          </div>
        )}
      </DialogField>

      <DialogField label="Phases" hint="The sequence of stages an item moves through. Defaults to standard editorial phases — customize freely.">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
          {phases.map((p, i) => (
            <div key={i} style={{
              display: 'flex', gap: 6, alignItems: 'center',
              padding: '6px 10px', backgroundColor: C.cream,
              border: `1px solid ${C.borderSoft}`
            }}>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.inkSofter, width: 18 }}>
                {i + 1}.
              </span>
              <input
                type="text" value={p}
                onChange={e => setPhases(phases.map((ph, idx) => idx === i ? e.target.value : ph))}
                style={{
                  flex: 1, fontFamily: 'Fraunces, Georgia, serif', fontSize: 13,
                  padding: '2px 4px', border: 'none', backgroundColor: 'transparent',
                  color: C.ink
                }}
              />
              <button onClick={() => removePhase(i)} disabled={phases.length === 1} style={{
                background: 'none', border: 'none', padding: 2,
                cursor: phases.length === 1 ? 'not-allowed' : 'pointer',
                opacity: phases.length === 1 ? 0.3 : 1,
                color: C.inkSofter, display: 'flex'
              }}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text" value={newPhase}
            onChange={e => setNewPhase(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPhase(); } }}
            placeholder="+ add phase…"
            style={{ ...inputStyle, fontSize: 12 }}
          />
          <button onClick={addPhase} disabled={!newPhase.trim()} style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
            padding: '4px 10px', border: `1px solid ${C.ink}`, borderRadius: 2,
            backgroundColor: newPhase.trim() ? C.ink : C.borderSoft,
            color: newPhase.trim() ? C.cream : C.inkSofter,
            cursor: newPhase.trim() ? 'pointer' : 'not-allowed'
          }}>
            <Plus size={10} />
          </button>
        </div>
      </DialogField>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
        <button onClick={onClose} style={{
          fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
          padding: '7px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
          backgroundColor: C.paper, color: C.ink, cursor: 'pointer',
          letterSpacing: '0.06em', textTransform: 'uppercase'
        }}>Cancel</button>
        <button
          onClick={submit}
          disabled={!name.trim() || nameError || phases.length === 0}
          style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
            padding: '7px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
            backgroundColor: (name.trim() && !nameError && phases.length > 0) ? C.ink : C.borderSoft,
            color: (name.trim() && !nameError && phases.length > 0) ? C.cream : C.inkSofter,
            cursor: (name.trim() && !nameError && phases.length > 0) ? 'pointer' : 'not-allowed',
            letterSpacing: '0.06em', textTransform: 'uppercase'
          }}
        >Create workflow</button>
      </div>
    </ModalFrame>
  );
}

function DeleteWorkflowDialog({ workflow, onConfirm, onClose }) {
  return (
    <ModalFrame title="Delete workflow?" subtitle="Confirm removal" onClose={onClose}>
      <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 14, color: C.ink, lineHeight: 1.55, marginBottom: 20 }}>
        Permanently delete <strong>{workflow.name}</strong> and all {workflow.activities.length} {workflow.activities.length === 1 ? 'activity' : 'activities'} inside it? This can't be undone. Export the JSON first if you want a backup.
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={onClose} style={{
          fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
          padding: '7px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
          backgroundColor: C.paper, color: C.ink, cursor: 'pointer',
          letterSpacing: '0.06em', textTransform: 'uppercase'
        }}>Cancel</button>
        <button onClick={() => { onConfirm(); onClose(); }} style={{
          fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
          padding: '7px 14px', border: `1px solid ${C.accentWarm}`, borderRadius: 2,
          backgroundColor: C.accentWarm, color: C.cream, cursor: 'pointer',
          letterSpacing: '0.06em', textTransform: 'uppercase'
        }}>Delete workflow</button>
      </div>
    </ModalFrame>
  );
}

function EditWorkflowDialog({ workflow, existingNames, onSubmit, onClose }) {
  // Each phase tracked as { originalName, currentName }; new ones have originalName=null
  const [name, setName] = useState(workflow.name);
  const [phases, setPhases] = useState(
    workflow.phases.map(p => ({ originalName: p, currentName: p }))
  );
  const [newPhase, setNewPhase] = useState('');

  function rename(idx, value) {
    setPhases(phases.map((p, i) => i === idx ? { ...p, currentName: value } : p));
  }
  function removePhase(idx) {
    setPhases(phases.filter((_, i) => i !== idx));
  }
  function move(idx, direction) {
    const target = idx + direction;
    if (target < 0 || target >= phases.length) return;
    const copy = [...phases];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setPhases(copy);
  }
  function addPhase() {
    if (!newPhase.trim()) return;
    setPhases([...phases, { originalName: null, currentName: newPhase.trim() }]);
    setNewPhase('');
  }

  function activityCount(originalName) {
    if (!originalName) return 0;
    return workflow.activities.filter(a => a.phase === originalName).length;
  }

  function submit() {
    if (!name.trim() || phases.length === 0) return;
    // Validate: no duplicate currentNames, no empty currentNames
    const names = phases.map(p => p.currentName.trim());
    if (names.some(n => !n)) return;
    if (new Set(names).size !== names.length) return;
    onSubmit({
      name: name.trim(),
      phases: phases.map(p => ({ originalName: p.originalName, currentName: p.currentName.trim() }))
    });
    onClose();
  }

  const inputStyle = {
    width: '100%', fontFamily: 'Fraunces, Georgia, serif', fontSize: 14,
    padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 2,
    backgroundColor: C.paper, color: C.ink, boxSizing: 'border-box'
  };

  const nameUnchanged = name.trim().toLowerCase() === workflow.name.toLowerCase();
  const nameError = name.trim() && !nameUnchanged && existingNames.includes(name.trim().toLowerCase());
  const names = phases.map(p => p.currentName.trim());
  const hasDuplicates = new Set(names).size !== names.length;
  const hasEmpty = names.some(n => !n);
  const canSubmit = name.trim() && !nameError && phases.length > 0 && !hasDuplicates && !hasEmpty;

  return (
    <ModalFrame title="Edit workflow" subtitle={`Editing ${workflow.name}`} onClose={onClose}>
      <DialogField label="Workflow name">
        <input
          type="text" value={name}
          onChange={e => setName(e.target.value)}
          style={{ ...inputStyle, borderColor: nameError ? C.accentWarm : C.border }}
        />
        {nameError && (
          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.accentWarm, marginTop: 4 }}>
            A workflow with this name already exists.
          </div>
        )}
      </DialogField>

      <DialogField label="Phases" hint="Rename inline. Reorder with arrows. Delete only allowed when a phase has no activities — move activities to a different phase first.">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
          {phases.map((p, i) => {
            const count = activityCount(p.originalName);
            const canDelete = count === 0;
            const isRenamed = p.originalName && p.originalName !== p.currentName.trim();
            const isNew = p.originalName === null;
            return (
              <div key={i} style={{
                display: 'flex', gap: 6, alignItems: 'center',
                padding: '6px 10px',
                backgroundColor: isNew ? C.editing : (isRenamed ? C.highlight : C.cream),
                border: `1px solid ${isNew || isRenamed ? C.accentWarm : C.borderSoft}`
              }}>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.inkSofter, width: 18 }}>
                  {i + 1}.
                </span>
                <input
                  type="text" value={p.currentName}
                  onChange={e => rename(i, e.target.value)}
                  style={{
                    flex: 1, fontFamily: 'Fraunces, Georgia, serif', fontSize: 13,
                    padding: '2px 4px', border: 'none', backgroundColor: 'transparent',
                    color: C.ink
                  }}
                />
                {count > 0 && (
                  <span title={`${count} ${count === 1 ? 'activity' : 'activities'} in this phase`} style={{
                    fontSize: 9, fontFamily: 'JetBrains Mono, monospace',
                    color: C.inkSoft, letterSpacing: '0.04em', whiteSpace: 'nowrap'
                  }}>
                    {count} {count === 1 ? 'item' : 'items'}
                  </span>
                )}
                {isRenamed && (
                  <span title={`Was: ${p.originalName}`} style={{
                    fontSize: 9, fontFamily: 'JetBrains Mono, monospace',
                    color: C.accentWarm, letterSpacing: '0.04em'
                  }}>
                    renamed
                  </span>
                )}
                {isNew && (
                  <span style={{
                    fontSize: 9, fontFamily: 'JetBrains Mono, monospace',
                    color: C.accentWarm, letterSpacing: '0.04em'
                  }}>
                    new
                  </span>
                )}
                <div style={{ display: 'flex' }}>
                  <button onClick={() => move(i, -1)} disabled={i === 0} title="Move up" style={{
                    background: 'none', border: 'none', padding: 2,
                    cursor: i === 0 ? 'not-allowed' : 'pointer',
                    opacity: i === 0 ? 0.3 : 1, color: C.inkSofter, display: 'flex'
                  }}>
                    <ChevronDown size={11} style={{ transform: 'rotate(180deg)' }} />
                  </button>
                  <button onClick={() => move(i, 1)} disabled={i === phases.length - 1} title="Move down" style={{
                    background: 'none', border: 'none', padding: 2,
                    cursor: i === phases.length - 1 ? 'not-allowed' : 'pointer',
                    opacity: i === phases.length - 1 ? 0.3 : 1, color: C.inkSofter, display: 'flex'
                  }}>
                    <ChevronDown size={11} />
                  </button>
                </div>
                <button onClick={() => removePhase(i)} disabled={!canDelete || phases.length === 1}
                  title={
                    phases.length === 1 ? 'Workflows need at least one phase' :
                    !canDelete ? 'Phase has activities — move or delete them first' :
                    'Remove phase'
                  }
                  style={{
                    background: 'none', border: 'none', padding: 2,
                    cursor: (canDelete && phases.length > 1) ? 'pointer' : 'not-allowed',
                    opacity: (canDelete && phases.length > 1) ? 1 : 0.3,
                    color: C.inkSofter, display: 'flex'
                  }}>
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text" value={newPhase}
            onChange={e => setNewPhase(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPhase(); } }}
            placeholder="+ add phase…"
            style={{ ...inputStyle, fontSize: 12 }}
          />
          <button onClick={addPhase} disabled={!newPhase.trim()} style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
            padding: '4px 10px', border: `1px solid ${C.ink}`, borderRadius: 2,
            backgroundColor: newPhase.trim() ? C.ink : C.borderSoft,
            color: newPhase.trim() ? C.cream : C.inkSofter,
            cursor: newPhase.trim() ? 'pointer' : 'not-allowed'
          }}>
            <Plus size={10} />
          </button>
        </div>
        {hasDuplicates && (
          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.accentWarm, marginTop: 8 }}>
            Phase names must be unique.
          </div>
        )}
        {hasEmpty && (
          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.accentWarm, marginTop: 8 }}>
            Phase names can't be empty.
          </div>
        )}
      </DialogField>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
        <button onClick={onClose} style={{
          fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
          padding: '7px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
          backgroundColor: C.paper, color: C.ink, cursor: 'pointer',
          letterSpacing: '0.06em', textTransform: 'uppercase'
        }}>Cancel</button>
        <button
          onClick={submit}
          disabled={!canSubmit}
          style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
            padding: '7px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
            backgroundColor: canSubmit ? C.ink : C.borderSoft,
            color: canSubmit ? C.cream : C.inkSofter,
            cursor: canSubmit ? 'pointer' : 'not-allowed',
            letterSpacing: '0.06em', textTransform: 'uppercase'
          }}
        >Save changes</button>
      </div>
    </ModalFrame>
  );
}

function ScenarioBanner({ scenario, activities }) {
  if (scenario.id === 'baseline') return null;
  const affectedGenerics = Object.keys(scenario.overrides);
  const affectedActivities = activities.filter(a => affectedGenerics.includes(a.parent) && a.inherited?.applicability);
  return (
    <div style={{ backgroundColor: C.highlight, borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`, padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 16 }}>
      <Sparkles size={16} color={C.accentWarm} />
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.accentWarm, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 3, fontWeight: 600 }}>
          ★ Scenario active · {scenario.name}
        </div>
        <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 13, color: C.ink, lineHeight: 1.5 }}>
          {scenario.description}
        </div>
        <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.inkSoft, marginTop: 6, letterSpacing: '0.04em' }}>
          AFFECTS {affectedActivities.length} {affectedActivities.length === 1 ? 'ACTIVITY' : 'ACTIVITIES'} VIA INHERITANCE:
          {' '}{affectedActivities.map(a => a.activity).join(' · ')}
        </div>
      </div>
    </div>
  );
}

function LegendBlock({ title, items }) {
  return (
    <div>
      <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 9, color: C.inkSoft, marginBottom: 6, fontWeight: 600, letterSpacing: '0.06em' }}>{title}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {items.map((it, i) => (
          <Pill key={i} color={it.color} bg={it.bg}>
            {it.dot && <Dot color={it.dot} />}{it.label}
          </Pill>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// MAIN APP
// =============================================================================

export default function App() {
  const [data, setData] = useState({
    taxonomy: TAXONOMY_INITIAL,
    workflows: WORKFLOWS_INITIAL,
  });
  const [workflowId, setWorkflowId] = useState('newsletter');
  const [view, setView] = useState('phases');
  const [scenarioId, setScenarioId] = useState('baseline');
  const [selection, setSelection] = useState(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [newActivityFor, setNewActivityFor] = useState(null); // phase name or null
  const [showNewWorkflow, setShowNewWorkflow] = useState(false);
  const [showEditWorkflow, setShowEditWorkflow] = useState(false);
  const [showDeleteWorkflow, setShowDeleteWorkflow] = useState(false);

  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=JetBrains+Mono:wght@400;500;600&display=swap';
    document.head.appendChild(link);
    return () => { try { document.head.removeChild(link); } catch(e){} };
  }, []);

  const workflow = data.workflows[workflowId];
  const scenario = SCENARIOS.find(s => s.id === scenarioId);
  const activities = workflow.activities;

  // Updaters
  function updateActivity(activityId, updates) {
    setData(prev => ({
      ...prev,
      workflows: {
        ...prev.workflows,
        [workflowId]: {
          ...prev.workflows[workflowId],
          activities: prev.workflows[workflowId].activities.map(a =>
            a.id === activityId ? { ...a, ...updates } : a
          )
        }
      }
    }));
  }

  function updateGeneric(genericId, updates) {
    setData(prev => ({
      ...prev,
      taxonomy: { ...prev.taxonomy, [genericId]: { ...prev.taxonomy[genericId], ...updates } }
    }));
  }

  function addActivity({ phase, activity, description, parent }) {
    const parentGen = data.taxonomy[parent];
    const newActivity = {
      id: newId(),
      phase, activity, description,
      parent,
      applicability: parentGen?.applicability || 'none',
      mode: parentGen?.mode || 'human',
      inherited: { applicability: true, mode: true, riskTypes: true },
      riskTypes: parentGen?.riskTypes ? [...parentGen.riskTypes] : [],
      opportunityType: 'none',
      action: 'pilot',
      rationale: '',
      evidence: [],
      prerequisites: [],
      usingAI: false,
      notes: ''
    };
    setData(prev => ({
      ...prev,
      workflows: {
        ...prev.workflows,
        [workflowId]: {
          ...prev.workflows[workflowId],
          activities: [...prev.workflows[workflowId].activities, newActivity]
        }
      }
    }));
    setSelection({ kind: 'activity', id: newActivity.id });
  }

  function deleteActivity(activityId) {
    setData(prev => ({
      ...prev,
      workflows: {
        ...prev.workflows,
        [workflowId]: {
          ...prev.workflows[workflowId],
          activities: prev.workflows[workflowId].activities
            .filter(a => a.id !== activityId)
            .map(a => ({ ...a, prerequisites: a.prerequisites.filter(p => p !== activityId) }))
        }
      }
    }));
  }

  function addWorkflow({ name, phases }) {
    const id = newId();
    const newWf = { id, name, phases, activities: [] };
    setData(prev => ({ ...prev, workflows: { ...prev.workflows, [id]: newWf } }));
    setWorkflowId(id);
    setSelection(null);
  }

  function deleteWorkflow(wfId) {
    const remaining = Object.keys(data.workflows).filter(k => k !== wfId);
    if (remaining.length === 0) return; // never allow zero workflows
    setData(prev => {
      const newWorkflows = { ...prev.workflows };
      delete newWorkflows[wfId];
      return { ...prev, workflows: newWorkflows };
    });
    if (workflowId === wfId) {
      setWorkflowId(remaining[0]);
      setSelection(null);
    }
  }

  function editWorkflow({ name, phases }) {
    // phases is array of { originalName, currentName }
    // Build rename map for activities currently in renamed phases
    const renames = {};
    phases.forEach(p => {
      if (p.originalName && p.originalName !== p.currentName) {
        renames[p.originalName] = p.currentName;
      }
    });
    const newPhaseOrder = phases.map(p => p.currentName);
    setData(prev => ({
      ...prev,
      workflows: {
        ...prev.workflows,
        [workflowId]: {
          ...prev.workflows[workflowId],
          name,
          phases: newPhaseOrder,
          activities: prev.workflows[workflowId].activities.map(a => (
            renames[a.phase] ? { ...a, phase: renames[a.phase] } : a
          ))
        }
      }
    }));
  }

  function resetAll() {
    setData({ taxonomy: TAXONOMY_INITIAL, workflows: WORKFLOWS_INITIAL });
    setSelection(null);
    setShowResetConfirm(false);
  }

  function exportJSON() {
    const exportObj = {
      version: '2.0',
      paperReference: PAPER_REFERENCE,
      schema: EXPORT_SCHEMA,
      exportedAt: new Date().toISOString(),
      activeWorkflow: workflowId,
      activeScenario: scenarioId,
      taxonomy: data.taxonomy,
      scenarios: SCENARIOS,
      workflows: data.workflows,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `editorial-ai-tool-v2-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Selection resolution
  const selectedActivity = selection?.kind === 'activity'
    ? activities.find(a => a.id === selection.id) : null;
  const selectedResolved = selectedActivity ? resolveActivity(selectedActivity, data.taxonomy, scenario) : null;
  const selectedGeneric = selection?.kind === 'generic' ? data.taxonomy[selection.id] : null;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: C.cream, fontFamily: 'Fraunces, Georgia, serif', color: C.ink }}>
      {/* MASTHEAD */}
      <header style={{ padding: '20px 24px 16px', borderBottom: `2px solid ${C.ink}`, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: C.inkSoft, letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 4 }}>
            v2.0 · Activity-level AI applicability mapping
          </div>
          <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 36, fontWeight: 600, color: C.ink, letterSpacing: '-0.025em', lineHeight: 1 }}>
            Editorial AI Operations
          </div>
          <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontStyle: 'italic', fontSize: 13, color: C.inkSoft, marginTop: 6, maxWidth: 540, lineHeight: 1.5 }}>
            Maps a comms workflow against the MIT Sloan deep ontology of work activities
            (Cai et al., 2026). Click any activity card or generic to edit. Changes to generics
            ripple to inheriting children.
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 240 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={exportJSON}
              style={{
                flex: 1, fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
                padding: '6px 10px', border: `1px solid ${C.ink}`, borderRadius: 2,
                backgroundColor: C.ink, color: C.cream, cursor: 'pointer',
                letterSpacing: '0.08em', textTransform: 'uppercase',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
              }}
            >
              <Download size={11} />Export JSON
            </button>
            <button
              onClick={() => setShowResetConfirm(true)}
              title="Restore initial v2 data"
              style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 10,
                padding: '6px 10px', border: `1px solid ${C.ink}`, borderRadius: 2,
                backgroundColor: C.paper, color: C.ink, cursor: 'pointer',
                letterSpacing: '0.08em', textTransform: 'uppercase',
                display: 'flex', alignItems: 'center', gap: 6
              }}
            >
              <RotateCcw size={11} />Reset
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <label style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSoft }}>
              Scenario
            </label>
            <select
              value={scenarioId}
              onChange={e => setScenarioId(e.target.value)}
              style={{
                fontFamily: 'Fraunces, Georgia, serif', fontSize: 14,
                padding: '5px 10px',
                backgroundColor: C.paper, color: C.ink,
                border: `1px solid ${C.ink}`, borderRadius: 0,
                cursor: 'pointer', appearance: 'none',
                backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'><path fill='%231a1614' d='M0 0l6 8 6-8z'/></svg>")`,
                backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px center', paddingRight: 30
              }}
            >
              {SCENARIOS.map(s => (
                <option key={s.id} value={s.id}>{s.id === 'baseline' ? s.name : `★ ${s.name}`}</option>
              ))}
            </select>
            <div style={{
              fontFamily: 'Fraunces, Georgia, serif', fontStyle: 'italic',
              fontSize: 11, color: C.inkSofter, lineHeight: 1.4, marginTop: 2
            }}>
              Try a hypothetical future to see how a new AI capability would ripple through your activities via inheritance (paper §3.3).
            </div>
          </div>
        </div>
      </header>

      {/* SECONDARY NAV */}
      <div style={{ padding: '12px 24px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 0, alignItems: 'baseline' }}>
          <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 9, color: C.inkSofter, marginRight: 10, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Workflow</span>
          {Object.values(data.workflows).map((w, i, arr) => (
            <button
              key={w.id}
              onClick={() => { setWorkflowId(w.id); setSelection(null); }}
              style={{
                padding: '4px 12px', margin: 0,
                background: workflowId === w.id ? C.ink : 'transparent',
                color: workflowId === w.id ? C.cream : C.ink,
                border: `1px solid ${C.ink}`,
                borderRight: 'none',
                fontFamily: 'Fraunces, Georgia, serif', fontSize: 14, cursor: 'pointer'
              }}
            >
              {w.name} <span style={{ fontSize: 10, opacity: 0.6, marginLeft: 4 }}>{w.activities.length}</span>
            </button>
          ))}
          <button
            onClick={() => setShowNewWorkflow(true)}
            title="Add a new workflow"
            style={{
              padding: '4px 12px',
              background: 'transparent', color: C.ink,
              border: `1px solid ${C.ink}`,
              borderRight: 'none',
              fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
              letterSpacing: '0.06em'
            }}
          >
            <Plus size={12} /> New
          </button>
          <button
            onClick={() => setShowEditWorkflow(true)}
            title={`Edit ${data.workflows[workflowId].name} — rename, add/remove/reorder phases`}
            style={{
              padding: '4px 12px',
              background: 'transparent', color: C.ink,
              border: `1px solid ${C.ink}`,
              borderRight: Object.keys(data.workflows).length > 1 ? 'none' : `1px solid ${C.ink}`,
              fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
              letterSpacing: '0.06em'
            }}
          >
            <Edit3 size={11} /> Edit
          </button>
          {Object.keys(data.workflows).length > 1 && (
            <button
              onClick={() => setShowDeleteWorkflow(true)}
              title={`Delete ${data.workflows[workflowId].name}`}
              style={{
                padding: '4px 10px',
                background: 'transparent', color: C.accentWarm,
                border: `1px solid ${C.ink}`,
                fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
                cursor: 'pointer', display: 'flex', alignItems: 'center'
              }}
            >
              <Minus size={12} />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 0, alignItems: 'baseline', marginLeft: 'auto' }}>
          <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 9, color: C.inkSofter, marginRight: 10, letterSpacing: '0.12em', textTransform: 'uppercase' }}>View</span>
          {[
            { id: 'phases',  label: 'Workflow phases', icon: Workflow },
            { id: 'domains', label: 'Paper taxonomy',  icon: Layers },
            { id: 'tree',    label: 'Inheritance tree',icon: GitBranch },
          ].map((v, i, arr) => {
            const Icon = v.icon;
            const active = view === v.id;
            return (
              <button
                key={v.id}
                onClick={() => setView(v.id)}
                style={{
                  padding: '4px 12px',
                  background: active ? C.ink : 'transparent',
                  color: active ? C.cream : C.ink,
                  border: `1px solid ${C.ink}`,
                  borderRight: i === arr.length - 1 ? `1px solid ${C.ink}` : 'none',
                  fontFamily: 'Fraunces, Georgia, serif', fontSize: 14,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                }}
              >
                <Icon size={12} />
                {v.label}
              </button>
            );
          })}
        </div>
      </div>

      <ScenarioBanner scenario={scenario} activities={activities} />

      {/* MAIN VIEW */}
      <main style={{ padding: '24px 0 0' }}>
        {view === 'phases'  && <PhaseView  workflow={workflow} activities={activities} scenario={scenario} taxonomy={data.taxonomy} onSelect={setSelection} onAddActivity={phase => setNewActivityFor(phase)} />}
        {view === 'domains' && <DomainView activities={activities} scenario={scenario} taxonomy={data.taxonomy} onSelect={setSelection} />}
        {view === 'tree'    && <TreeView   activities={activities} scenario={scenario} taxonomy={data.taxonomy} onSelect={setSelection} />}
      </main>

      {/* LEGEND */}
      <footer style={{ borderTop: `1px solid ${C.border}`, padding: '16px 24px 32px', backgroundColor: C.paper, marginTop: 40 }}>
        <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.inkSoft, marginBottom: 10 }}>Legend</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <LegendBlock title="Applicability" items={Object.values(APPLICABILITY).map(v => ({ label: v.label, dot: v.dot, bg: v.bg, color: v.color }))} />
          <LegendBlock title="Mode"          items={Object.values(MODE).map(v => ({ label: v.label, bg: v.bg, color: v.color }))} />
          <LegendBlock title="Action"        items={Object.values(ACTION).map(v => ({ label: v.label, bg: v.bg, color: v.color }))} />
          <LegendBlock title="Risk types"    items={Object.values(RISK_TYPES).map(v => ({ label: v.label, bg: v.bg, color: v.color }))} />
        </div>
        <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px dashed ${C.borderSoft}`, fontFamily: 'Fraunces, Georgia, serif', fontStyle: 'italic', fontSize: 11, color: C.inkSofter, lineHeight: 1.6 }}>
          Section references map to Cai, A., YeckehZaare, I., Sun, S., Charisi, V., Wang, X., Imran, A.,
          Laubacher, R., Prakash, A., &amp; Malone, T. W. (2026). <em>Where can AI be used? Insights from a
          deep ontology of work activities.</em> MIT Center for Collective Intelligence. arXiv:2603.20619v1.
        </div>
      </footer>

      {/* DETAIL DRAWER */}
      {selectedActivity && (
        <ActivityDetail
          activity={selectedActivity}
          resolved={selectedResolved}
          taxonomy={data.taxonomy}
          allActivities={activities}
          onUpdate={updates => updateActivity(selectedActivity.id, updates)}
          onDelete={() => deleteActivity(selectedActivity.id)}
          onClose={() => setSelection(null)}
        />
      )}
      {selectedGeneric && (
        <GenericDetail
          generic={selectedGeneric}
          scenario={scenario}
          taxonomy={data.taxonomy}
          activities={activities}
          onUpdate={updateGeneric}
          onClose={() => setSelection(null)}
        />
      )}

      {/* RESET CONFIRM MODAL */}
      {showResetConfirm && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(26, 22, 20, 0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100
        }}
        onClick={() => setShowResetConfirm(false)}
        >
          <div onClick={e => e.stopPropagation()} style={{
            backgroundColor: C.paper, padding: 28, maxWidth: 400,
            border: `1px solid ${C.ink}`, boxShadow: '0 12px 48px rgba(0,0,0,0.2)'
          }}>
            <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 22, fontWeight: 600, color: C.ink, marginBottom: 10, letterSpacing: '-0.02em' }}>
              Reset all changes?
            </div>
            <div style={{ fontFamily: 'Fraunces, Georgia, serif', fontStyle: 'italic', fontSize: 13, color: C.inkSoft, marginBottom: 20, lineHeight: 1.5 }}>
              This will restore all activities, generics, and inheritance settings to the initial v2 data. Any edits you've made will be lost. Export first if you want to keep them.
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setShowResetConfirm(false)} style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
                padding: '6px 14px', border: `1px solid ${C.ink}`, borderRadius: 2,
                backgroundColor: C.paper, color: C.ink, cursor: 'pointer',
                letterSpacing: '0.06em', textTransform: 'uppercase'
              }}>Cancel</button>
              <button onClick={resetAll} style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
                padding: '6px 14px', border: `1px solid ${C.accentWarm}`, borderRadius: 2,
                backgroundColor: C.accentWarm, color: C.cream, cursor: 'pointer',
                letterSpacing: '0.06em', textTransform: 'uppercase'
              }}>Reset</button>
            </div>
          </div>
        </div>
      )}

      {/* NEW ACTIVITY DIALOG */}
      {newActivityFor !== null && (
        <NewActivityDialog
          workflow={workflow}
          taxonomy={data.taxonomy}
          defaultPhase={newActivityFor}
          onSubmit={addActivity}
          onClose={() => setNewActivityFor(null)}
        />
      )}

      {/* NEW WORKFLOW DIALOG */}
      {showNewWorkflow && (
        <NewWorkflowDialog
          existingNames={Object.values(data.workflows).map(w => w.name.toLowerCase())}
          onSubmit={addWorkflow}
          onClose={() => setShowNewWorkflow(false)}
        />
      )}

      {/* EDIT WORKFLOW DIALOG */}
      {showEditWorkflow && (
        <EditWorkflowDialog
          workflow={workflow}
          existingNames={Object.values(data.workflows).map(w => w.name.toLowerCase())}
          onSubmit={editWorkflow}
          onClose={() => setShowEditWorkflow(false)}
        />
      )}

      {/* DELETE WORKFLOW DIALOG */}
      {showDeleteWorkflow && (
        <DeleteWorkflowDialog
          workflow={workflow}
          onConfirm={() => deleteWorkflow(workflowId)}
          onClose={() => setShowDeleteWorkflow(false)}
        />
      )}
    </div>
  );
}
