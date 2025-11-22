import React, { useState } from 'react';
import { fileService } from '../services/fileService';
import { FileReference } from '../types/file';
import {
  DocumentIcon,
  TrashIcon,
  ArrowDownTrayIcon,
  CheckCircleIcon,
  DocumentDuplicateIcon,
  SparklesIcon,
  Squares2X2Icon,
  ListBulletIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileGroupView } from './FileGroupView';
import SearchBar from './SearchBar';
import FilterPanel, { FileFilters } from './FilterPanel';

// Duplicate Indicator Component
interface DuplicateIndicatorProps {
  isDuplicate: boolean;
  spaceSaved: number;
  totalUploads: number;
}

const DuplicateIndicator: React.FC<DuplicateIndicatorProps> = ({
  isDuplicate,
  spaceSaved,
  totalUploads
}) => {
  if (!isDuplicate) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
        <SparklesIcon className="h-3 w-3 mr-1" />
        Original
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
        <CheckCircleIcon className="h-3 w-3 mr-1" />
        Deduplicated
      </span>
      {totalUploads > 1 && (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
          <DocumentDuplicateIcon className="h-3 w-3 mr-1" />
          {totalUploads}x
        </span>
      )}
    </div>
  );
};

export const FileList: React.FC = () => {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'list' | 'group'>('list');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

  // Filter state
  const [filters, setFilters] = useState<FileFilters>({
    search: '',
    fileType: '',
    minSize: '',
    maxSize: '',
    dateFrom: '',
    dateTo: '',
    duplicateStatus: 'all',
  });

  // Query for fetching available file types
  const { data: fileTypes = [] } = useQuery({
    queryKey: ['fileTypes'],
    queryFn: () => fileService.getFileTypes(),
  });

  // Query for fetching file references with filters
  const { data: fileReferencesData, isLoading, error } = useQuery({
    queryKey: ['fileReferences', filters],
    queryFn: () => fileService.getFileReferences({
      search: filters.search || undefined,
      file_type: filters.fileType || undefined,
      min_size: filters.minSize || undefined,
      max_size: filters.maxSize || undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      duplicate_status: filters.duplicateStatus !== 'all' ? filters.duplicateStatus : undefined,
    }),
  });

  // Handle both paginated and non-paginated responses
  const fileReferences = Array.isArray(fileReferencesData)
    ? fileReferencesData
    : fileReferencesData?.results || [];

  // Mutation for deleting file references
  const deleteMutation = useMutation({
    mutationFn: fileService.deleteFileReference,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fileReferences'] });
      queryClient.invalidateQueries({ queryKey: ['storageStats'] });
    },
  });

  // Mutation for downloading files
  const downloadMutation = useMutation({
    mutationFn: ({ fileUrl, filename }: { fileUrl: string; filename: string }) =>
      fileService.downloadFile(fileUrl, filename),
  });

  const handleDelete = async (id: string) => {
    try {
      await deleteMutation.mutateAsync(id);
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const handleDownload = async (fileUrl: string, filename: string) => {
    try {
      await downloadMutation.mutateAsync({ fileUrl, filename });
    } catch (err) {
      console.error('Download error:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-4 bg-gray-200 rounded w-1/4"></div>
          <div className="space-y-3">
            <div className="h-8 bg-gray-200 rounded"></div>
            <div className="h-8 bg-gray-200 rounded"></div>
            <div className="h-8 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border-l-4 border-red-400 p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg
                className="h-5 w-5 text-red-400"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <div className="ml-3">
              <p className="text-sm text-red-700">Failed to load files. Please try again.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Count active filters
  const getActiveFilterCount = () => {
    let count = 0;
    if (filters.search) count++;
    if (filters.fileType) count++;
    if (filters.minSize || filters.maxSize) count++;
    if (filters.dateFrom || filters.dateTo) count++;
    if (filters.duplicateStatus !== 'all') count++;
    return count;
  };

  const hasActiveFilters = getActiveFilterCount() > 0;

  // Clear all filters
  const handleClearAllFilters = () => {
    setFilters({
      search: '',
      fileType: '',
      minSize: '',
      maxSize: '',
      dateFrom: '',
      dateTo: '',
      duplicateStatus: 'all',
    });
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-gray-900">My Uploaded Files</h2>

        <div className="flex items-center gap-3">
          {/* View Mode Toggle */}
          <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <ListBulletIcon className="h-4 w-4" />
              List
            </button>
            <button
              onClick={() => setViewMode('group')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                viewMode === 'group'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Squares2X2Icon className="h-4 w-4" />
              Group
            </button>
          </div>
        </div>
      </div>

      {/* Search and Filter Bar */}
      <div className="mb-4 space-y-3">
        <div className="flex gap-3">
          <div className="flex-1">
            <SearchBar
              value={filters.search}
              onChange={(value) => setFilters({ ...filters, search: value })}
              placeholder="Search files by name..."
            />
          </div>
          <FilterPanel
            filters={filters}
            onFiltersChange={setFilters}
            availableFileTypes={fileTypes}
            isOpen={isFilterPanelOpen}
            onToggle={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
          />
        </div>

        {/* Active Filters Summary */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-gray-600">Active filters:</span>
            {filters.search && (
              <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-100 text-blue-800">
                Search: "{filters.search}"
                <button
                  onClick={() => setFilters({ ...filters, search: '' })}
                  className="ml-1 hover:text-blue-900"
                >
                  <XMarkIcon className="h-3 w-3" />
                </button>
              </span>
            )}
            {filters.fileType && (
              <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-100 text-blue-800">
                Type: {filters.fileType}
                <button
                  onClick={() => setFilters({ ...filters, fileType: '' })}
                  className="ml-1 hover:text-blue-900"
                >
                  <XMarkIcon className="h-3 w-3" />
                </button>
              </span>
            )}
            {(filters.minSize || filters.maxSize) && (
              <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-100 text-blue-800">
                Size: {filters.minSize || '0'} - {filters.maxSize || '∞'} bytes
                <button
                  onClick={() => setFilters({ ...filters, minSize: '', maxSize: '' })}
                  className="ml-1 hover:text-blue-900"
                >
                  <XMarkIcon className="h-3 w-3" />
                </button>
              </span>
            )}
            {(filters.dateFrom || filters.dateTo) && (
              <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-100 text-blue-800">
                Date: {filters.dateFrom || 'any'} to {filters.dateTo || 'now'}
                <button
                  onClick={() => setFilters({ ...filters, dateFrom: '', dateTo: '' })}
                  className="ml-1 hover:text-blue-900"
                >
                  <XMarkIcon className="h-3 w-3" />
                </button>
              </span>
            )}
            {filters.duplicateStatus !== 'all' && (
              <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-100 text-blue-800">
                Status: {filters.duplicateStatus}
                <button
                  onClick={() => setFilters({ ...filters, duplicateStatus: 'all' })}
                  className="ml-1 hover:text-blue-900"
                >
                  <XMarkIcon className="h-3 w-3" />
                </button>
              </span>
            )}
            <button
              onClick={handleClearAllFilters}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {!fileReferences || fileReferences.length === 0 ? (
        <div className="text-center py-12">
          <DocumentIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">
            {hasActiveFilters ? 'No files match your filters' : 'No files'}
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            {hasActiveFilters
              ? 'Try adjusting your search or filter criteria'
              : 'Get started by uploading a file'}
          </p>
          {hasActiveFilters && (
            <button
              onClick={handleClearAllFilters}
              className="mt-3 text-sm text-blue-600 hover:text-blue-800 font-medium"
            >
              Clear all filters
            </button>
          )}
        </div>
      ) : viewMode === 'group' ? (
        <FileGroupView
          files={fileReferences}
          onDownload={handleDownload}
          onDelete={(id: string) => deleteMutation.mutate(id)}
        />
      ) : (
        <div className="mt-6 flow-root">
          <ul className="-my-5 divide-y divide-gray-200">
            {fileReferences.map((fileRef: FileReference) => (
              <li
                key={fileRef.id}
                className={`py-4 px-3 rounded-lg transition-colors ${
                  fileRef.is_duplicate
                    ? 'bg-green-50 hover:bg-green-100'
                    : 'bg-blue-50 hover:bg-blue-100'
                }`}
              >
                <div className="flex items-center space-x-4">
                  <div className="flex-shrink-0 relative">
                    <DocumentIcon className={`h-8 w-8 ${
                      fileRef.is_duplicate ? 'text-green-500' : 'text-blue-500'
                    }`} />
                    {fileRef.is_duplicate && (
                      <div className="absolute -top-1 -right-1 h-4 w-4 bg-green-500 rounded-full flex items-center justify-center">
                        <CheckCircleIcon className="h-3 w-3 text-white" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    {/* Filename with Duplicate Indicator */}
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {fileRef.uploaded_filename}
                      </p>
                      <DuplicateIndicator
                        isDuplicate={fileRef.is_duplicate}
                        spaceSaved={fileRef.space_saved}
                        totalUploads={fileRef.total_uploads}
                      />
                    </div>

                    {/* File Type and Size */}
                    <p className="text-sm text-gray-500">
                      {fileRef.file_type} • {(fileRef.size / 1024).toFixed(2)} KB
                    </p>

                    {/* Upload Info */}
                    <p className="text-sm text-gray-500">
                      Uploaded {new Date(fileRef.uploaded_at).toLocaleString()}
                      {fileRef.uploaded_by && ` by ${fileRef.uploaded_by}`}
                    </p>

                    {/* Deduplication Savings Info */}
                    {fileRef.is_duplicate && fileRef.space_saved > 0 && (
                      <div className="mt-2 flex items-center gap-4">
                        <div className="inline-flex items-center px-2 py-1 rounded-md bg-green-50 border border-green-200">
                          <svg className="h-4 w-4 text-green-600 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          <span className="text-xs font-medium text-green-700">
                            Saved {(fileRef.space_saved / 1024).toFixed(2)} KB
                          </span>
                        </div>
                        {fileRef.total_uploads > 1 && (
                          <span className="text-xs text-gray-600">
                            • {fileRef.total_uploads} total uploads
                          </span>
                        )}
                      </div>
                    )}

                    {/* Original Upload Info */}
                    {!fileRef.is_duplicate && (
                      <div className="mt-2">
                        <span className="text-xs text-blue-600 font-medium">
                          ⭐ First upload of this file
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => handleDownload(fileRef.file_url, fileRef.uploaded_filename)}
                      disabled={downloadMutation.isPending}
                      className="inline-flex items-center px-3 py-2 border border-transparent shadow-sm text-sm leading-4 font-medium rounded-md text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                    >
                      <ArrowDownTrayIcon className="h-4 w-4 mr-1" />
                      Download
                    </button>
                    <button
                      onClick={() => handleDelete(fileRef.id)}
                      disabled={deleteMutation.isPending}
                      className="inline-flex items-center px-3 py-2 border border-transparent shadow-sm text-sm leading-4 font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                    >
                      <TrashIcon className="h-4 w-4 mr-1" />
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};