from rest_framework import serializers
from django.contrib.auth.models import User
from dj_rest_auth.registration.serializers import RegisterSerializer
from allauth.account.adapter import get_adapter
from .models import Case, Suspect, Clue, InterrogationMessage


class NoirRegisterSerializer(RegisterSerializer):
    """Custom register: email + password, agent_name as username display."""
    agent_name = serializers.CharField(required=True, max_length=100)
    username = serializers.CharField(required=False, allow_blank=True)

    def validate_username(self, value):
        return value or ''

    def get_cleaned_data(self):
        data = super().get_cleaned_data()
        data['agent_name'] = self.validated_data.get('agent_name', '')
        return data

    def save(self, request):
        adapter = get_adapter()
        user = adapter.new_user(request)
        self.cleaned_data = self.get_cleaned_data()
        # Use agent_name as username (unique via email)
        user.username = self.cleaned_data['email'].split('@')[0] + '_' + self.cleaned_data['agent_name'][:10]
        user.first_name = self.cleaned_data['agent_name']
        adapter.save_user(request, user, self)
        return user


class UserSerializer(serializers.ModelSerializer):
    agent_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'email', 'agent_name']

    def get_agent_name(self, obj):
        return obj.first_name or obj.username


class ClueSerializer(serializers.ModelSerializer):
    class Meta:
        model = Clue
        fields = ['id', 'clue_ref', 'name', 'description', 'points_to']


class SuspectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Suspect
        fields = [
            'id', 'suspect_ref', 'name', 'physical_description',
            'occupation', 'initial_alibi', 'personality',
        ]


class CaseSerializer(serializers.ModelSerializer):
    suspects = SuspectSerializer(many=True, read_only=True)
    clues = ClueSerializer(many=True, read_only=True)

    class Meta:
        model = Case
        fields = [
            'id', 'case_code', 'agent_name',
            'victim_name', 'victim_description', 'victim_cause_of_death',
            'crime_scene', 'created_at', 'is_solved',
            'connected_clues', 'accused_suspect_id',
            'suspects', 'clues',
        ]


class InterrogationMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = InterrogationMessage
        fields = ['id', 'role', 'content', 'tension_label', 'tension_score', 'created_at']
