import json
import re
import requests
import logging
from django.conf import settings

logger = logging.getLogger(__name__)

# ============================================================
# GEMINI SERVICE
# ============================================================

GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent"


def call_gemini(system_prompt: str, user_prompt: str, max_tokens: int = 1500) -> str:
    """Call Gemini API and return text response."""
    api_key = settings.GEMINI_API_KEY
    if not api_key:
        raise ValueError("GEMINI_API_KEY no configurado en .env")

    payload = {
        "system_instruction": {
            "parts": [{"text": system_prompt}]
        },
        "contents": [
            {"role": "user", "parts": [{"text": user_prompt}]}
        ],
        "generationConfig": {
            "maxOutputTokens": max_tokens,
            "temperature": 0.9,
        }
    }

    response = requests.post(
        f"{GEMINI_API_URL}?key={api_key}",
        json=payload,
        timeout=60
    )

    if not response.ok:
        logger.error(f"Gemini error {response.status_code}: {response.text}")
        raise Exception(f"Gemini API error: {response.status_code} — {response.text[:200]}")

    data = response.json()
    try:
        return data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError) as e:
        raise Exception(f"Respuesta inesperada de Gemini: {data}") from e


def call_gemini_chat(system_prompt: str, history: list, user_message: str, max_tokens: int = 300) -> str:
    """Call Gemini with conversation history for interrogations."""
    api_key = settings.GEMINI_API_KEY
    if not api_key:
        raise ValueError("GEMINI_API_KEY no configurado en .env")

    contents = []
    for msg in history:
        role = "user" if msg["role"] == "user" else "model"
        contents.append({"role": role, "parts": [{"text": msg["content"]}]})

    contents.append({"role": "user", "parts": [{"text": user_message}]})

    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": max_tokens,
            "temperature": 1.0,
        }
    }

    response = requests.post(
        f"{GEMINI_API_URL}?key={api_key}",
        json=payload,
        timeout=60
    )

    if not response.ok:
        raise Exception(f"Gemini API error: {response.status_code}")

    data = response.json()
    try:
        return data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError) as e:
        raise Exception(f"Respuesta inesperada de Gemini: {data}") from e


# ============================================================
# HUGGING FACE — mDeBERTa-v3-base-mnli-xnli
# ============================================================

HF_MODEL_URL = "https://api-inference.huggingface.co/models/MoritzLaurer/mDeBERTa-v3-base-mnli-xnli"
TENSION_LABELS = ["defensivo", "honesto", "evasivo", "agresivo"]


def classify_tension(text: str) -> dict:
    """
    Zero-shot classification with HuggingFace mDeBERTa-v3-base-mnli-xnli.
    Returns: {"label": str, "score": float, "all_scores": dict}
    """
    hf_key = settings.HF_API_KEY
    if not hf_key:
        logger.warning("HF_API_KEY no configurado, usando clasificación local")
        return _fallback_classify(text)

    payload = {
        "inputs": text,
        "parameters": {
            "candidate_labels": TENSION_LABELS,
            "multi_label": False
        }
    }

    try:
        response = requests.post(
            HF_MODEL_URL,
            headers={"Authorization": f"Bearer {hf_key}"},
            json=payload,
            timeout=30
        )

        if response.status_code == 503:
            # Model loading — wait and retry once
            import time
            time.sleep(5)
            response = requests.post(
                HF_MODEL_URL,
                headers={"Authorization": f"Bearer {hf_key}"},
                json=payload,
                timeout=30
            )

        if not response.ok:
            logger.warning(f"HF error {response.status_code}, usando fallback")
            return _fallback_classify(text)

        data = response.json()

        # HF returns: {"labels": [...], "scores": [...]}
        labels = data.get("labels", [])
        scores = data.get("scores", [])

        if not labels:
            return _fallback_classify(text)

        top_label = labels[0]
        top_score = scores[0] if scores else 0.5
        all_scores = dict(zip(labels, scores))

        return {
            "label": top_label,
            "score": round(top_score, 4),
            "all_scores": all_scores,
            "source": "huggingface"
        }

    except Exception as e:
        logger.warning(f"HF classify error: {e}, usando fallback")
        return _fallback_classify(text)


