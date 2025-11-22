from rest_framework import serializers
from .models import File, FileReference

class FileSerializer(serializers.ModelSerializer):
    is_duplicate = serializers.SerializerMethodField()
    duplicate_count = serializers.SerializerMethodField()
    space_saved_by_dedup = serializers.SerializerMethodField()

    class Meta:
        model = File
        fields = [
            'id',
            'file',
            'original_filename',
            'file_type',
            'size',
            'file_hash',
            'reference_count',
            'is_duplicate',
            'duplicate_count',
            'space_saved_by_dedup',
            'uploaded_at'
        ]
        read_only_fields = ['id', 'uploaded_at']

    def get_is_duplicate(self, obj):
        """
        Return whether this file has duplicates (reference_count > 1).
        """
        return obj.is_duplicate

    def get_duplicate_count(self, obj):
        """
        Return the total number of times this file has been uploaded.
        This is the same as reference_count but provides a clearer API.
        """
        return obj.reference_count

    def get_space_saved_by_dedup(self, obj):
        """
        Calculate how much space has been saved by deduplication for this file.
        Space saved = (reference_count - 1) * file_size
        """
        if obj.reference_count > 1:
            return (obj.reference_count - 1) * obj.size
        return 0


class FileListSerializer(serializers.ModelSerializer):
    """
    Lightweight serializer for file list views.
    Includes essential duplicate information without heavy computations.
    """
    is_duplicate = serializers.SerializerMethodField()

    class Meta:
        model = File
        fields = [
            'id',
            'original_filename',
            'file_type',
            'size',
            'reference_count',
            'is_duplicate',
            'uploaded_at'
        ]

    def get_is_duplicate(self, obj):
        return obj.is_duplicate


class FileReferenceSerializer(serializers.ModelSerializer):
    """
    Serializer for FileReference - represents user's uploaded files.
    This is what users see in the UI (their uploads with their filenames).
    """
    # Fields from the related File model
    file_url = serializers.CharField(source='file.file.url', read_only=True)
    file_type = serializers.CharField(source='file.file_type', read_only=True)
    size = serializers.IntegerField(source='file.size', read_only=True)
    file_hash = serializers.CharField(source='file.file_hash', read_only=True)

    # Computed fields
    is_duplicate = serializers.BooleanField(source='is_duplicate_upload', read_only=True)
    space_saved = serializers.IntegerField(read_only=True)

    # Reference count from File
    total_uploads = serializers.IntegerField(source='file.reference_count', read_only=True)

    class Meta:
        model = FileReference
        fields = [
            'id',
            'uploaded_filename',
            'uploaded_at',
            'uploaded_by',
            'metadata',
            'file_url',
            'file_type',
            'size',
            'file_hash',
            'is_duplicate',
            'space_saved',
            'total_uploads'
        ]
        read_only_fields = ['id', 'uploaded_at']


class FileReferenceListSerializer(serializers.ModelSerializer):
    """
    Lightweight serializer for listing user's uploaded files.
    Shows essential information including duplicate count and space savings.
    """
    file_url = serializers.CharField(source='file.file.url', read_only=True)
    file_type = serializers.CharField(source='file.file_type', read_only=True)
    size = serializers.IntegerField(source='file.size', read_only=True)
    file_hash = serializers.CharField(source='file.file_hash', read_only=True)

    # Duplicate detection fields
    is_duplicate = serializers.BooleanField(source='is_duplicate_upload', read_only=True)
    space_saved = serializers.IntegerField(read_only=True)
    total_uploads = serializers.IntegerField(source='file.reference_count', read_only=True)

    class Meta:
        model = FileReference
        fields = [
            'id',
            'uploaded_filename',
            'uploaded_at',
            'uploaded_by',
            'file_url',
            'file_type',
            'size',
            'file_hash',
            'is_duplicate',
            'space_saved',
            'total_uploads'
        ]


class StorageStatsSerializer(serializers.Serializer):
    """
    Serializer for storage statistics and deduplication metrics.
    """
    total_files = serializers.IntegerField(help_text="Total number of unique physical files stored")
    total_references = serializers.IntegerField(help_text="Total number of file uploads (references)")
    duplicate_references = serializers.IntegerField(help_text="Number of duplicate uploads (deduplicated)")
    total_size_without_dedup = serializers.IntegerField(help_text="Total size without deduplication (bytes)")
    total_size_with_dedup = serializers.IntegerField(help_text="Actual storage used with deduplication (bytes)")
    space_saved = serializers.IntegerField(help_text="Space saved by deduplication (bytes)")
    space_saved_kb = serializers.FloatField(help_text="Space saved in KB")
    space_saved_mb = serializers.FloatField(help_text="Space saved in MB")
    savings_percentage = serializers.FloatField(help_text="Percentage of space saved")