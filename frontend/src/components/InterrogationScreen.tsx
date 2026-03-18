import React, { useState, useRef, useEffect } from 'react';
import { Case, Suspect, TensionResult, api } from '../api';

const SUSPECT_EMOJIS = ['🕵️', '👤', '🧑‍💼', '👩‍🔬', '🧑‍🎤', '👨‍⚕️'];

interface ChatMessage {
  role: 'user' | 'suspect';
  content: string;
  tension?: TensionResult;
}

interface Props {
  caseData: Case;
  suspect: Suspect;
  onBack: () => void;
}

const TENSION_CONFIG: Record<string, { color: string; display: string; level: number }> = {
  defensivo: { color: 'var(--amber)', display: 'DEFENSIVO', level: 60 },
  honesto: { color: 'var(--green)', display: 'HONESTO', level: 20 },
  evasivo: { color: 'var(--magenta)', display: 'EVASIVO', level: 50 },
  agresivo: { color: 'var(--red)', display: 'AGRESIVO', level: 90 },
};

const DEFAULT_TENSION = { color: 'var(--green)', display: 'HONESTO', level: 20 };

export default function InterrogationScreen({ caseData, suspect, onBack }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [tension, setTension] = useState<TensionResult | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const suspectIdx = caseData.suspects.findIndex(s => s.id === suspect.id);
  const emoji = SUSPECT_EMOJIS[suspectIdx % SUSPECT_EMOJIS.length];

  const tensionCfg = tension ? (TENSION_CONFIG[tension.label] || DEFAULT_TENSION) : DEFAULT_TENSION;

  useEffect(() => {
    // Opening message — solo se ejecuta al montar el componente
    sendMessage('', true);
  }, []); // eslint-disable-line

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendMessage = async (question: string, isOpening = false) => {
    if (loading) return;
    if (!isOpening && !question.trim()) return;

    if (!isOpening) {
      setMessages(prev => [...prev, { role: 'user', content: question }]);
      setInput('');
    }

    setLoading(true);

    try {
      const result = await api.interrogate(caseData.id, suspect.suspect_ref, question, isOpening);
      setMessages(prev => [...prev, {
        role: 'suspect',
        content: result.response,
        tension: result.tension,
      }]);
      setTension(result.tension);
    } catch (err: any) {
      setMessages(prev => [...prev, {
        role: 'suspect',
        content: 'No tengo nada más que decir. Quiero a mi abogado.',
        tension: { label: 'defensivo', score: 0.8, all_scores: {}, source: 'fallback' },
      }]);
    }

    setLoading(false);
    inputRef.current?.focus();
  };

  const quickQuestions = [
    `¿Dónde estaba la noche del crimen?`,
    `¿Conocía a ${caseData.victim_name.split(' ')[0]}?`,
    `¿Puede verificar su coartada?`,
    `¿Tiene algo que ocultar?`,
    `¿Por qué debería creerte?`,
  ];

  return (
    <div style={styles.wrapper}>
      {/* Nav */}
      <div style={styles.nav}>
        <button style={styles.btnBack} onClick={onBack}>← TABLÓN</button>
        <div style={styles.navTitle}>SALA DE INTERROGATORIOS — SESIÓN ACTIVA</div>
        <div style={styles.recPill}>● REC</div>
      </div>

      <div style={styles.layout}>
        {/* Left: Profile */}
        <div style={styles.profile}>
          <div style={styles.photoWrap}>
            <div style={styles.photoEmoji}>{emoji}</div>
            <div style={styles.photoNoise} />
          </div>

          {/* Tension bar */}
          <div style={styles.tensionBox}>
            <div style={styles.tensionTop}>
              <span style={styles.tensionLabel}>ÍNDICE DE TENSIÓN</span>
              <span style={{ ...styles.tensionLabel, color: tensionCfg.color }}>{tensionCfg.level}%</span>
            </div>
            <div style={styles.tensionTrack}>
              <div style={{ ...styles.tensionFill, width: `${tensionCfg.level}%`, background: tensionCfg.color, transition: 'all 0.8s ease' }} />
            </div>
            <div style={{ ...styles.tensionState, color: tensionCfg.color }}>{tensionCfg.display}</div>
            {tension && tension.source && (
              <div style={styles.tensionSource}>
                via {tension.source === 'huggingface' ? 'HuggingFace mDeBERTa' : 'clasificador local'}
              </div>
            )}
            {/* All scores breakdown */}
            {tension && Object.keys(tension.all_scores).length > 0 && (
              <div style={{ marginTop: '0.5rem' }}>
                {Object.entries(tension.all_scores).map(([lbl, sc]) => (
                  <div key={lbl} style={styles.scoreRow}>
                    <span style={{ color: TENSION_CONFIG[lbl]?.color || 'var(--text-dim)', fontSize: '0.58rem', letterSpacing: '1px', fontFamily: 'Orbitron, monospace', textTransform: 'uppercase', minWidth: '70px' }}>{lbl}</span>
                    <div style={{ flex: 1, height: '2px', background: 'var(--dim)', margin: '0 6px' }}>
                      <div style={{ height: '100%', width: `${Math.round((sc as number) * 100)}%`, background: TENSION_CONFIG[lbl]?.color || 'var(--text-dim)' }} />
                    </div>
                    <span style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>{Math.round((sc as number) * 100)}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Profile data */}
          <dl style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
            <ProfileRow label="NOMBRE" value={suspect.name.toUpperCase()} />
            <ProfileRow label="OCUPACIÓN" value={suspect.occupation} />
            <ProfileRow label="COARTADA" value={suspect.initial_alibi} />
            <ProfileRow label="PERSONALIDAD" value={suspect.personality} />
          </dl>

          <button style={styles.btnEnd} onClick={onBack}>FINALIZAR INTERROGATORIO</button>
        </div>

        {/* Right: Chat */}
        <div style={styles.chatPanel}>
          <div style={styles.chatHeader}>
            <div>
              <div style={styles.chatHeaderTitle}>
                INTERROGANDO: <span style={{ color: 'var(--magenta)' }}>{suspect.name.toUpperCase()}</span>
              </div>
              <div style={styles.chatHeaderSub}>Respuestas analizadas por HuggingFace mDeBERTa-v3-base-mnli-xnli</div>
            </div>
          </div>

          {/* Quick questions */}
          <div style={styles.quickRow}>
            {quickQuestions.map(q => (
              <button key={q} style={styles.quickBtn} onClick={() => sendMessage(q)}>→ {q}</button>
            ))}
          </div>

          {/* Messages */}
          <div ref={chatRef} style={styles.messages}>
            {messages.map((msg, i) => (
              <ChatBubble key={i} msg={msg} suspectName={suspect.name} />
            ))}
            {loading && (
              <div style={styles.typing}>
                <div style={styles.typingDot} />
                <div style={{ ...styles.typingDot, animationDelay: '0.2s' }} />
                <div style={{ ...styles.typingDot, animationDelay: '0.4s' }} />
              </div>
            )}
          </div>

          {/* Input */}
          <div style={styles.inputArea}>
            <textarea
              ref={inputRef}
              style={styles.chatInput}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
              placeholder="Haz una pregunta al sospechoso... (Enter para enviar)"
              rows={2}
              maxLength={300}
              disabled={loading}
            />
            <button
              style={{ ...styles.btnSend, opacity: loading ? 0.4 : 1 }}
              onClick={() => sendMessage(input)}
              disabled={loading}
            >
              ENVIAR
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatBubble({ msg, suspectName }: { msg: ChatMessage; suspectName: string }) {
  const isUser = msg.role === 'user';
  const tensionLabel = msg.tension?.label || 'honesto';
  const tensionCfg = TENSION_CONFIG[tensionLabel] || DEFAULT_TENSION;

  const bubbleBorder = isUser
    ? 'rgba(0,245,255,0.2)'
    : tensionCfg.color.replace('var(--', '').replace(')', '');

  return (
    <div style={{ ...styles.msgWrap, alignSelf: isUser ? 'flex-end' : 'flex-start', textAlign: isUser ? 'right' : 'left', animation: 'slideIn 0.3s ease' }}>
      <div style={{ fontSize: '0.58rem', fontFamily: 'Orbitron, monospace', letterSpacing: '2px', color: isUser ? 'var(--cyan)' : 'var(--text-dim)', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
        {isUser ? 'DET. VANCE' : suspectName.toUpperCase()}
      </div>
      <div style={{
        ...styles.bubble,
        background: isUser ? 'var(--dim)' : 'var(--bg3)',
        border: `1px solid ${isUser ? 'rgba(0,245,255,0.2)' : tensionCfg.color}`,
        boxShadow: isUser ? 'none' : `0 0 12px ${tensionCfg.color.replace(')', ', 0.12)')}`,
      }}>
        {msg.content}
      </div>
      {!isUser && msg.tension && (
        <div style={{ ...styles.tensionTag, color: tensionCfg.color, borderColor: tensionCfg.color }}>
          {tensionCfg.display} {Math.round(msg.tension.score * 100)}%
        </div>
      )}
    </div>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt style={{ fontSize: '0.6rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '1px', marginTop: '0.6rem' }}>{label}</dt>
      <dd style={{ fontSize: '0.75rem', color: 'var(--text)', lineHeight: '1.4', marginTop: '0.15rem' }}>{value}</dd>
    </>
  );
}

const DEFAULT_TENSION_OBJ = { color: 'var(--green)', display: 'HONESTO', level: 20 };

const styles: Record<string, React.CSSProperties> = {
  wrapper: { display: 'flex', flexDirection: 'column', height: '100vh' },
  nav: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0.75rem 2rem', borderBottom: '1px solid var(--border)',
    background: 'var(--bg2)', flexShrink: 0,
  },
  btnBack: { background: 'transparent', border: '1px solid var(--cyan)', color: 'var(--cyan)', fontFamily: 'Orbitron, monospace', fontSize: '0.65rem', letterSpacing: '2px', padding: '0.45rem 0.9rem', cursor: 'pointer' },
  navTitle: { fontFamily: 'Orbitron, monospace', fontSize: '0.72rem', color: 'var(--red)', letterSpacing: '3px', textShadow: '0 0 10px rgba(255,34,68,0.4)' },
  recPill: { fontFamily: 'Orbitron, monospace', fontSize: '0.6rem', color: 'var(--red)', letterSpacing: '2px', animation: 'blink 1s step-end infinite' },
  layout: { flex: 1, display: 'grid', gridTemplateColumns: '300px 1fr', overflow: 'hidden' },
  profile: {
    background: 'var(--bg2)', borderRight: '1px solid var(--border)',
    padding: '1.5rem', display: 'flex', flexDirection: 'column',
    gap: '1rem', overflowY: 'auto',
  },
  photoWrap: {
    width: '100%', aspectRatio: '3/4', background: 'var(--dim)',
    border: '1px solid var(--border)', display: 'flex', alignItems: 'center',
    justifyContent: 'center', fontSize: '5rem', position: 'relative', overflow: 'hidden',
  },
  photoEmoji: { position: 'relative', zIndex: 1 },
  photoNoise: {
    position: 'absolute', inset: 0,
    background: 'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,0,0,0.12) 3px, rgba(0,0,0,0.12) 6px)',
    zIndex: 2,
  },
  tensionBox: { background: 'var(--bg3)', border: '1px solid var(--border)', padding: '1rem' },
  tensionTop: { display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' },
  tensionLabel: { fontFamily: 'Orbitron, monospace', fontSize: '0.58rem', letterSpacing: '1px', color: 'var(--text-dim)', textTransform: 'uppercase' },
  tensionTrack: { height: '3px', background: 'var(--dim)', marginBottom: '0.5rem' },
  tensionFill: { height: '100%' },
  tensionState: { fontFamily: 'VT323, monospace', fontSize: '1.1rem', textAlign: 'center', letterSpacing: '2px' },
  tensionSource: { fontSize: '0.55rem', color: 'var(--text-dim)', textAlign: 'center', marginTop: '0.25rem', fontFamily: 'Share Tech Mono, monospace' },
  scoreRow: { display: 'flex', alignItems: 'center', marginTop: '4px' },
  btnEnd: { background: 'transparent', border: '1px solid var(--cyan)', color: 'var(--cyan)', fontFamily: 'Orbitron, monospace', fontSize: '0.62rem', letterSpacing: '2px', padding: '0.5rem', cursor: 'pointer', marginTop: 'auto', textTransform: 'uppercase' },
  chatPanel: { display: 'flex', flexDirection: 'column', background: 'var(--bg)', overflow: 'hidden' },
  chatHeader: { padding: '1rem 1.5rem', borderBottom: '1px solid var(--border)', background: 'var(--bg2)' },
  chatHeaderTitle: { fontFamily: 'Orbitron, monospace', fontSize: '0.72rem', color: 'var(--text)', letterSpacing: '2px', marginBottom: '0.25rem' },
  chatHeaderSub: { fontSize: '0.62rem', color: 'var(--text-dim)' },
  quickRow: { padding: '0.5rem 1.5rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1px solid var(--border)', background: 'var(--bg2)' },
  quickBtn: { fontSize: '0.65rem', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-dim)', padding: '0.22rem 0.6rem', cursor: 'pointer', fontFamily: 'Share Tech Mono, monospace', transition: 'all 0.15s' },
  messages: { flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', scrollBehavior: 'smooth' },
  msgWrap: { maxWidth: '75%' },
  bubble: { padding: '0.75rem 1rem', fontSize: '0.82rem', lineHeight: '1.6', transition: 'border-color 0.5s, box-shadow 0.5s' },
  tensionTag: { display: 'inline-block', fontFamily: 'Orbitron, monospace', fontSize: '0.5rem', letterSpacing: '1px', padding: '1px 5px', marginTop: '0.3rem', border: '1px solid', textTransform: 'uppercase' },
  typing: { alignSelf: 'flex-start', display: 'flex', gap: '4px', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--bg3)', border: '1px solid var(--border)' },
  typingDot: { width: 5, height: 5, background: 'var(--cyan)', borderRadius: '50%', animation: 'typing-bounce 1.2s infinite' },
  inputArea: { padding: '1rem 1.5rem', borderTop: '1px solid var(--border)', background: 'var(--bg2)', display: 'flex', gap: '1rem', alignItems: 'flex-end' },
  chatInput: { flex: 1, background: 'var(--bg3)', border: '1px solid var(--border)', color: 'var(--text)', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.83rem', padding: '0.75rem 1rem', outline: 'none', resize: 'none', maxHeight: '100px' },
  btnSend: { background: 'transparent', border: '1px solid var(--cyan)', color: 'var(--cyan)', fontFamily: 'Orbitron, monospace', fontSize: '0.65rem', letterSpacing: '2px', padding: '0.55rem 1.1rem', cursor: 'pointer', textTransform: 'uppercase', flexShrink: 0 },
};