def _fallback_classify(text: str) -> dict:
    """Keyword-based fallback when HF is unavailable."""
    lower = text.lower()

    indicators = {
        "agresivo": ["basta", "cállese", "no me moleste", "fuera", "déjeme", "no toleraré",
                     "estúpido", "idiot", "ni se atreva", "amenaza", "advertencia"],
        "defensivo": ["no fui yo", "no sé nada", "inocente", "me acusa sin pruebas",
                      "no estaba", "puede comprobar", "tiene testigos", "no tengo nada que ver"],
        "evasivo": ["quizás", "tal vez", "no recuerdo bien", "es complicado",
                    "depende", "no es tan simple", "hay que entender", "en realidad"],
        "honesto": ["la verdad es", "fue así", "sí estaba", "reconozco",
                    "admito", "debo decir", "lo que pasó fue", "no miento"]
    }

    scores = {}
    for label, words in indicators.items():
        score = sum(1 for w in words if w in lower)
        exclamations = text.count("!")
        if label == "agresivo" and exclamations > 1:
            score += 2
        scores[label] = score

    top = max(scores, key=scores.get)
    total = sum(scores.values()) or 1
    confidence = min(0.95, 0.4 + (scores[top] / total) * 0.5)

    return {
        "label": top if scores[top] > 0 else "honesto",
        "score": round(confidence, 4),
        "all_scores": {k: round(v/total, 4) for k, v in scores.items()},
        "source": "fallback"
    }


# ============================================================
# CASE GENERATION — Gemini
# ============================================================

SYSTEM_CASE = """Eres un escritor experto en cine negro y ciencia ficción cyberpunk.
Generas casos de asesinato únicos y atmosféricos para Neo-Kyoto 2157.
SIEMPRE respondes ÚNICAMENTE con JSON válido, sin markdown, sin texto adicional."""

PROMPT_CASE = """Genera un objeto JSON de un caso de asesinato único. Sigue EXACTAMENTE esta estructura:
{
  "victim": {
    "name": "nombre completo",
    "description": "descripción física sombrío-noir en 2 frases",
    "cause_of_death": "causa de muerte detallada y oscura"
  },
  "crime_scene": "descripción atmosférica 3-4 frases, lluvia, neones, cyberpunk",
  "clues": [
    {"id": "c1", "name": "nombre pista", "description": "descripción de objeto físico encontrado", "points_to": "nombre sospechoso o 'todos'"},
    {"id": "c2", "name": "nombre pista", "description": "descripción", "points_to": "nombre sospechoso"},
    {"id": "c3", "name": "nombre pista", "description": "descripción", "points_to": "nombre sospechoso"},
    {"id": "c4", "name": "nombre pista", "description": "descripción", "points_to": "nombre culpable"},
    {"id": "c5", "name": "nombre pista", "description": "descripción", "points_to": "nombre sospechoso"},
    {"id": "c6", "name": "nombre pista", "description": "descripción", "points_to": "todos"}
  ],
  "suspects": [
    {
      "id": "s1",
      "name": "nombre completo",
      "physical_description": "descripción física breve y característica noir",
      "occupation": "profesión cyberpunk en Neo-Kyoto",
      "hidden_motive": "motivo oscuro para cometer el crimen",
      "initial_alibi": "coartada inicial plausible",
      "secret_pressure": "secreto que oculta (puede no ser el crimen)",
      "personality": "3 adjetivos que definen su forma de hablar separados por coma",
      "is_guilty": false
    },
    {
      "id": "s2",
      "name": "nombre completo",
      "physical_description": "descripción física",
      "occupation": "profesión",
      "hidden_motive": "motivo",
      "initial_alibi": "coartada",
      "secret_pressure": "secreto",
      "personality": "3 adjetivos",
      "is_guilty": false
    },
    {
      "id": "s3",
      "name": "nombre completo",
      "physical_description": "descripción física",
      "occupation": "profesión",
      "hidden_motive": "motivo",
      "initial_alibi": "coartada",
      "secret_pressure": "secreto",
      "personality": "3 adjetivos",
      "is_guilty": true
    }
  ]
}

Reglas:
- Solo UN sospechoso con is_guilty: true
- Pistas: 2 apuntan a inocentes, 2 al culpable, 2 ambiguas (points_to: 'todos')
- Atmósfera completamente cyberpunk-noir: lluvia ácida, implantes neurales, corporaciones corruptas, neones
- Nombres con sonido multicultural noir
- Responde SOLO el JSON sin ningún texto adicional"""


