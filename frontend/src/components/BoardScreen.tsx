import React, { useState } from 'react';
import { Case, Suspect } from '../api';

const SUSPECT_EMOJIS = ['🕵️','👤','🧑‍💼','👩‍🔬','🧑‍🎤','👨‍⚕️'];
const CLUE_ICONS = ['⌚','📝','🔫','🧪','💉','🔑','📱','🩸','🧤','💊'];

interface Props {
  caseData: Case;
  agentName: string;
  onLogout: () => void;
  onBack: () => void;
  connectedClues: Set<string>;
  onToggleClue: (clueRef: string) => void;
  onInterrogate: (suspect: Suspect) => void;
  onAccuse: () => void;
}

export default function BoardScreen({ caseData, agentName, connectedClues, onToggleClue, onInterrogate, onAccuse, onLogout, onBack }: Props) {
  return (
    <div style={styles.wrapper}>
      {/* Nav */}
      <div style={styles.nav}>
        <div style={styles.logo}>NEO-NOIR</div>
        <div style={styles.navCase}>
          CASO: <span style={{ color: 'var(--amber)' }}>{caseData.case_code}</span>
          &nbsp;|&nbsp;
          DETECTIVE: <span style={{ color: 'var(--cyan)' }}>{agentName.toUpperCase()}</span>
          &nbsp;|&nbsp;
          <span style={styles.livePill}>● CASO ACTIVO</span>
        </div>
        <div style={styles.navRight}>
        <button style={{...styles.btnMagenta, borderColor:"var(--text-dim)", color:"var(--text-dim)", fontSize:"0.6rem"}} onClick={onBack}>← CASOS</button>
        <button style={{...styles.btnMagenta, borderColor:"var(--red)", color:"var(--red)", fontSize:"0.6rem"}} onClick={onLogout}>SALIR</button>
          <span style={{ fontFamily: 'Orbitron, monospace', fontSize: '0.62rem', color: 'var(--amber)', letterSpacing: '1px' }}>
            PISTAS: {connectedClues.size}/{caseData.clues.length}
          </span>
          <button style={styles.btnMagenta} onClick={onAccuse}>⚖ ACUSAR FORMALMENTE</button>
        </div>
      </div>

      {/* Content */}
      <div style={styles.content}>
        {/* Victim */}
        <div style={styles.victimPanel}>
          <SectionHeader label="FICHA DE LA VÍCTIMA" />
          <div style={styles.victimContent}>
            <div style={styles.victimPhoto}>
              ☠
              <div style={styles.deceasedTag}>DECEASED</div>
            </div>
            <div>
              <div style={styles.victimName}>{caseData.victim_name.toUpperCase()}</div>
              <div style={styles.victimDetail}>
                <span style={{ color: 'var(--amber)' }}>CAUSA DE MUERTE:</span> {caseData.victim_cause_of_death}
              </div>
              <div style={{ ...styles.victimDetail, marginTop: '0.5rem' }}>{caseData.victim_description}</div>
            </div>
          </div>
        </div>

        {/* Suspects */}
        <div style={styles.panel}>
          <SectionHeader label="SOSPECHOSOS" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {caseData.suspects.map((s, i) => (
              <SuspectCard
                key={s.id}
                suspect={s}
                emoji={SUSPECT_EMOJIS[i % SUSPECT_EMOJIS.length]}
                onInterrogate={() => onInterrogate(s)}
              />
            ))}
          </div>
        </div>

        {/* Clues + Scene */}
        <div style={{ ...styles.panel, gridColumn: '2 / 4' }}>
          <SectionHeader label="TABLÓN DE EVIDENCIAS" />
          <div style={styles.cluesGrid}>
            {caseData.clues.map((c, i) => (
              <ClueCard
                key={c.id}
                clue={c}
                icon={CLUE_ICONS[i % CLUE_ICONS.length]}
                connected={connectedClues.has(c.clue_ref)}
                onToggle={() => onToggleClue(c.clue_ref)}
              />
            ))}
          </div>

          <div style={styles.sceneBox}>
            <SectionHeader label="ESCENA DEL CRIMEN" />
            <div style={styles.sceneText}>{caseData.crime_scene}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={styles.sectionHeader}>
      <span style={styles.headerDot} />
      {label}
    </div>
  );
}

function SuspectCard({ suspect, emoji, onInterrogate }: { suspect: Suspect; emoji: string; onInterrogate: () => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={{ ...styles.suspectCard, ...(hovered ? styles.suspectCardHover : {}) }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: hovered ? 'var(--cyan)' : 'var(--text-dim)', transition: 'background 0.2s' }} />
      <div style={styles.suspectHeader}>
        <div style={styles.suspectAvatar}>{emoji}</div>
        <div style={{ flex: 1 }}>
          <div style={styles.suspectName}>{suspect.name.toUpperCase()}</div>
          <div style={styles.suspectOcc}>{suspect.occupation}</div>
        </div>
      </div>
      <div style={styles.suspectDesc}>{suspect.physical_description}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button style={styles.btnInterrogate} onClick={onInterrogate}>▶ INTERROGAR</button>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>
          Coartada: {suspect.initial_alibi.substring(0, 45)}...
        </span>
      </div>
    </div>
  );
}

