from django.shortcuts import render
from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.decorators import action
from .models import File, FileReference, calculate_file_hash
from .serializers import (
    FileSerializer,
    FileReferenceSerializer,
    FileReferenceListSerializer,
    StorageStatsSerializer
)

# Create your views here.

class FileViewSet(viewsets.ModelViewSet):
    queryset = File.objects.all()
    serializer_class = FileSerializer

    def create(self, request, *args, **kwargs):
        """
        Create a new file upload with duplicate detection and FileReference tracking.

        For every upload:
        1. Calculate file hash
        2. Check if file already exists (by hash)
        3. If duplicate: increment reference_count, create FileReference to existing File
        4. If new: create new File entry, create FileReference

        This ensures every upload is tracked via FileReference, regardless of duplication.
        """
        file_obj = request.FILES.get('file')
        if not file_obj:
            return Response({'error': 'No file provided'}, status=status.HTTP_400_BAD_REQUEST)

        # Calculate hash of uploaded file
        file_hash = calculate_file_hash(file_obj)
        uploaded_filename = file_obj.name

        # Get optional metadata from request
        uploaded_by = request.data.get('uploaded_by', None)
        metadata = request.data.get('metadata', {})

        # Check for duplicate
        duplicate_check = File.check_duplicate_by_hash(file_hash)

        if duplicate_check['is_duplicate']:
            # File already exists - increment reference count
            existing_file = duplicate_check['existing_file']
            existing_file.increment_reference_count()

            # Create FileReference for this upload instance (DUPLICATE)
            file_reference = FileReference.objects.create(
                file=existing_file,
                uploaded_filename=uploaded_filename,
                uploaded_by=uploaded_by,
                is_duplicate=True,  # Mark as duplicate since file already existed
                metadata=metadata
            )

            # Return existing file data with duplicate flag
            serializer = self.get_serializer(existing_file)
            response_data = serializer.data
            response_data['is_duplicate'] = True
            response_data['reference_id'] = str(file_reference.id)
            response_data['message'] = f'Duplicate file detected. File already exists as "{existing_file.original_filename}".'
            response_data['space_saved'] = file_obj.size  # Bytes saved by not storing duplicate

            return Response(response_data, status=status.HTTP_200_OK)

        # Not a duplicate - create new file entry
        data = {
            'file': file_obj,
            'original_filename': uploaded_filename,
            'file_type': file_obj.content_type,
            'size': file_obj.size,
            'file_hash': file_hash,
            'reference_count': 1
        }

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)

        # Create FileReference for this upload instance (NEW/ORIGINAL)
        file_instance = serializer.instance
        file_reference = FileReference.objects.create(
            file=file_instance,
            uploaded_filename=uploaded_filename,
            uploaded_by=uploaded_by,
            is_duplicate=False,  # Mark as original since this is a new file
            metadata=metadata
        )

        # Add metadata to response
        response_data = serializer.data
        response_data['is_duplicate'] = False
        response_data['reference_id'] = str(file_reference.id)
        response_data['message'] = 'File uploaded successfully.'

        headers = self.get_success_headers(serializer.data)
        return Response(response_data, status=status.HTTP_201_CREATED, headers=headers)

    ''' not allowing the delete operation in a file
    def destroy(self, request, *args, **kwargs):
        """
        Delete a file with FileReference tracking.

        Process:
        1. Get the File instance
        2. Find and delete the most recent FileReference for this file
        3. Decrement the File's reference_count
        4. Only physically delete the File when reference_count reaches 0

        Note: In a multi-user system, you'd typically delete a specific
        FileReference by ID. This implementation deletes the most recent one.
        """
        instance = self.get_object()

        print("reaching here!")
        # Get the most recent FileReference for this file
        file_reference = instance.references.first()  # Most recent due to ordering

        if file_reference:
            # Delete the FileReference
            reference_id = file_reference.id
            uploaded_by = file_reference.uploaded_by or "Unknown"
            uploaded_filename = file_reference.uploaded_filename
            file_reference.delete()

            # Decrement reference count
            should_delete = instance.decrement_reference_count()

            if should_delete:
                # Reference count is 0, physically delete the file
                self.perform_destroy(instance)
                return Response(
                    {
                        'message': f'File deleted successfully (last reference removed).',
                        'deleted_reference_id': str(reference_id),
                        'uploaded_by': uploaded_by,
                        'uploaded_filename': uploaded_filename,
                        'physical_file_deleted': True
                    },
                    status=status.HTTP_204_NO_CONTENT
                )
            else:
                # Still has references, just decremented count
                remaining_refs = instance.references.count()
                return Response(
                    {
                        'message': f'Reference removed. File still has {instance.reference_count} reference(s).',
                        'deleted_reference_id': str(reference_id),
                        'uploaded_by': uploaded_by,
                        'uploaded_filename': uploaded_filename,
                        'reference_count': instance.reference_count,
                        'remaining_references': remaining_refs,
                        'physical_file_deleted': False
                    },
                    status=status.HTTP_200_OK
                )
        else:
            # No FileReferences found (shouldn't happen in normal operation)
            # Just delete the file
            self.perform_destroy(instance)
            return Response(
                {
                    'message': 'File deleted (no references found).',
                    'physical_file_deleted': True
                },
                status=status.HTTP_204_NO_CONTENT
            )
    '''
   
    '''
    @action(detail=False, methods=['delete'], url_path='reference/(?P<reference_id>[^/.]+)')
    def delete_reference(self, request, reference_id=None):
        """
        Delete a specific FileReference by ID.

        This is the preferred method in a multi-user system where each user
        should only be able to delete their own upload references.

        DELETE /api/files/reference/{reference_id}/
        """
        try:
            file_reference = FileReference.objects.get(id=reference_id)
        except FileReference.DoesNotExist:
            return Response(
                {'error': 'FileReference not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Get the associated file
        file_instance = file_reference.file
        uploaded_by = file_reference.uploaded_by or "Unknown"
        uploaded_filename = file_reference.uploaded_filename

        # Delete the FileReference
        file_reference.delete()

        # Decrement reference count
        should_delete = file_instance.decrement_reference_count()

        if should_delete:
            # Reference count is 0, physically delete the file
            file_instance.delete()
            return Response(
                {
                    'message': f'Reference deleted. Physical file removed (last reference).',
                    'deleted_reference_id': str(reference_id),
                    'uploaded_by': uploaded_by,
                    'uploaded_filename': uploaded_filename,
                    'physical_file_deleted': True
                },
                status=status.HTTP_200_OK
            )
        else:
            # Still has references
            remaining_refs = file_instance.references.count()
            return Response(
                {
                    'message': f'Reference deleted. Physical file retained ({file_instance.reference_count} reference(s) remaining).',
                    'deleted_reference_id': str(reference_id),
                    'uploaded_by': uploaded_by,
                    'uploaded_filename': uploaded_filename,
                    'reference_count': file_instance.reference_count,
                    'remaining_references': remaining_refs,
                    'physical_file_deleted': False
                },
                status=status.HTTP_200_OK
            )
    '''
    
    @action(detail=False, methods=['get'], url_path='storage-stats')
    def storage_stats(self, request):
        """
        Get storage statistics and deduplication metrics.

        GET /api/files/storage-stats/

        Returns comprehensive metrics about storage optimization:
        - Total files stored
        - Total uploads (references)
        - Space saved by deduplication
        - Savings percentage
        """
        stats = File.get_storage_statistics()
        serializer = StorageStatsSerializer(stats)
        return Response(serializer.data, status=status.HTTP_200_OK)


class FileReferenceViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet for FileReferences - represents user's uploaded files.

    This is what users interact with in the UI:
    - List their uploaded files (with their filenames)
    - View details of a specific upload
    - Delete their uploads

    The deduplication logic is handled internally and transparently.
    """
    queryset = FileReference.objects.all()
    serializer_class = FileReferenceSerializer

    def get_serializer_class(self):
        """
        Use different serializers for list vs detail views.
        """
        if self.action == 'list':
            return FileReferenceListSerializer
        return FileReferenceSerializer

    def get_queryset(self):
        """
        Optionally filter by user.
        Query params:
        - user: Filter by uploaded_by field
        - uploaded_by: Filter by uploaded_by field (alias for 'user')
        """
        queryset = FileReference.objects.all()
        user = self.request.query_params.get('user', None) or self.request.query_params.get('uploaded_by', None)

        if user:
            queryset = queryset.filter(uploaded_by=user)

        return queryset

    @action(detail=False, methods=['get'], url_path='my-uploads')
    def my_uploads(self, request):
        """
        Get current user's uploaded files.

        GET /api/file-references/my-uploads/?user=alice

        This endpoint returns FileReferences filtered by user,
        showing each user their own uploads with their own filenames.
        """
        user = request.query_params.get('user', None)

        if not user:
            return Response(
                {'error': 'User parameter is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        references = FileReference.objects.filter(uploaded_by=user)
        serializer = FileReferenceListSerializer(references, many=True)

        return Response(serializer.data, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        """
        Delete a specific FileReference.

        This removes the user's upload reference and decrements the
        File's reference count. The physical file is only deleted when
        the last reference is removed.

        Important: If the deleted reference was the original (is_duplicate=False),
        we need to promote the next oldest reference to be the new original.
        """
        file_reference = self.get_object()
        file_instance = file_reference.file
        uploaded_by = file_reference.uploaded_by or "Unknown"
        uploaded_filename = file_reference.uploaded_filename
        reference_id = file_reference.id
        was_original = not file_reference.is_duplicate

        # Delete the FileReference
        file_reference.delete()

        # If we deleted the original, promote the next oldest reference
        if was_original:
            # Get the next oldest reference (now the first one)
            next_oldest = file_instance.references.order_by('uploaded_at').first()
            if next_oldest:
                # Promote this reference to be the new original
                next_oldest.is_duplicate = False
                next_oldest.save(update_fields=['is_duplicate'])

        # Decrement reference count
        should_delete = file_instance.decrement_reference_count()

        if should_delete:
            # Reference count is 0, physically delete the file
            file_instance.delete()
            return Response(
                {
                    'message': f'File deleted successfully (last reference removed).',
                    'deleted_reference_id': str(reference_id),
                    'uploaded_by': uploaded_by,
                    'uploaded_filename': uploaded_filename,
                    'physical_file_deleted': True
                },
                status=status.HTTP_200_OK
            )
        else:
            # Still has references
            remaining_refs = file_instance.references.count()
            return Response(
                {
                    'message': f'File deleted successfully.',
                    'deleted_reference_id': str(reference_id),
                    'uploaded_by': uploaded_by,
                    'uploaded_filename': uploaded_filename,
                    'reference_count': file_instance.reference_count,
                    'remaining_references': remaining_refs,
                    'physical_file_deleted': False
                },
                status=status.HTTP_200_OK
            )
