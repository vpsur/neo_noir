import React, { useState } from 'react';
import { api, auth, User } from '../api';

interface Props {
  onAuthenticated: (user: User) => void;
}

type Mode = 'login' | 'register';

export default function AuthScreen({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [agentName, setAgentName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    if (!email || !password) { setError('Email y contraseña requeridos'); return; }
    if (mode === 'register' && password !== password2) { setError('Las contraseñas no coinciden'); return; }
    if (mode === 'register' && !agentName) { setError('Nombre de agente requerido'); return; }

    setLoading(true);
    try {
      let result;
      if (mode === 'login') {
        result = await api.login(email, password);
      } else {
        result = await api.register(email, password, password2, agentName);
      }
      auth.setTokens(result.access, result.refresh);
      onAuthenticated(result.user);
    } catch (e: any) {
      setError(e.message || 'Error de autenticación');
    }
    setLoading(false);
  };

  const handleGoogle = async () => {
    try {
      const { url } = await api.googleAuthUrl();
      window.location.href = url;
    } catch (e: any) {
      setError('Google OAuth no configurado. Usa email/contraseña.');
    }
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <div style={styles.dots}>
            <span style={{ ...styles.dot, background: 'var(--red)', boxShadow: '0 0 6px var(--red)' }} />
            <span style={{ ...styles.dot, background: 'var(--amber)', boxShadow: '0 0 6px var(--amber)' }} />
            <span style={{ ...styles.dot, background: 'var(--green)', boxShadow: '0 0 6px var(--green)' }} />
          </div>
          <div style={styles.termTitle}>// NCPD — IDENTIFICACIÓN DE AGENTE //</div>
        </div>

        <pre style={styles.logo}>
{`  ███╗   ██╗███████╗ ██████╗      ███╗   ██╗ ██████╗ ██╗██████╗ 
  ████╗  ██║██╔════╝██╔═══██╗     ████╗  ██║██╔═══██╗██║██╔══██╗
  ██╔██╗ ██║█████╗  ██║   ██║     ██╔██╗ ██║██║   ██║██║██████╔╝
  ██║╚██╗██║██╔══╝  ██║   ██║     ██║╚██╗██║██║   ██║██║██╔══██╗
  ██║ ╚████║███████╗╚██████╔╝     ██║ ╚████║╚██████╔╝██║██║  ██║`}
        </pre>

        {/* Tab switcher */}
        <div style={styles.tabs}>
          <button
            style={{ ...styles.tab, ...(mode === 'login' ? styles.tabActive : {}) }}
            onClick={() => { setMode('login'); setError(''); }}
          >
            INICIAR SESIÓN
          </button>
          <button
            style={{ ...styles.tab, ...(mode === 'register' ? styles.tabActive : {}) }}
            onClick={() => { setMode('register'); setError(''); }}
          >
            REGISTRARSE
          </button>
        </div>

        {/* Form */}
        <div style={styles.form}>
          {mode === 'register' && (
            <Field
              label="NOMBRE DE AGENTE"
              value={agentName}
              onChange={setAgentName}
              placeholder="Detective Vance..."
            />
          )}
          <Field label="EMAIL" value={email} onChange={setEmail} placeholder="agente@ncpd.neo" type="email" />
          <Field label="CONTRASEÑA" value={password} onChange={setPassword} placeholder="••••••••" type="password" />
          {mode === 'register' && (
            <Field label="CONFIRMAR CONTRASEÑA" value={password2} onChange={setPassword2} placeholder="••••••••" type="password" />
          )}

          {error && <div style={styles.error}>⚠ {error}</div>}

          <button
            style={{ ...styles.btnPrimary, opacity: loading ? 0.5 : 1 }}
            onClick={handleSubmit}
            disabled={loading}
          >
            {loading ? 'PROCESANDO...' : mode === 'login' ? 'ACCEDER AL ARCHIVO' : 'CREAR CUENTA'}
          </button>

          <div style={styles.divider}>
            <span style={styles.dividerLine} />
            <span style={styles.dividerText}>O</span>
            <span style={styles.dividerLine} />
          </div>

          <button style={styles.btnGoogle} onClick={handleGoogle}>
            <GoogleIcon />
            CONTINUAR CON GOOGLE
          </button>
        </div>
      </div>

      <div style={{ marginTop: '1.5rem', fontSize: '0.62rem', color: 'var(--text-dim)', letterSpacing: '2px', textAlign: 'center' }}>
        NEO-NOIR DETECTIVE ENGINE v2.4.1 // TU PROGRESO SE GUARDA AUTOMÁTICAMENTE
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder: string; type?: string;
}) {
  return (
    <div style={{ marginBottom: '1rem' }}>
      <div style={{ fontFamily: 'Orbitron, monospace', fontSize: '0.58rem', letterSpacing: '2px', color: 'var(--text-dim)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
        {label}
      </div>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && (document.querySelector('button[data-submit]') as HTMLElement)?.click()}
        placeholder={placeholder}
        style={{
          width: '100%', background: 'var(--bg3)', border: '1px solid var(--border)',
          color: 'var(--text)', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.88rem',
          padding: '0.65rem 1rem', outline: 'none', boxSizing: 'border-box',
        }}
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" style={{ marginRight: '0.5rem', flexShrink: 0 }}>
      <path fill="#4285F4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.8 7.8 0 0 0 2.38-5.88c0-.57-.05-.66-.15-1.18z"/>
      <path fill="#34A853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2a4.8 4.8 0 0 1-7.18-2.54H1.83v2.07A8 8 0 0 0 8.98 17z"/>
      <path fill="#FBBC05" d="M4.5 10.52a4.8 4.8 0 0 1 0-3.04V5.41H1.83a8 8 0 0 0 0 7.18z"/>
      <path fill="#EA4335" d="M8.98 4.18c1.17 0 2.23.4 3.06 1.2l2.3-2.3A8 8 0 0 0 1.83 5.4L4.5 7.49a4.77 4.77 0 0 1 4.48-3.3z"/>
    </svg>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    minHeight: '100vh', display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', padding: '2rem',
  },
  container: {
    width: '100%', maxWidth: '560px',
    border: '1px solid var(--cyan)',
    boxShadow: 'var(--glow-c), inset 0 0 60px rgba(0,245,255,0.02)',
    background: 'var(--bg2)', padding: '2rem',
  },
  header: {
    display: 'flex', alignItems: 'center', gap: '1rem',
    borderBottom: '1px solid var(--border)', paddingBottom: '1rem', marginBottom: '1.5rem',
  },
  dots: { display: 'flex', gap: '6px' },
  dot: { display: 'inline-block', width: 12, height: 12, borderRadius: '50%' },
  termTitle: { fontFamily: 'Orbitron, monospace', fontSize: '0.68rem', color: 'var(--cyan)', letterSpacing: '2px' },
  logo: {
    fontFamily: 'VT323, monospace', fontSize: '0.65rem', color: 'var(--magenta)',
    textShadow: 'var(--glow-m)', lineHeight: '1.2', marginBottom: '1.5rem',
    letterSpacing: '1px', overflowX: 'auto',
  },
  tabs: { display: 'flex', marginBottom: '1.5rem', borderBottom: '1px solid var(--border)' },
  tab: {
    flex: 1, background: 'transparent', border: 'none', borderBottom: '2px solid transparent',
    color: 'var(--text-dim)', fontFamily: 'Orbitron, monospace', fontSize: '0.62rem',
    letterSpacing: '2px', padding: '0.65rem', cursor: 'pointer', textTransform: 'uppercase',
    marginBottom: '-1px', transition: 'all 0.2s',
  },
  tabActive: { color: 'var(--cyan)', borderBottomColor: 'var(--cyan)' },
  form: { display: 'flex', flexDirection: 'column' },
  error: { color: 'var(--red)', fontSize: '0.75rem', marginBottom: '1rem', letterSpacing: '1px' },
  btnPrimary: {
    background: 'transparent', border: '1px solid var(--cyan)', color: 'var(--cyan)',
    fontFamily: 'Orbitron, monospace', fontSize: '0.68rem', letterSpacing: '2px',
    padding: '0.75rem', cursor: 'pointer', textTransform: 'uppercase', marginBottom: '1rem',
  },
  divider: { display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' },
  dividerLine: { flex: 1, height: '1px', background: 'var(--border)' },
  dividerText: { fontSize: '0.65rem', color: 'var(--text-dim)', fontFamily: 'Orbitron, monospace', letterSpacing: '2px' },
  btnGoogle: {
    background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)',
    fontFamily: 'Orbitron, monospace', fontSize: '0.65rem', letterSpacing: '2px',
    padding: '0.75rem', cursor: 'pointer', textTransform: 'uppercase',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'border-color 0.2s',
  },
};
