import random
import string
import logging

from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework import status

from .models import Case, Suspect, Clue, InterrogationMessage
from .serializers import CaseSerializer, InterrogationMessageSerializer, UserSerializer
from .services import (
    generate_case_json,
    classify_tension,
    generate_suspect_response,
    generate_epilogue,
)

logger = logging.getLogger(__name__)


def generate_case_code():
    suffix = ''.join(random.choices(string.digits, k=4))
    return f"NCK-{suffix}"


# ============================================================
# GET /api/auth/me/  — current user info
# ============================================================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me(request):
    return Response(UserSerializer(request.user).data)


# ============================================================
# GET /api/auth/google/  — Google OAuth redirect URL
# ============================================================
@api_view(['GET'])
@permission_classes([AllowAny])
def google_auth_url(request):
    from django.conf import settings
    client_id = settings.SOCIALACCOUNT_PROVIDERS['google']['APP']['client_id']
    redirect_uri = f"{settings.FRONTEND_URL}/auth/google/callback"
    url = (
        f"https://accounts.google.com/o/oauth2/v2/auth"
        f"?client_id={client_id}"
        f"&redirect_uri={redirect_uri}"
        f"&response_type=code"
        f"&scope=openid%20email%20profile"
        f"&access_type=online"
    )
    return Response({'url': url})


# ============================================================
# POST /api/auth/google/callback/  — Exchange Google code for JWT
# ============================================================
@api_view(['POST'])
@permission_classes([AllowAny])
def google_callback(request):
    import requests as req
    from django.conf import settings
    from django.contrib.auth.models import User
    from rest_framework_simplejwt.tokens import RefreshToken

    code = request.data.get('code')
    if not code:
        return Response({'error': 'Código requerido'}, status=400)

    # Exchange code for tokens
    token_resp = req.post('https://oauth2.googleapis.com/token', data={
        'code': code,
        'client_id': settings.SOCIALACCOUNT_PROVIDERS['google']['APP']['client_id'],
        'client_secret': settings.SOCIALACCOUNT_PROVIDERS['google']['APP']['secret'],
        'redirect_uri': f"{settings.FRONTEND_URL}/auth/google/callback",
        'grant_type': 'authorization_code',
    })

    if not token_resp.ok:
        return Response({'error': 'Error al obtener token de Google'}, status=400)

    id_token = token_resp.json().get('access_token')

    # Get user info from Google
    user_info = req.get('https://www.googleapis.com/oauth2/v2/userinfo',
                        headers={'Authorization': f'Bearer {id_token}'}).json()

    email = user_info.get('email')
    name = user_info.get('name', email.split('@')[0])

    if not email:
        return Response({'error': 'No se pudo obtener el email de Google'}, status=400)

    # Get or create user
    user, created = User.objects.get_or_create(
        email=email,
        defaults={
            'username': email.split('@')[0],
            'first_name': name,
        }
    )

    # Generate JWT
    refresh = RefreshToken.for_user(user)
    return Response({
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': UserSerializer(user).data,
    })


# ============================================================
# GET /api/cases/  — list user's cases
# ============================================================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def list_cases(request):
    cases = Case.objects.filter(user=request.user).order_by('-created_at')[:10]
    serializer = CaseSerializer(cases, many=True)
    return Response(serializer.data)


# ============================================================
# POST /api/case/generate/
# ============================================================
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def generate_case(request):
    agent_name = request.user.first_name or request.user.username

    try:
        case_data = generate_case_json()
    except Exception as e:
        logger.error(f"Case generation error: {e}")
        return Response(
            {"error": f"Error generando caso con IA: {str(e)}"},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )

    try:
        case_code = generate_case_code()
        while Case.objects.filter(case_code=case_code).exists():
            case_code = generate_case_code()

        victim = case_data.get('victim', {})
        case = Case.objects.create(
            user=request.user,
            case_code=case_code,
            agent_name=agent_name,
            victim_name=victim.get('name', 'Desconocido'),
            victim_description=victim.get('description', ''),
            victim_cause_of_death=victim.get('cause_of_death', ''),
            crime_scene=case_data.get('crime_scene', ''),
        )

        for s in case_data.get('suspects', []):
            Suspect.objects.create(
                case=case,
                suspect_ref=s.get('id', 'sx'),
                name=s.get('name', ''),
                physical_description=s.get('physical_description', ''),
                occupation=s.get('occupation', ''),
                hidden_motive=s.get('hidden_motive', ''),
                initial_alibi=s.get('initial_alibi', ''),
                secret_pressure=s.get('secret_pressure', ''),
                personality=s.get('personality', 'frío, calculador, evasivo'),
                is_guilty=s.get('is_guilty', False),
            )

        for c in case_data.get('clues', []):
            Clue.objects.create(
                case=case,
                clue_ref=c.get('id', 'cx'),
                name=c.get('name', ''),
                description=c.get('description', ''),
                points_to=c.get('points_to', 'todos'),
            )

        serializer = CaseSerializer(case)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    except Exception as e:
        logger.error(f"DB save error: {e}")
        return Response({"error": f"Error guardando caso: {str(e)}"}, status=500)


