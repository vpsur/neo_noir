import React from 'react';
import { Suspect } from '../api';

const SUSPECT_EMOJIS = ['🕵️', '👤', '🧑‍💼', '👩‍🔬', '🧑‍🎤', '👨‍⚕️'];

interface Props {
  suspects: Suspect[];
  onAccuse: (suspectRef: string) => void;
  onClose: () => void;
}

export default function AccusationModal({ suspects, onAccuse, onClose }: Props) {
  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.box} onClick={e => e.stopPropagation()}>
        <div style={styles.title}>⚖ ACUSACIÓN FORMAL</div>
        <div style={styles.desc}>
          Detective Vance, ha llegado el momento. Basándose en las evidencias y los
          interrogatorios, ¿a quién acusa formalmente del crimen?
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {suspects.map((s, i) => (
            <button
              key={s.id}
              style={styles.choice}
              onClick={() => onAccuse(s.suspect_ref)}
            >
              <span style={{ fontSize: '1.5rem' }}>{SUSPECT_EMOJIS[i % SUSPECT_EMOJIS.length]}</span>
              <div>
                <div style={styles.choiceName}>{s.name}</div>
                <div style={styles.choiceOcc}>{s.occupation}</div>
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
          <button style={styles.btnCancel} onClick={onClose}>CANCELAR</button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.87)',
    zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '2rem',
  },
  box: {
    background: 'var(--bg2)', border: '1px solid var(--magenta)',
    boxShadow: 'var(--glow-m)', padding: '2rem',
    maxWidth: '500px', width: '100%', animation: 'fadeIn 0.25s ease',
  },
  title: { fontFamily: 'Orbitron, monospace', fontSize: '0.95rem', color: 'var(--magenta)', letterSpacing: '3px', marginBottom: '1rem', textTransform: 'uppercase' },
  desc: { fontSize: '0.8rem', color: 'var(--text-dim)', lineHeight: '1.6', marginBottom: '1.5rem' },
  choice: {
    background: 'var(--bg3)', border: '1px solid var(--border)',
    padding: '0.85rem 1rem', cursor: 'pointer', color: 'var(--text)',
    transition: 'all 0.15s', textAlign: 'left', display: 'flex',
    alignItems: 'center', gap: '1rem', width: '100%',
    fontFamily: 'Share Tech Mono, monospace', fontSize: '0.82rem',
  },
  choiceName: { fontFamily: 'Orbitron, monospace', fontSize: '0.75rem', color: 'var(--text)', marginBottom: '0.2rem' },
  choiceOcc: { fontSize: '0.68rem', color: 'var(--text-dim)' },
  btnCancel: { background: 'transparent', border: '1px solid var(--text-dim)', color: 'var(--text-dim)', fontFamily: 'Orbitron, monospace', fontSize: '0.65rem', letterSpacing: '2px', padding: '0.5rem 1rem', cursor: 'pointer', textTransform: 'uppercase' },
};
