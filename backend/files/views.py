from django.shortcuts import render
from django.db.models import Q
from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from .models import File, FileReference, calculate_file_hash
from .serializers import (
    FileSerializer,
    FileReferenceSerializer,
    FileReferenceListSerializer,
    StorageStatsSerializer
)

# Create your views here.

class FileReferencePagination(PageNumberPagination):
    """
    Pagination class for FileReference list views.
    Allows clients to control page size within reasonable limits.
    """
    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 200

class FileViewSet(viewsets.ModelViewSet):
    queryset = File.objects.all()
    serializer_class = FileSerializer
    pagination_class = FileReferencePagination

    def get_queryset(self):
        """
        Enhanced queryset with search and filtering for File model.

        Query Parameters:
        - search: Search by filename (case-insensitive, partial match)
        - file_type: Filter by file type (MIME type)
        - min_size: Minimum file size in bytes
        - max_size: Maximum file size in bytes
        - date_from: Filter files uploaded from this date
        - date_to: Filter files uploaded until this date
        """
        queryset = File.objects.all()

        # Search by filename
        search = self.request.query_params.get('search', None)
        if search:
            queryset = queryset.filter(original_filename__icontains=search)

        # Filter by file type
        file_type = self.request.query_params.get('file_type', None)
        if file_type:
            queryset = queryset.filter(file_type__icontains=file_type)

        # Filter by size range
        min_size = self.request.query_params.get('min_size', None)
        max_size = self.request.query_params.get('max_size', None)

        if min_size:
            try:
                queryset = queryset.filter(size__gte=int(min_size))
            except ValueError:
                pass

        if max_size:
            try:
                queryset = queryset.filter(size__lte=int(max_size))
            except ValueError:
                pass

        # Filter by upload date range
        date_from = self.request.query_params.get('date_from', None)
        date_to = self.request.query_params.get('date_to', None)

        if date_from:
            try:
                queryset = queryset.filter(uploaded_at__gte=date_from)
            except Exception:
                pass

        if date_to:
            try:
                from django.utils import timezone
                from datetime import datetime, timedelta
                date_to_obj = datetime.fromisoformat(date_to.replace('Z', '+00:00'))
                date_to_end = date_to_obj + timedelta(days=1)
                queryset = queryset.filter(uploaded_at__lt=date_to_end)
            except Exception:
                pass

        return queryset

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
    - Search and filter files

    The deduplication logic is handled internally and transparently.

    Query Parameters:
    - search: Search by filename (case-insensitive, partial match)
    - file_type: Filter by file type (MIME type, case-insensitive, partial match)
    - min_size: Minimum file size in bytes
    - max_size: Maximum file size in bytes
    - date_from: Filter files uploaded from this date (ISO format: YYYY-MM-DD)
    - date_to: Filter files uploaded until this date (ISO format: YYYY-MM-DD)
    - user / uploaded_by: Filter by user who uploaded
    - duplicate_status: Filter by duplicate status ('all', 'duplicates', 'originals')
    - page: Page number for pagination
    - page_size: Number of items per page (default: 50, max: 200)
    """
    queryset = FileReference.objects.all()
    serializer_class = FileReferenceSerializer
    pagination_class = FileReferencePagination

    def get_serializer_class(self):
        """
        Use different serializers for list vs detail views.
        """
        if self.action == 'list':
            return FileReferenceListSerializer
        return FileReferenceSerializer

    def get_queryset(self):
        """
        Enhanced queryset with comprehensive search and filtering capabilities.

        Supports:
        - Filename search (searches both uploaded_filename and original_filename)
        - File type filtering
        - Size range filtering
        - Date range filtering
        - User filtering
        - Duplicate status filtering
        """
        # Use select_related to avoid N+1 queries
        queryset = FileReference.objects.select_related('file').all()

        # Search by filename (case-insensitive, partial match)
        search = self.request.query_params.get('search', None)
        if search:
            queryset = queryset.filter(
                Q(uploaded_filename__icontains=search) |
                Q(file__original_filename__icontains=search)
            )

        # Filter by file type (MIME type)
        file_type = self.request.query_params.get('file_type', None)
        if file_type:
            queryset = queryset.filter(file__file_type__icontains=file_type)

        # Filter by size range
        min_size = self.request.query_params.get('min_size', None)
        max_size = self.request.query_params.get('max_size', None)

        if min_size:
            try:
                queryset = queryset.filter(file__size__gte=int(min_size))
            except ValueError:
                pass  # Ignore invalid min_size

        if max_size:
            try:
                queryset = queryset.filter(file__size__lte=int(max_size))
            except ValueError:
                pass  # Ignore invalid max_size

        # Filter by upload date range
        date_from = self.request.query_params.get('date_from', None)
        date_to = self.request.query_params.get('date_to', None)

        if date_from:
            try:
                queryset = queryset.filter(uploaded_at__gte=date_from)
            except Exception:
                pass  # Ignore invalid date format

        if date_to:
            try:
                # Add one day to include the entire end date
                from django.utils import timezone
                from datetime import datetime, timedelta
                date_to_obj = datetime.fromisoformat(date_to.replace('Z', '+00:00'))
                date_to_end = date_to_obj + timedelta(days=1)
                queryset = queryset.filter(uploaded_at__lt=date_to_end)
            except Exception:
                pass  # Ignore invalid date format

        # Filter by user
        user = self.request.query_params.get('user', None) or self.request.query_params.get('uploaded_by', None)
        if user:
            queryset = queryset.filter(uploaded_by=user)

        # Filter by duplicate status
        duplicate_status = self.request.query_params.get('duplicate_status', None)
        if duplicate_status == 'duplicates':
            queryset = queryset.filter(is_duplicate=True)
        elif duplicate_status == 'originals':
            queryset = queryset.filter(is_duplicate=False)
        # 'all' or None means no filtering

        return queryset

    @action(detail=False, methods=['get'], url_path='file-types')
    def file_types(self, request):
        """
        Get list of unique file types (MIME types) available in the system.

        GET /api/file-references/file-types/

        Returns a sorted list of unique file types that can be used for filtering.
        Useful for populating filter dropdowns in the UI.
        """
        # Get unique file types from File model
        file_types = File.objects.values_list('file_type', flat=True).distinct().order_by('file_type')

        # Filter out empty/null values
        file_types = [ft for ft in file_types if ft]

        return Response({
            'file_types': file_types,
            'count': len(file_types)
        }, status=status.HTTP_200_OK)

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
