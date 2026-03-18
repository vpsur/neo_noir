from django.urls import path
from . import views

urlpatterns = [
    # Auth
    path('auth/me/', views.me, name='me'),
    path('auth/google/url/', views.google_auth_url, name='google-auth-url'),
    path('auth/google/callback/', views.google_callback, name='google-callback'),

    # Cases
    path('cases/', views.list_cases, name='list-cases'),
    path('case/generate/', views.generate_case, name='generate-case'),
    path('case/<uuid:case_id>/', views.get_case, name='get-case'),
    path('case/<uuid:case_id>/clues/', views.update_clues, name='update-clues'),

    # Interrogation
    path('interrogation/', views.interrogation, name='interrogation'),
    path('interrogation/<uuid:case_id>/<str:suspect_ref>/history/', views.interrogation_history, name='interrogation-history'),

    # Accusation
    path('accusation/', views.accusation, name='accusation'),
]
