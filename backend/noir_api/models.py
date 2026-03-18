from django.db import models
from django.contrib.auth.models import User
import uuid


class Case(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, related_name='cases', on_delete=models.CASCADE, null=True, blank=True)
    case_code = models.CharField(max_length=20, unique=True)
    agent_name = models.CharField(max_length=100)

    # Victim
    victim_name = models.CharField(max_length=200)
    victim_description = models.TextField()
    victim_cause_of_death = models.TextField()

    # Scene
    crime_scene = models.TextField()

    created_at = models.DateTimeField(auto_now_add=True)
    is_solved = models.BooleanField(null=True, default=None)
    accused_suspect_id = models.CharField(max_length=10, null=True, blank=True)

    # Save connected clues
    connected_clues = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.case_code} — {self.victim_name}"


class Suspect(models.Model):
    case = models.ForeignKey(Case, related_name='suspects', on_delete=models.CASCADE)
    suspect_ref = models.CharField(max_length=10)

    name = models.CharField(max_length=200)
    physical_description = models.TextField()
    occupation = models.CharField(max_length=200)
    hidden_motive = models.TextField()
    initial_alibi = models.TextField()
    secret_pressure = models.TextField()
    personality = models.CharField(max_length=200)
    is_guilty = models.BooleanField(default=False)

    class Meta:
        ordering = ['suspect_ref']

    def __str__(self):
        return f"{self.name} ({'CULPABLE' if self.is_guilty else 'INOCENTE'})"


class Clue(models.Model):
    case = models.ForeignKey(Case, related_name='clues', on_delete=models.CASCADE)
    clue_ref = models.CharField(max_length=10)

    name = models.CharField(max_length=200)
    description = models.TextField()
    points_to = models.CharField(max_length=200)

    class Meta:
        ordering = ['clue_ref']

    def __str__(self):
        return self.name


class InterrogationMessage(models.Model):
    ROLE_CHOICES = [('user', 'User'), ('suspect', 'Suspect')]

    case = models.ForeignKey(Case, related_name='messages', on_delete=models.CASCADE)
    suspect = models.ForeignKey(Suspect, related_name='messages', on_delete=models.CASCADE)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES)
    content = models.TextField()

    tension_label = models.CharField(max_length=20, null=True, blank=True)
    tension_score = models.FloatField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"[{self.role.upper()}] {self.content[:50]}"
