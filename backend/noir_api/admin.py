from django.contrib import admin
from .models import Case, Suspect, Clue, InterrogationMessage


@admin.register(Case)
class CaseAdmin(admin.ModelAdmin):
    list_display = ['case_code', 'victim_name', 'agent_name', 'is_solved', 'created_at']
    list_filter = ['is_solved', 'created_at']
    search_fields = ['case_code', 'victim_name', 'agent_name']


@admin.register(Suspect)
class SuspectAdmin(admin.ModelAdmin):
    list_display = ['name', 'occupation', 'is_guilty', 'case']
    list_filter = ['is_guilty']


@admin.register(Clue)
class ClueAdmin(admin.ModelAdmin):
    list_display = ['name', 'points_to', 'case']


@admin.register(InterrogationMessage)
class InterrogationMessageAdmin(admin.ModelAdmin):
    list_display = ['role', 'tension_label', 'tension_score', 'created_at', 'case']
    list_filter = ['role', 'tension_label']
