import React from 'react';
import { AccusationResult } from '../api';

interface Props {
  result: AccusationResult;
  onRestart: () => void;
}

export default function ResolutionScreen({ result, onRestart }: Props) {
  const { correct, guilty_suspect, accused_suspect, epilogue, clues_connected } = result;

  return (
    <div style={styles.wrapper}>
      <div style={styles.container}>
        <div style={{ ...styles.badge, color: correct ? 'var(--green)' : 'var(--red)', borderColor: correct ? 'rgba(0,255,136,0.3)' : 'rgba(255,34,68,0.3)' }}>
          {correct ? '// VEREDICTO: CULPABLE CONFIRMADO //' : '// VEREDICTO: ERROR JUDICIAL //'}
        </div>

        <div style={{ ...styles.title, color: correct ? 'var(--green)' : 'var(--red)', textShadow: correct ? '0 0 20px rgba(0,255,136,0.4)' : '0 0 20px rgba(255,34,68,0.4)' }}>
          {correct ? 'CASO RESUELTO' : 'CASO SIN RESOLVER'}
        </div>

        <div style={styles.subtitle}>
          {correct ? 'La justicia prevalece en las calles de Neo-Kyoto' : 'El asesino camina libre entre las sombras'}
        </div>

        {/* Verdict box */}
        <div style={{ ...styles.verdictBox, borderColor: correct ? 'rgba(0,255,136,0.2)' : 'rgba(255,34,68,0.2)' }}>
          <div style={styles.verdictIcon}>{correct ? '⚖' : '💀'}</div>
          <div>
            <div style={styles.verdictName}>
              {correct
                ? `${guilty_suspect.name} — CULPABLE CONFIRMADO`
                : `${accused_suspect.name} era INOCENTE`}
            </div>
            {!correct && (
              <div style={{ ...styles.verdictSub, color: 'var(--red)', marginBottom: '0.35rem' }}>
                El culpable real: {guilty_suspect.name}
              </div>
            )}
            <div style={styles.verdictSub}>
              <span style={{ color: 'var(--amber)' }}>MOTIVO REAL:</span> {guilty_suspect.hidden_motive}
            </div>
            <div style={{ ...styles.verdictSub, marginTop: '0.35rem' }}>
              <span style={{ color: 'var(--text-dim)' }}>Pistas vinculadas:</span>{' '}
              <span style={{ color: 'var(--cyan)' }}>{clues_connected}</span> de las evidencias
            </div>
          </div>
        </div>

        {/* Epilogue */}
        <div style={styles.epilogue}>{epilogue}</div>

        {/* Stats */}
        <div style={styles.statsRow}>
          <Stat label="RESULTADO" value={correct ? 'ÉXITO' : 'FRACASO'} color={correct ? 'var(--green)' : 'var(--red)'} />
          <Stat label="ACUSADO" value={accused_suspect.name} color="var(--amber)" />
          <Stat label="CULPABLE REAL" value={guilty_suspect.name} color="var(--magenta)" />
          <Stat label="PISTAS USADAS" value={String(clues_connected)} color="var(--cyan)" />
        </div>

        <div style={styles.actions}>
          <button style={styles.btnPrimary} onClick={onRestart}>NUEVO CASO</button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ textAlign: 'center', flex: 1 }}>
      <div style={{ fontFamily: 'Orbitron, monospace', fontSize: '0.55rem', letterSpacing: '2px', color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>{label}</div>
      <div style={{ fontFamily: 'Orbitron, monospace', fontSize: '0.75rem', color, letterSpacing: '1px' }}>{value}</div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '3rem 2rem',
    background: 'radial-gradient(ellipse at center, #0a0510 0%, var(--bg) 70%)',
  },
  container: { maxWidth: '750px', width: '100%', animation: 'fadeIn 0.8s ease' },
  badge: {
    fontFamily: 'Orbitron, monospace', fontSize: '0.62rem', letterSpacing: '4px',
    textAlign: 'center', marginBottom: '2rem', padding: '0.5rem',
    borderTop: '1px solid', borderBottom: '1px solid', textTransform: 'uppercase',
  },
  title: { fontFamily: 'Orbitron, monospace', fontSize: '2rem', textAlign: 'center', marginBottom: '0.5rem', lineHeight: '1.2' },
  subtitle: { fontFamily: 'Rajdhani, sans-serif', fontSize: '0.85rem', color: 'var(--text-dim)', textAlign: 'center', marginBottom: '2.5rem', letterSpacing: '2px', textTransform: 'uppercase' },
  verdictBox: {
    background: 'var(--bg2)', border: '1px solid', padding: '1.5rem',
    marginBottom: '2rem', display: 'flex', gap: '1.5rem', alignItems: 'flex-start',
  },
  verdictIcon: { fontSize: '2.5rem', flexShrink: 0 },
  verdictName: { fontFamily: 'Orbitron, monospace', fontSize: '0.9rem', color: 'var(--amber)', marginBottom: '0.5rem' },
  verdictSub: { fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: '1.5' },
  epilogue: {
    fontSize: '0.88rem', lineHeight: '2', color: 'var(--text)',
    marginBottom: '2rem', borderLeft: '2px solid var(--magenta)',
    paddingLeft: '1.5rem', fontFamily: 'Rajdhani, sans-serif', fontWeight: 300, letterSpacing: '0.5px',
  },
  statsRow: { display: 'flex', gap: '1rem', background: 'var(--bg2)', border: '1px solid var(--border)', padding: '1.25rem', marginBottom: '2rem' },
  actions: { display: 'flex', justifyContent: 'center', gap: '1rem' },
  btnPrimary: {
    background: 'transparent', border: '1px solid var(--cyan)', color: 'var(--cyan)',
    fontFamily: 'Orbitron, monospace', fontSize: '0.7rem', letterSpacing: '2px',
    padding: '0.65rem 1.5rem', cursor: 'pointer', textTransform: 'uppercase',
  },
};
