import React, { useState, useEffect } from 'react';
import AuthScreen from './components/AuthScreen';
import TerminalScreen from './components/TerminalScreen';
import BoardScreen from './components/BoardScreen';
import InterrogationScreen from './components/InterrogationScreen';
import ResolutionScreen from './components/ResolutionScreen';
import AccusationModal from './components/AccusationModal';
import { Case, Suspect, AccusationResult, User, api, auth } from './api';

type Screen = 'auth' | 'terminal' | 'board' | 'interrogation' | 'resolution';

export default function App() {
  const [screen, setScreen] = useState<Screen>('auth');
  const [user, setUser] = useState<User | null>(null);
  const [caseData, setCaseData] = useState<Case | null>(null);
  const [currentSuspect, setCurrentSuspect] = useState<Suspect | null>(null);
  const [connectedClues, setConnectedClues] = useState<Set<string>>(new Set());
  const [showAccusation, setShowAccusation] = useState(false);
  const [accusationResult, setAccusationResult] = useState<AccusationResult | null>(null);
  const [accusing, setAccusing] = useState(false);

  // Check for existing session on load
  useEffect(() => {
    if (auth.isLoggedIn()) {
      api.getMe()
        .then(u => { setUser(u); setScreen('terminal'); })
        .catch(() => { auth.clearTokens(); setScreen('auth'); });
    }

    // Handle Google OAuth callback
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code');
    if (code) {
      handleGoogleCallback(code);
    }
  }, []); // eslint-disable-line

  const handleGoogleCallback = async (code: string) => {
    try {
      const result = await api.googleCallback(code);
      auth.setTokens(result.access, result.refresh);
      setUser(result.user);
      setScreen('terminal');
      window.history.replaceState({}, '', '/');
    } catch (e) {
      setScreen('auth');
    }
  };

  const handleAuthenticated = (u: User) => {
    setUser(u);
    setScreen('terminal');
  };

  const handleCaseLoaded = (c: Case) => {
    setCaseData(c);
    // Restore connected clues from saved state
    setConnectedClues(new Set(c.connected_clues || []));
    setAccusationResult(null);
    if (c.is_solved !== null) {
      // Case already resolved — go straight to resolution if we have result
      setScreen('board');
    } else {
      setScreen('board');
    }
  };

  const handleToggleClue = async (clueRef: string) => {
    if (!caseData) return;
    const next = new Set(connectedClues);
    if (next.has(clueRef)) next.delete(clueRef);
    else next.add(clueRef);
    setConnectedClues(next);
    // Auto-save to backend
    try {
      await api.updateClues(caseData.id, Array.from(next));
    } catch (e) {}
  };

  const handleInterrogate = (suspect: Suspect) => {
    setCurrentSuspect(suspect);
    setScreen('interrogation');
  };

  const handleAccuse = async (suspectRef: string) => {
    if (!caseData || accusing) return;
    setShowAccusation(false);
    setAccusing(true);
    try {
      const result = await api.accuse(caseData.id, suspectRef, Array.from(connectedClues));
      setAccusationResult(result);
      setScreen('resolution');
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
    setAccusing(false);
  };

  const handleLogout = () => {
    auth.clearTokens();
    setUser(null);
    setCaseData(null);
    setScreen('auth');
  };

  const handleRestart = () => {
    setCaseData(null);
    setCurrentSuspect(null);
    setConnectedClues(new Set());
    setAccusationResult(null);
    setScreen('terminal');
  };

  return (
    <>
      {screen === 'auth' && (
        <AuthScreen onAuthenticated={handleAuthenticated} />
      )}

      {screen === 'terminal' && user && (
        <TerminalScreen
          user={user}
          onCaseLoaded={handleCaseLoaded}
          onResumeCases={(cases) => handleCaseLoaded(cases[0])}
        />
      )}

      {screen === 'board' && caseData && user && (
        <>
          <BoardScreen
            caseData={caseData}
            agentName={user.agent_name}
            connectedClues={connectedClues}
            onToggleClue={handleToggleClue}
            onInterrogate={handleInterrogate}
            onAccuse={() => setShowAccusation(true)}
            onLogout={handleLogout}
            onBack={() => setScreen('terminal')}
          />
          {showAccusation && (
            <AccusationModal
              suspects={caseData.suspects}
              onAccuse={handleAccuse}
              onClose={() => setShowAccusation(false)}
            />
          )}
          {accusing && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 200, gap: '1.5rem' }}>
              <div style={{ fontFamily: 'Orbitron, monospace', fontSize: '0.8rem', color: 'var(--magenta)', letterSpacing: '3px' }}>PROCESANDO VEREDICTO...</div>
              <div style={{ width: '300px', height: '2px', background: 'var(--dim)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: '30%', background: 'linear-gradient(90deg, var(--cyan), var(--magenta))', animation: 'loading 1.6s ease-in-out infinite' }} />
              </div>
            </div>
          )}
        </>
      )}

      {screen === 'interrogation' && caseData && currentSuspect && (
        <InterrogationScreen
          caseData={caseData}
          suspect={currentSuspect}
          onBack={() => setScreen('board')}
        />
      )}

      {screen === 'resolution' && accusationResult && (
        <ResolutionScreen
          result={accusationResult}
          onRestart={handleRestart}
        />
      )}
    </>
  );
}