def generate_case_json() -> dict:
    """Generate a unique murder case using Gemini."""
    raw = call_gemini(SYSTEM_CASE, PROMPT_CASE, max_tokens=8192)

    # Strip markdown code blocks if present
    cleaned = raw.strip()
    cleaned = re.sub(r'^```json\s*', '', cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r'^```\s*', '', cleaned)
    cleaned = re.sub(r'\s*```$', '', cleaned)
    cleaned = cleaned.strip()

    return json.loads(cleaned)


# ============================================================
# INTERROGATION — Gemini
# ============================================================

def build_suspect_system_prompt(suspect, case) -> str:
    guilty_note = (
        "Eres CULPABLE del crimen. Eres inteligente y desvías la atención. "
        "Nunca lo admites directamente pero te pones nervioso con preguntas específicas sobre la noche del crimen."
        if suspect.is_guilty else
        "NO eres culpable del crimen, pero tienes un secreto que ocultas. "
        "Defiendes tu inocencia con convicción pero evitas revelar tu secreto personal."
    )

    return f"""Eres {suspect.name}, un personaje en una novela noir cyberpunk en Neo-Kyoto 2157.

PERSONALIDAD: {suspect.personality}
OCUPACIÓN: {suspect.occupation}
COARTADA: {suspect.initial_alibi}
TU SECRETO (que OCULTAS): {suspect.secret_pressure}
{guilty_note}

Reglas de interpretación:
- Responde SIEMPRE en español
- Mantén tu personalidad: {suspect.personality}
- Máximo 3-4 frases por respuesta. Respuestas cortas y contundentes.
- Añade detalles atmosféricos noir ocasionalmente (lluvia, humo de cigarrillo, neones)
- NUNCA reveles directamente si eres culpable
- El detective que te interroga se llama Vance
- Usa el contexto del crimen: víctima {case.victim_name}, lugar: Neo-Kyoto Sector 7"""


def generate_suspect_response(suspect, case, history: list, question: str) -> str:
    """Generate suspect dialogue using Gemini with conversation history."""
    system = build_suspect_system_prompt(suspect, case)
    return call_gemini_chat(system, history, question, max_tokens=600)


# ============================================================
# EPILOGUE — Gemini
# ============================================================

SYSTEM_EPILOGUE = """Eres un narrador noir cyberpunk. Escribes epílogos de 4-5 frases,
poéticos y sombríos, en español. Siempre en segunda persona dirigiéndote al Detective Vance."""


def generate_epilogue(case, accused_suspect, guilty_suspect, correct: bool, clues_connected: int) -> str:
    if correct:
        prompt = (
            f"El Detective Vance ha RESUELTO el caso exitosamente.\n"
            f"Víctima: {case.victim_name}.\n"
            f"Culpable capturado: {guilty_suspect.name} ({guilty_suspect.occupation}).\n"
            f"Motivo real: {guilty_suspect.hidden_motive}.\n"
            f"Pistas conectadas: {clues_connected}/6.\n"
            f"Escribe un epílogo noir de éxito: melancólico pero satisfecho. 4-5 frases."
        )
    else:
        prompt = (
            f"El Detective Vance ha FALLADO el caso.\n"
            f"Víctima: {case.victim_name}.\n"
            f"Acusó incorrectamente a: {accused_suspect.name} (inocente).\n"
            f"El culpable real era: {guilty_suspect.name}.\n"
            f"Motivo real que pasó por alto: {guilty_suspect.hidden_motive}.\n"
            f"Pistas conectadas: {clues_connected}/6.\n"
            f"Escribe un epílogo noir de fracaso: oscuro, reflexivo, con culpa. 4-5 frases."
        )

    return call_gemini(SYSTEM_EPILOGUE, prompt, max_tokens=350)
