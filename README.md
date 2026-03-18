# 🕵️ NEO-NOIR DETECTIVE

Experiencia narrativa interactiva de investigación criminal generada por IA.
Ambientada en Neo-Kyoto 2157 — cyberpunk noir.

## Stack Tecnológico

| Capa | Tecnología |
|------|-----------|
| Backend | Django 4.2 + Django REST Framework |
| Frontend | React 18 + TypeScript |
| Base de datos | PostgreSQL 15 |
| Generación de texto | **Google Gemini 1.5 Flash** |
| Clasificación de tensión | **HuggingFace mDeBERTa-v3-base-mnli-xnli** |
| Infraestructura | Docker + Docker Compose |

## Requisitos

- Docker Desktop instalado
- Docker Compose v2+
- Cuenta Google AI Studio (Gemini API Key)
- Cuenta HuggingFace (API Token gratuito)

## Instalación en 3 pasos

### 1. Clona y configura variables de entorno

```bash
git clone <tu-repo>
cd neo_noir

# Copia el template de variables
cp .env.example .env
```

### 2. Edita el archivo `.env`

```bash
# Abre con tu editor favorito
nano .env   # o code .env
```

Rellena:

```env
GEMINI_API_KEY=AIza...         # Google AI Studio → Get API Key
HF_API_KEY=hf_...              # huggingface.co → Settings → Access Tokens
DB_PASSWORD=noir_secret_2157   # puedes dejarlo como está
DJANGO_SECRET_KEY=cambia-esto  # cualquier string largo y aleatorio
```

**Obtener Gemini API Key:**
1. Ve a https://aistudio.google.com/app/apikey
2. Crea o selecciona un proyecto
3. Copia la API Key (`AIza...`)

**Obtener HuggingFace Token:**
1. Ve a https://huggingface.co → Settings → Access Tokens
2. New Token → Role: Read
3. Copia el token (`hf_...`)

### 3. Levanta el stack completo

```bash
docker compose up --build
```

La primera vez tardará ~3-5 minutos en descargar imágenes y construir.

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:8000/api/
- **Django Admin:** http://localhost:8000/admin/

## Endpoints de la API

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/api/case/generate/` | Genera caso único con Gemini |
| GET | `/api/case/{id}/` | Obtiene datos del caso |
| POST | `/api/interrogation/` | Interroga sospechoso (Gemini + HuggingFace) |
| GET | `/api/interrogation/{case_id}/{suspect_ref}/history/` | Historial de conversación |
| POST | `/api/accusation/` | Evalúa acusación y genera epílogo |

### Ejemplo: Generar caso

```bash
curl -X POST http://localhost:8000/api/case/generate/ \
  -H "Content-Type: application/json" \
  -d '{"agent_name": "Detective Vance"}'
```

### Ejemplo: Interrogar sospechoso

```bash
curl -X POST http://localhost:8000/api/interrogation/ \
  -H "Content-Type: application/json" \
  -d '{
    "case_id": "uuid-del-caso",
    "suspect_ref": "s1",
    "question": "¿Dónde estaba la noche del crimen?",
    "is_opening": false
  }'
```

Respuesta incluye clasificación HuggingFace:
```json
{
  "response": "Estaba en el laboratorio, como siempre...",
  "tension": {
    "label": "evasivo",
    "score": 0.847,
    "all_scores": {
      "evasivo": 0.847,
      "defensivo": 0.092,
      "honesto": 0.038,
      "agresivo": 0.023
    },
    "source": "huggingface"
  }
}
```

## Arquitectura de IA

```
Usuario
  │
  ├─► Terminal Login
  │     └─► POST /api/case/generate/
  │           └─► Gemini 1.5 Flash → JSON caso completo
  │
  ├─► Tablón de Evidencias
  │     └─► Visualización de víctima, sospechosos, pistas
  │
  ├─► Sala de Interrogatorios
  │     └─► POST /api/interrogation/
  │           ├─► Gemini 1.5 Flash → respuesta del sospechoso
  │           └─► HuggingFace mDeBERTa → clasificación de tensión
  │                 Labels: [defensivo, honesto, evasivo, agresivo]
  │
  └─► Resolución
        └─► POST /api/accusation/
              └─► Gemini 1.5 Flash → epílogo narrativo único
```

## Comandos útiles

```bash
# Ver logs en tiempo real
docker compose logs -f

# Solo backend
docker compose logs -f backend

# Reiniciar solo el backend
docker compose restart backend

# Acceder al shell de Django
docker compose exec backend python manage.py shell

# Parar todo
docker compose down

# Parar y borrar base de datos
docker compose down -v
```

## Ingeniería de Prompts

### Prompt A — Generación de Caso (Gemini)
Sistema: escritor noir cyberpunk, solo JSON válido.
Usuario: estructura JSON detallada con reglas de coherencia.
**Iteraciones:** 
- v1: sin estructura → JSON inconsistente
- v2: estructura básica → faltaban campos
- v3 (actual): estructura completa + reglas explícitas → consistente

### Prompt B — Interrogatorio (Gemini)
System prompt con: nombre, personalidad (3 adjetivos), coartada, secreto, indicador de culpabilidad.
Historial de conversación completo en cada llamada.
**Regla clave:** `is_guilty` controla si el sospechoso desvía o defiende su inocencia.

### Clasificación de Tensión (HuggingFace)
Modelo: `MoritzLaurer/mDeBERTa-v3-base-mnli-xnli`
Zero-shot con labels en español: `["defensivo", "honesto", "evasivo", "agresivo"]`
Fallback local por palabras clave si HuggingFace falla o tarda (503).

## Estructura del Proyecto

```
neo_noir/
├── docker-compose.yml
├── .env.example
├── .gitignore
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── manage.py
│   ├── noir_project/
│   │   ├── settings.py
│   │   └── urls.py
│   └── noir_api/
│       ├── models.py      ← Case, Suspect, Clue, InterrogationMessage
│       ├── views.py       ← 5 endpoints REST
│       ├── serializers.py ← DRF serializers
│       ├── services.py    ← Gemini + HuggingFace integration
│       └── urls.py
└── frontend/
    ├── Dockerfile
    ├── package.json
    └── src/
        ├── App.tsx
        ├── api.ts         ← API service layer
        └── components/
            ├── TerminalScreen.tsx
            ├── BoardScreen.tsx
            ├── InterrogationScreen.tsx
            ├── ResolutionScreen.tsx
            └── AccusationModal.tsx
```
