"""Serializers for testcases app."""
from rest_framework import serializers
from .models import TestCase, TestCaseVersion, GenerationJob


class TestCaseVersionSerializer(serializers.ModelSerializer):
    class Meta:
        model = TestCaseVersion
        fields = ['id', 'version', 'title', 'steps', 'api_assertions',
                  'required_test_data', 'preconditions', 'saved_at']
        read_only_fields = fields


class TestCaseSerializer(serializers.ModelSerializer):
    versions = TestCaseVersionSerializer(many=True, read_only=True)
    source_display = serializers.SerializerMethodField()

    class Meta:
        model = TestCase
        fields = [
            'id', 'project', 'title', 'source', 'source_display', 'type', 'priority',
            'preconditions', 'required_test_data', 'steps', 'api_assertions',
            'status', 'version', 'generation_job', 'versions', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'version', 'created_at', 'updated_at']

    def get_source_display(self, obj):
        src = obj.source or {}
        return f"{src.get('type', '').upper()}: {src.get('ref', 'manual')}"

    def update(self, instance, validated_data):
        # Save a version snapshot before updating
        TestCaseVersion.objects.create(
            test_case=instance,
            version=instance.version,
            title=instance.title,
            steps=instance.steps,
            api_assertions=instance.api_assertions,
            required_test_data=instance.required_test_data,
            preconditions=instance.preconditions,
        )
        validated_data['version'] = instance.version + 1
        return super().update(instance, validated_data)


class TestCaseSummarySerializer(serializers.ModelSerializer):
    """Lightweight serializer for list views."""
    source_display = serializers.SerializerMethodField()

    class Meta:
        model = TestCase
        fields = ['id', 'title', 'type', 'priority', 'status', 'version',
                  'source_display', 'created_at', 'updated_at']

    def get_source_display(self, obj):
        src = obj.source or {}
        return f"{src.get('type', '').upper()}: {src.get('ref', 'manual')}"


class GenerationJobSerializer(serializers.ModelSerializer):
    generated_case_count = serializers.SerializerMethodField()

    class Meta:
        model = GenerationJob
        fields = [
            'id', 'project', 'source_type', 'source_ref', 'status',
            'model_version', 'prompt_version', 'output_case_ids',
            'generated_case_count', 'error', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'status', 'output_case_ids', 'error',
                            'created_at', 'updated_at']

    def get_generated_case_count(self, obj):
        return len(obj.output_case_ids)