function ClueCard({ clue, icon, connected, onToggle }: { clue: any; icon: string; connected: boolean; onToggle: () => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={{
        ...styles.clueCard,
        ...(hovered ? styles.clueCardHover : {}),
        ...(connected ? styles.clueCardConnected : {}),
      }}
      onClick={onToggle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {connected && <div style={styles.connectedTag}>✓ VINCULADA</div>}
      <div style={styles.clueIcon}>{icon}</div>
      <div style={styles.clueName}>{clue.name.toUpperCase()}</div>
      <div style={styles.clueDesc}>{clue.description}</div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { display: 'flex', flexDirection: 'column', minHeight: '100vh' },
  nav: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0.75rem 2rem', borderBottom: '1px solid var(--border)',
    background: 'var(--bg2)', flexShrink: 0,
  },
  logo: { fontFamily: 'Orbitron, monospace', fontSize: '0.9rem', color: 'var(--cyan)', letterSpacing: '3px', textShadow: 'var(--glow-c)' },
  navCase: { fontSize: '0.72rem', color: 'var(--text-dim)', textAlign: 'center' },
  navRight: { display: 'flex', gap: '1rem', alignItems: 'center' },
  livePill: { fontFamily: 'Orbitron, monospace', fontSize: '0.6rem', color: 'var(--red)', letterSpacing: '1px', animation: 'blink 1.5s step-end infinite' },
  btnMagenta: {
    background: 'transparent', border: '1px solid var(--magenta)', color: 'var(--magenta)',
    fontFamily: 'Orbitron, monospace', fontSize: '0.68rem', letterSpacing: '2px',
    padding: '0.55rem 1.1rem', cursor: 'pointer', textTransform: 'uppercase',
  },
  content: {
    flex: 1, display: 'grid',
    gridTemplateColumns: '1fr 1fr 1fr',
    gridTemplateRows: 'auto 1fr',
    gap: '1.25rem', padding: '1.25rem 2rem',
    overflowY: 'auto',
  },
  victimPanel: {
    gridColumn: '1 / -1', background: 'var(--bg2)',
    border: '1px solid var(--border)', padding: '1.5rem',
    animation: 'fadeIn 0.4s ease',
  },
  victimContent: { display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '1.5rem', alignItems: 'start' },
  victimPhoto: {
    width: 90, height: 110, background: 'var(--dim)',
    border: '1px solid var(--border)', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    fontSize: '2.5rem', position: 'relative', flexShrink: 0,
    flexDirection: 'column',
  },
  deceasedTag: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    background: 'rgba(255,34,68,0.85)', fontFamily: 'Orbitron, monospace',
    fontSize: '0.42rem', letterSpacing: '2px', textAlign: 'center',
    padding: '2px', color: 'white',
  },
  victimName: { fontFamily: 'Orbitron, monospace', fontSize: '1.1rem', color: 'var(--red)', textShadow: '0 0 10px rgba(255,34,68,0.4)', marginBottom: '0.5rem' },
  victimDetail: { fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: '1.6' },
  panel: { background: 'var(--bg2)', border: '1px solid var(--border)', padding: '1.5rem', animation: 'fadeIn 0.5s ease' },
  sectionHeader: {
    fontFamily: 'Orbitron, monospace', fontSize: '0.62rem', letterSpacing: '3px',
    textTransform: 'uppercase', color: 'var(--text-dim)',
    borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem',
    marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem',
  },
  headerDot: { display: 'inline-block', width: 6, height: 6, background: 'var(--cyan)', boxShadow: '0 0 6px var(--cyan)', borderRadius: '50%' },
  suspectCard: {
    background: 'var(--bg3)', border: '1px solid var(--border)',
    padding: '1rem', cursor: 'pointer', transition: 'all 0.2s',
    position: 'relative', overflow: 'hidden',
  },
  suspectCardHover: { borderColor: 'var(--cyan)', boxShadow: 'var(--glow-c)' },
  suspectHeader: { display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' },
  suspectAvatar: { width: 38, height: 46, background: 'var(--dim)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0 },
  suspectName: { fontFamily: 'Orbitron, monospace', fontSize: '0.75rem', color: 'var(--text)', marginBottom: '0.2rem' },
  suspectOcc: { fontSize: '0.68rem', color: 'var(--text-dim)' },
  suspectDesc: { fontSize: '0.7rem', color: 'var(--text-dim)', lineHeight: '1.5', marginBottom: '0.5rem' },
  btnInterrogate: {
    fontFamily: 'Share Tech Mono, monospace', fontSize: '0.68rem',
    background: 'transparent', border: '1px solid var(--magenta)', color: 'var(--magenta)',
    padding: '0.25rem 0.7rem', cursor: 'pointer', letterSpacing: '1px',
  },
  cluesGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1.25rem' },
  clueCard: {
    background: 'var(--bg3)', border: '1px solid var(--border)',
    padding: '0.85rem', cursor: 'pointer', transition: 'all 0.2s', position: 'relative',
  },
  clueCardHover: { borderColor: 'var(--amber)', boxShadow: '0 0 10px rgba(255,170,0,0.25)' },
  clueCardConnected: { borderColor: 'var(--green)', boxShadow: '0 0 8px rgba(0,255,136,0.2)' },
  connectedTag: { position: 'absolute', top: 4, right: 6, fontSize: '0.52rem', color: 'var(--green)', fontFamily: 'Orbitron, monospace', letterSpacing: '1px' },
  clueIcon: { fontSize: '1.4rem', marginBottom: '0.3rem' },
  clueName: { fontFamily: 'Orbitron, monospace', fontSize: '0.6rem', color: 'var(--amber)', letterSpacing: '1px', marginBottom: '0.25rem' },
  clueDesc: { fontSize: '0.68rem', color: 'var(--text-dim)', lineHeight: '1.4' },
  sceneBox: { background: 'var(--bg3)', border: '1px solid var(--border)', padding: '1rem' },
  sceneText: { fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: '1.7' },
};
