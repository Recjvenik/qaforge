"""Serializers for runs app."""
from rest_framework import serializers
from .models import TestRun, TestRunResult
from testcases.serializers import TestCaseSummarySerializer
from projects.serializers import EnvironmentSerializer


class TestRunResultSerializer(serializers.ModelSerializer):
    test_case_title = serializers.CharField(source='test_case.title', read_only=True)
    test_case_type = serializers.CharField(source='test_case.type', read_only=True)

    class Meta:
        model = TestRunResult
        fields = [
            'id', 'test_run', 'test_case', 'test_case_title', 'test_case_type',
            'status', 'duration_ms', 'artifact_paths', 'logs',
            'error_message', 'self_heal_suggestions', 'created_at', 'updated_at',
        ]
        read_only_fields = fields


class TestRunSerializer(serializers.ModelSerializer):
    results = TestRunResultSerializer(many=True, read_only=True)
    pass_count = serializers.ReadOnlyField()
    fail_count = serializers.ReadOnlyField()
    total_count = serializers.ReadOnlyField()
    environment_detail = EnvironmentSerializer(source='environment', read_only=True)

    # Write: accept list of test case IDs
    test_case_ids = serializers.ListField(
        child=serializers.UUIDField(),
        write_only=True,
        help_text='List of approved TestCase UUIDs to include in this run.'
    )
    # Write: inline credential overrides (not saved to CredentialSet)
    inline_credentials = serializers.DictField(
        child=serializers.CharField(allow_blank=True),
        write_only=True,
        required=False,
        help_text='Temporary key-value credentials for this run only.'
    )

    class Meta:
        model = TestRun
        fields = [
            'id', 'project', 'environment', 'environment_detail', 'credential_set',
            'test_case_ids', 'inline_credentials', 'triggered_by',
            'status', 'started_at', 'finished_at', 'created_at',
            'pass_count', 'fail_count', 'total_count', 'results',
        ]
        read_only_fields = ['id', 'status', 'started_at', 'finished_at', 'created_at']

    def create(self, validated_data):
        from testcases.models import TestCase
        from core.encryption import encrypt_dict

        test_case_ids = validated_data.pop('test_case_ids', [])
        inline_credentials = validated_data.pop('inline_credentials', {})

        run = TestRun.objects.create(**validated_data)

        # Link test cases (only approved ones)
        cases = TestCase.objects.filter(
            id__in=test_case_ids,
            status=TestCase.STATUS_APPROVED
        )
        run.test_cases.set(cases)

        # Encrypt inline credentials
        if inline_credentials:
            run._inline_credentials_encrypted = encrypt_dict(inline_credentials)
            run.save(update_fields=['_inline_credentials_encrypted'])

        # Create pending result rows
        for tc in cases:
            TestRunResult.objects.create(test_run=run, test_case=tc)

        return run


class TestRunSummarySerializer(serializers.ModelSerializer):
    pass_count = serializers.ReadOnlyField()
    fail_count = serializers.ReadOnlyField()
    total_count = serializers.ReadOnlyField()
    environment_name = serializers.CharField(source='environment.name', read_only=True)

    class Meta:
        model = TestRun
        fields = [
            'id', 'project', 'environment_name', 'triggered_by',
            'status', 'started_at', 'finished_at', 'created_at',
            'pass_count', 'fail_count', 'total_count',
        ]
