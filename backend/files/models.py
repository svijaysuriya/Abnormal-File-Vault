from django.db import models
import uuid
import os
import hashlib

def file_upload_path(instance, filename):
    """Generate file path for new file upload"""
    ext = filename.split('.')[-1]
    filename = f"{uuid.uuid4()}.{ext}"
    return os.path.join('uploads', filename)

def calculate_file_hash(file_obj):
    """
    Calculate SHA256 hash of a file.

    Args:
        file_obj: Django UploadedFile or File object

    Returns:
        str: Hexadecimal SHA256 hash of the file
    """
    sha256_hash = hashlib.sha256()

    # Reset file pointer to beginning
    file_obj.seek(0)

    # Read file in chunks to handle large files efficiently
    for chunk in file_obj.chunks():
        sha256_hash.update(chunk)

    # Reset file pointer again for subsequent operations
    file_obj.seek(0)

    return sha256_hash.hexdigest()

class File(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    file = models.FileField(upload_to=file_upload_path)
    original_filename = models.CharField(max_length=255)
    file_type = models.CharField(max_length=100)
    size = models.BigIntegerField()
    file_hash = models.CharField(max_length=64, help_text="SHA256 hash of file content for deduplication")
    reference_count = models.IntegerField(default=1, help_text="Number of times this file has been uploaded")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-uploaded_at']
        indexes = [
            models.Index(fields=['file_hash'], name='files_file_hash_idx'),
             models.Index(fields=['original_filename'], name='files_filename_idx'),
            models.Index(fields=['file_type'], name='files_type_idx'),
            models.Index(fields=['size'], name='files_size_idx'),
            models.Index(fields=['uploaded_at'], name='files_uploaded_at_idx'),
        ]

    def __str__(self):
        return self.original_filename

    @staticmethod
    def find_duplicate(file_hash):
        """
        Find an existing file with the same hash.

        Args:
            file_hash (str): SHA256 hash to search for

        Returns:
            File or None: Existing file with same hash, or None if not found
        """
        try:
            return File.objects.filter(file_hash=file_hash).first()
        except File.DoesNotExist:
            return None

    @staticmethod
    def check_duplicate_by_hash(file_hash):
        """
        Check if a file with the given hash already exists.

        Args:
            file_hash (str): SHA256 hash to check

        Returns:
            dict: Dictionary with 'is_duplicate' (bool) and 'existing_file' (File or None)
        """
        existing_file = File.find_duplicate(file_hash)
        return {
            'is_duplicate': existing_file is not None,
            'existing_file': existing_file
        }

    @staticmethod
    def get_duplicate_count(file_hash):
        """
        Get the count of files with the same hash.

        Args:
            file_hash (str): SHA256 hash to count

        Returns:
            int: Number of files with this hash
        """
        return File.objects.filter(file_hash=file_hash).count()

    def increment_reference_count(self):
        """
        Increment the reference count for this file.
        Used when a duplicate file is uploaded.
        """
        self.reference_count += 1
        self.save(update_fields=['reference_count'])

    def decrement_reference_count(self):
        """
        Decrement the reference count for this file.
        Used when a file reference is deleted.

        Returns:
            bool: True if file should be deleted (reference_count reached 0)
        """
        self.reference_count -= 1
        if self.reference_count <= 0:
            return True
        self.save(update_fields=['reference_count'])
        return False

    @property
    def is_duplicate(self):
        """
        Check if this file has duplicates (reference_count > 1).

        Returns:
            bool: True if file has been uploaded multiple times
        """
        return self.reference_count > 1

    @staticmethod
    def get_storage_statistics():
        """
        Calculate comprehensive storage statistics for deduplication metrics.

        Returns:
            dict: Dictionary containing:
                - total_files: Total number of unique physical files
                - total_references: Total number of file uploads (FileReferences)
                - duplicate_references: Number of duplicate uploads
                - total_size_without_dedup: Total size if no deduplication (bytes)
                - total_size_with_dedup: Actual storage used with deduplication (bytes)
                - space_saved: Space saved by deduplication (bytes)
                - space_saved_kb: Space saved in KB
                - space_saved_mb: Space saved in MB
                - savings_percentage: Percentage of space saved
        """
        from django.db.models import Sum, Count

        # Get all files
        files = File.objects.all()
        total_files = files.count()

        # Calculate total references (uploads)
        total_references = FileReference.objects.count()

        # Calculate storage metrics
        if total_files == 0:
            return {
                'total_files': 0,
                'total_references': 0,
                'duplicate_references': 0,
                'total_size_without_dedup': 0,
                'total_size_with_dedup': 0,
                'space_saved': 0,
                'space_saved_kb': 0.0,
                'space_saved_mb': 0.0,
                'savings_percentage': 0.0
            }

        # Total size with deduplication (actual storage used)
        total_size_with_dedup = files.aggregate(Sum('size'))['size__sum'] or 0

        # Total size without deduplication (if each upload was stored separately)
        total_size_without_dedup = sum(
            file.size * file.reference_count for file in files
        )

        # Space saved
        space_saved = total_size_without_dedup - total_size_with_dedup

        # Duplicate references (uploads that were deduplicated)
        duplicate_references = total_references - total_files

        # Calculate savings percentage
        savings_percentage = 0.0
        if total_size_without_dedup > 0:
            savings_percentage = (space_saved / total_size_without_dedup) * 100

        return {
            'total_files': total_files,
            'total_references': total_references,
            'duplicate_references': duplicate_references,
            'total_size_without_dedup': total_size_without_dedup,
            'total_size_with_dedup': total_size_with_dedup,
            'space_saved': space_saved,
            'space_saved_kb': round(space_saved / 1024, 2),
            'space_saved_mb': round(space_saved / (1024 * 1024), 2),
            'savings_percentage': round(savings_percentage, 2)
        }


class FileReference(models.Model):
    """
    Tracks individual upload instances of files.

    When a duplicate file is uploaded, instead of storing the file again,
    we create a FileReference that points to the existing File.
    This allows us to:
    - Track who uploaded what and when
    - Maintain separate metadata for each upload (e.g., different filenames)
    - Know exactly which uploads are duplicates
    - Provide detailed audit trail
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    file = models.ForeignKey(
        File,
        on_delete=models.CASCADE,
        related_name='references',
        help_text="The actual file this reference points to"
    )
    uploaded_filename = models.CharField(
        max_length=255,
        help_text="The filename used when this instance was uploaded"
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)
    uploaded_by = models.CharField(
        max_length=255,
        blank=True,
        null=True,
        help_text="User or system that uploaded this instance (optional)"
    )
    is_duplicate = models.BooleanField(
        default=False,
        help_text="True if this upload was a duplicate (file already existed)"
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text="Additional metadata for this upload instance"
    )

    class Meta:
        ordering = ['-uploaded_at']
        indexes = [
            models.Index(fields=['file', 'uploaded_at'], name='fileref_file_upload_idx'),
            models.Index(fields=['uploaded_filename'], name='fileref_filename_idx'),
            models.Index(fields=['uploaded_at'], name='fileref_uploaded_at_idx'),
            models.Index(fields=['uploaded_by'], name='fileref_uploaded_by_idx'),
        ]

    def __str__(self):
        return f"{self.uploaded_filename} -> {self.file.original_filename}"

    @property
    def is_duplicate_upload(self):
        """
        Check if this upload was a duplicate (file already existed).

        This now returns the stored is_duplicate field value,
        which is set at upload time when we know for certain
        whether the file already existed or not.

        Returns:
            bool: True if this was not the first upload of this file
        """
        return self.is_duplicate

    @property
    def space_saved(self):
        """
        Calculate space saved by this reference (if it's a duplicate).

        Returns:
            int: Bytes saved, or 0 if this was the original upload
        """
        if self.is_duplicate_upload:
            return self.file.size
        return 0
