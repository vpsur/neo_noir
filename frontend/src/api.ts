const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:8000';

// ============================================================
// TOKEN STORAGE
// ============================================================
export const auth = {
  getToken: () => localStorage.getItem('noir_access_token'),
  setTokens: (access: string, refresh: string) => {
    localStorage.setItem('noir_access_token', access);
    localStorage.setItem('noir_refresh_token', refresh);
  },
  clearTokens: () => {
    localStorage.removeItem('noir_access_token');
    localStorage.removeItem('noir_refresh_token');
  },
  isLoggedIn: () => !!localStorage.getItem('noir_access_token'),
};

// ============================================================
// BASE FETCH
// ============================================================
async function apiCall<T>(path: string, options?: RequestInit): Promise<T> {
  const token = auth.getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const res = await fetch(`${API_BASE}/api${path}`, {
    headers,
    ...options,
  });

  if (res.status === 401) {
    auth.clearTokens();
    window.location.reload();
    throw new Error('Sesión expirada');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }

  return res.json();
}

// ============================================================
// TYPES
// ============================================================
export interface User {
  id: number;
  email: string;
  agent_name: string;
}

export interface Suspect {
  id: number;
  suspect_ref: string;
  name: string;
  physical_description: string;
  occupation: string;
  initial_alibi: string;
  personality: string;
}

export interface Clue {
  id: number;
  clue_ref: string;
  name: string;
  description: string;
  points_to: string;
}

export interface Case {
  id: string;
  case_code: string;
  agent_name: string;
  victim_name: string;
  victim_description: string;
  victim_cause_of_death: string;
  crime_scene: string;
  created_at: string;
  is_solved: boolean | null;
  connected_clues: string[];
  accused_suspect_id: string | null;
  suspects: Suspect[];
  clues: Clue[];
}

export interface TensionResult {
  label: string;
  score: number;
  all_scores: Record<string, number>;
  source: string;
}

export interface InterrogationResponse {
  response: string;
  tension: TensionResult;
}

export interface AccusationResult {
  correct: boolean;
  guilty_suspect: {
    ref: string;
    name: string;
    occupation: string;
    hidden_motive: string;
    secret_pressure: string;
  };
  accused_suspect: {
    ref: string;
    name: string;
    occupation: string;
  };
  epilogue: string;
  clues_connected: number;
}

// ============================================================
// API METHODS
// ============================================================
export const api = {
  // Auth
  login: (email: string, password: string) =>
    apiCall<{ access: string; refresh: string; user: User }>('/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (email: string, password1: string, password2: string, agent_name: string) =>
    apiCall<{ access: string; refresh: string; user: User }>('/auth/registration/', {
      method: 'POST',
      body: JSON.stringify({ email, password1, password2, agent_name }),
    }),

  getMe: () => apiCall<User>('/auth/me/'),

  googleAuthUrl: () => apiCall<{ url: string }>('/auth/google/url/'),

  googleCallback: (code: string) =>
    apiCall<{ access: string; refresh: string; user: User }>('/auth/google/callback/', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  // Cases
  listCases: () => apiCall<Case[]>('/cases/'),
  generateCase: () => apiCall<Case>('/case/generate/', { method: 'POST', body: JSON.stringify({}) }),
  getCase: (caseId: string) => apiCall<Case>(`/case/${caseId}/`),
  updateClues: (caseId: string, connectedClues: string[]) =>
    apiCall<{ connected_clues: string[] }>(`/case/${caseId}/clues/`, {
      method: 'PATCH',
      body: JSON.stringify({ connected_clues: connectedClues }),
    }),

  // Interrogation
  interrogate: (caseId: string, suspectRef: string, question: string, isOpening = false) =>
    apiCall<InterrogationResponse>('/interrogation/', {
      method: 'POST',
      body: JSON.stringify({ case_id: caseId, suspect_ref: suspectRef, question, is_opening: isOpening }),
    }),

  // Accusation
  accuse: (caseId: string, accusedRef: string, connectedClues: string[]) =>
    apiCall<AccusationResult>('/accusation/', {
      method: 'POST',
      body: JSON.stringify({ case_id: caseId, accused_suspect_ref: accusedRef, connected_clues: connectedClues }),
    }),
};
