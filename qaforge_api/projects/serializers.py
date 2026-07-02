"""Serializers for projects app."""
from rest_framework import serializers
from .models import Project, Environment, CredentialSet


class EnvironmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Environment
        fields = ['id', 'project', 'name', 'base_api_url', 'base_app_url', 'created_at']
        read_only_fields = ['id', 'created_at']


class CredentialSetSerializer(serializers.ModelSerializer):
    credential_keys = serializers.ReadOnlyField()
    # Write-only: provide credentials as a plain dict, they'll be encrypted on save
    credentials = serializers.DictField(
        child=serializers.CharField(allow_blank=True),
        write_only=True,
        required=False,
        help_text="Key-value dict of credentials. Write-only — values are encrypted at rest."
    )
    allowed_environment_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Environment.objects.all(),
        source='allowed_environments',
        required=False,
    )

    class Meta:
        model = CredentialSet
        fields = [
            'id', 'project', 'name', 'credential_keys', 'credentials',
            'allowed_environment_ids', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'credential_keys', 'created_at', 'updated_at']

    def create(self, validated_data):
        credentials = validated_data.pop('credentials', {})
        allowed_envs = validated_data.pop('allowed_environments', [])
        instance = super().create(validated_data)
        instance.set_credentials(credentials)
        instance.save()
        if allowed_envs:
            instance.allowed_environments.set(allowed_envs)
        return instance

    def update(self, instance, validated_data):
        credentials = validated_data.pop('credentials', None)
        allowed_envs = validated_data.pop('allowed_environments', None)
        instance = super().update(instance, validated_data)
        if credentials is not None:
            instance.set_credentials(credentials)
            instance.save()
        if allowed_envs is not None:
            instance.allowed_environments.set(allowed_envs)
        return instance


class ProjectSerializer(serializers.ModelSerializer):
    environments = EnvironmentSerializer(many=True, read_only=True)
    credential_sets = CredentialSetSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = [
            'id', 'name', 'description', 'jira_project_key', 'repo_url',
            'environments', 'credential_sets', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