# ============================================================
# GET /api/case/<case_id>/
# ============================================================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_case(request, case_id):
    case = get_object_or_404(Case, id=case_id, user=request.user)
    return Response(CaseSerializer(case).data)


# ============================================================
# PATCH /api/case/<case_id>/clues/  — save connected clues
# ============================================================
@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def update_clues(request, case_id):
    case = get_object_or_404(Case, id=case_id, user=request.user)
    case.connected_clues = request.data.get('connected_clues', [])
    case.save()
    return Response({'connected_clues': case.connected_clues})


# ============================================================
# POST /api/interrogation/
# ============================================================
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def interrogation(request):
    case_id = request.data.get('case_id')
    suspect_ref = request.data.get('suspect_ref')
    question = request.data.get('question', '')
    is_opening = request.data.get('is_opening', False)

    if not case_id or not suspect_ref:
        return Response({"error": "case_id y suspect_ref son requeridos"}, status=400)

    case = get_object_or_404(Case, id=case_id, user=request.user)
    suspect = get_object_or_404(Suspect, case=case, suspect_ref=suspect_ref)

    history = []
    for msg in InterrogationMessage.objects.filter(case=case, suspect=suspect).order_by('created_at'):
        history.append({"role": msg.role, "content": msg.content})

    if is_opening:
        question = (
            "El detective Vance acaba de entrar a la sala de interrogatorios y te mira fijamente. "
            "Saluda brevemente y establece tu postura inicial. Máximo 2 frases completas."
        )
    else:
        InterrogationMessage.objects.create(case=case, suspect=suspect, role='user', content=question)

    try:
        ai_response = generate_suspect_response(suspect, case, history, question)
    except Exception as e:
        logger.error(f"Gemini interrogation error: {e}")
        return Response({"error": f"Error generando respuesta: {str(e)}"}, status=503)

    tension = classify_tension(ai_response)

    InterrogationMessage.objects.create(
        case=case, suspect=suspect, role='suspect',
        content=ai_response, tension_label=tension['label'], tension_score=tension['score']
    )

    return Response({"response": ai_response, "tension": tension})


# ============================================================
# GET /api/interrogation/<case_id>/<suspect_ref>/history/
# ============================================================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def interrogation_history(request, case_id, suspect_ref):
    case = get_object_or_404(Case, id=case_id, user=request.user)
    suspect = get_object_or_404(Suspect, case=case, suspect_ref=suspect_ref)
    messages = InterrogationMessage.objects.filter(case=case, suspect=suspect).order_by('created_at')
    return Response(InterrogationMessageSerializer(messages, many=True).data)


# ============================================================
# POST /api/accusation/
# ============================================================
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def accusation(request):
    case_id = request.data.get('case_id')
    accused_ref = request.data.get('accused_suspect_ref')
    connected_clues = request.data.get('connected_clues', [])

    if not case_id or not accused_ref:
        return Response({"error": "case_id y accused_suspect_ref son requeridos"}, status=400)

    case = get_object_or_404(Case, id=case_id, user=request.user)
    accused = get_object_or_404(Suspect, case=case, suspect_ref=accused_ref)
    guilty = get_object_or_404(Suspect, case=case, is_guilty=True)
    correct = accused.id == guilty.id

    try:
        epilogue_text = generate_epilogue(case, accused, guilty, correct, len(connected_clues))
    except Exception as e:
        logger.error(f"Epilogue error: {e}")
        epilogue_text = "Las calles de Neo-Kyoto nunca revelan todos sus secretos, Detective Vance."

    case.is_solved = correct
    case.accused_suspect_id = accused_ref
    case.connected_clues = connected_clues
    case.save()

    return Response({
        "correct": correct,
        "guilty_suspect": {
            "ref": guilty.suspect_ref,
            "name": guilty.name,
            "occupation": guilty.occupation,
            "hidden_motive": guilty.hidden_motive,
            "secret_pressure": guilty.secret_pressure,
        },
        "accused_suspect": {
            "ref": accused.suspect_ref,
            "name": accused.name,
            "occupation": accused.occupation,
        },
        "epilogue": epilogue_text,
        "clues_connected": len(connected_clues),
    })
