import React, { useState, useRef, useEffect } from 'react';
import { api, Case, User } from '../api';

interface Props {
  user: User;
  onCaseLoaded: (caseData: Case) => void;
  onResumeCases: (cases: Case[]) => void;
}

interface LogLine {
  text: string;
  type: 'normal' | 'highlight' | 'warn' | 'success' | 'error';
}

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

export default function TerminalScreen({ user, onCaseLoaded, onResumeCases }: Props) {
  const [loading, setLoading] = useState(false);
  const [pastCases, setPastCases] = useState<Case[]>([]);
  const [lines, setLines] = useState<LogLine[]>([
    { text: 'SISTEMA: Ciudad de Neo-Kyoto, Sector 7 — 03:47 AM', type: 'normal' },
    { text: 'PROTOCOLO: Acceso al Archivo Central de Homicidios', type: 'normal' },
    { text: `AGENTE VERIFICADO: ${(user.agent_name || user.email).toUpperCase()}`, type: 'highlight' },
    { text: '────────────────────────────────────────────────', type: 'normal' },
    { text: '⚠ ACCESO CONCEDIDO. Consultando casos activos...', type: 'warn' },
  ]);
  const outputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadPastCases();
  // eslint-disable-line
  }, []);

  useEffect(() => {
    if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
  }, [lines]);

  const addLine = (text: string, type: LogLine['type'] = 'normal') => {
    setLines(prev => [...prev, { text, type }]);
  };

  const loadPastCases = async () => {
    try {
      const cases = await api.listCases();
      const active = cases.filter(c => c.is_solved === null);
      const solved = cases.filter(c => c.is_solved !== null);
      setPastCases(cases);

      if (active.length > 0) {
        addLine('');
        addLine(`CASOS ACTIVOS ENCONTRADOS: ${active.length}`, 'warn');
        active.forEach(c => addLine(`  → ${c.case_code} | Víctima: ${c.victim_name}`, 'highlight'));
        addLine('');
        addLine(`CASOS RESUELTOS: ${solved.length}`, 'normal');
      } else {
        addLine('');
        addLine('No hay casos activos. Genera un nuevo caso.', 'normal');
      }
    } catch (e) {
      addLine('Error cargando casos anteriores.', 'error');
    }
  };

  const handleNewCase = async () => {
    if (loading) return;
    setLoading(true);

    addLine('');
    addLine('GENERANDO NUEVO CASO CON IA — ESPERE...', 'highlight');
    await delay(300);
    addLine('Consultando Archivo de Homicidios de Neo-Kyoto...');

    try {
      const caseData = await api.generateCase();
      addLine(`VÍCTIMA IDENTIFICADA: ${caseData.victim_name.toUpperCase()}`, 'error');
      await delay(300);
      addLine(`SOSPECHOSOS: ${caseData.suspects.length} individuos bajo vigilancia`, 'warn');
      await delay(300);
      addLine('CASO GUARDADO EN TU PERFIL. Iniciando investigación...', 'success');
      await delay(600);
      onCaseLoaded(caseData);
    } catch (err: any) {
      addLine(`ERROR: ${err.message}`, 'error');
      setLoading(false);
    }
  };

  const lineColors: Record<LogLine['type'], string> = {
    normal: 'var(--text-dim)', highlight: 'var(--cyan)',
    warn: 'var(--amber)', success: 'var(--green)', error: 'var(--red)',
  };

  const activeCases = pastCases.filter(c => c.is_solved === null);

  return (
    <div style={styles.wrapper}>
      <div style={styles.container}>
        <div style={styles.header}>
          <div style={styles.dots}>
            <span style={{ ...styles.dot, background: 'var(--red)', boxShadow: '0 0 6px var(--red)' }} />
            <span style={{ ...styles.dot, background: 'var(--amber)', boxShadow: '0 0 6px var(--amber)' }} />
            <span style={{ ...styles.dot, background: 'var(--green)', boxShadow: '0 0 6px var(--green)' }} />
          </div>
          <div style={styles.termTitle}>// NCPD ARCHIVO DIGITAL — {user.email.toUpperCase()} //</div>
        </div>

        <pre style={styles.logo}>
{`  ███╗   ██╗███████╗ ██████╗      ███╗   ██╗ ██████╗ ██╗██████╗ 
  ████╗  ██║██╔════╝██╔═══██╗     ████╗  ██║██╔═══██╗██║██╔══██╗
  ██╔██╗ ██║█████╗  ██║   ██║     ██╔██╗ ██║██║   ██║██║██████╔╝
  ██║╚██╗██║██╔══╝  ██║   ██║     ██║╚██╗██║██║   ██║██║██╔══██╗
  ██║ ╚████║███████╗╚██████╔╝     ██║ ╚████║╚██████╔╝██║██║  ██║`}
        </pre>

        <div ref={outputRef} style={styles.output}>
          {lines.map((l, i) => (
            <div key={i} style={{ color: lineColors[l.type], fontSize: '0.82rem', lineHeight: '1.8' }}>
              {l.text || '\u00a0'}
            </div>
          ))}
        </div>

        {/* Actions */}
        <div style={styles.actions}>
          <button
            style={{ ...styles.btnPrimary, opacity: loading ? 0.4 : 1 }}
            onClick={handleNewCase}
            disabled={loading}
          >
            {loading ? 'GENERANDO...' : '+ NUEVO CASO'}
          </button>

          {activeCases.length > 0 && (
            <button style={styles.btnSecondary} onClick={() => onResumeCases(activeCases)}>
              RETOMAR CASO ACTIVO ({activeCases.length})
            </button>
          )}
        </div>

        {/* Past cases list */}
        {pastCases.length > 0 && (
          <div style={styles.casesList}>
            <div style={styles.casesTitle}>HISTORIAL DE CASOS</div>
            {pastCases.slice(0, 5).map(c => (
              <div key={c.id} style={styles.caseRow} onClick={() => onCaseLoaded(c)}>
                <span style={{ color: 'var(--amber)', fontFamily: 'Orbitron, monospace', fontSize: '0.65rem' }}>{c.case_code}</span>
                <span style={{ flex: 1, marginLeft: '1rem', fontSize: '0.75rem', color: 'var(--text)' }}>{c.victim_name}</span>
                <span style={{
                  fontSize: '0.6rem', fontFamily: 'Orbitron, monospace',
                  color: c.is_solved === null ? 'var(--amber)' : c.is_solved ? 'var(--green)' : 'var(--red)',
                }}>
                  {c.is_solved === null ? 'ACTIVO' : c.is_solved ? 'RESUELTO' : 'FALLIDO'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem' },
  container: { width: '100%', maxWidth: '720px', border: '1px solid var(--cyan)', boxShadow: 'var(--glow-c)', background: 'var(--bg2)', padding: '2rem' },
  header: { display: 'flex', alignItems: 'center', gap: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem', marginBottom: '1.5rem' },
  dots: { display: 'flex', gap: '6px' },
  dot: { display: 'inline-block', width: 12, height: 12, borderRadius: '50%' },
  termTitle: { fontFamily: 'Orbitron, monospace', fontSize: '0.68rem', color: 'var(--cyan)', letterSpacing: '2px' },
  logo: { fontFamily: 'VT323, monospace', fontSize: '0.65rem', color: 'var(--magenta)', textShadow: 'var(--glow-m)', lineHeight: '1.2', marginBottom: '1.5rem', letterSpacing: '1px', overflowX: 'auto' },
  output: { minHeight: '150px', maxHeight: '220px', overflowY: 'auto', marginBottom: '1.5rem', paddingRight: '0.5rem' },
  actions: { display: 'flex', gap: '1rem', marginBottom: '1.5rem' },
  btnPrimary: { background: 'transparent', border: '1px solid var(--cyan)', color: 'var(--cyan)', fontFamily: 'Orbitron, monospace', fontSize: '0.68rem', letterSpacing: '2px', padding: '0.65rem 1.2rem', cursor: 'pointer', textTransform: 'uppercase' },
  btnSecondary: { background: 'transparent', border: '1px solid var(--amber)', color: 'var(--amber)', fontFamily: 'Orbitron, monospace', fontSize: '0.68rem', letterSpacing: '2px', padding: '0.65rem 1.2rem', cursor: 'pointer', textTransform: 'uppercase' },
  casesList: { borderTop: '1px solid var(--border)', paddingTop: '1rem' },
  casesTitle: { fontFamily: 'Orbitron, monospace', fontSize: '0.6rem', letterSpacing: '3px', color: 'var(--text-dim)', marginBottom: '0.75rem' },
  caseRow: { display: 'flex', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid var(--border)', cursor: 'pointer', transition: 'background 0.15s' },
};
