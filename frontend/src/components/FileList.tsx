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
  ListBulletIcon
} from '@heroicons/react/24/outline';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import FileGroupView from './FileGroupView';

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
  const [filter, setFilter] = useState<'all' | 'duplicates' | 'originals'>('all');

  // Query for fetching file references (user's uploads)
  const { data: fileReferences, isLoading, error } = useQuery({
    queryKey: ['fileReferences'],
    queryFn: () => fileService.getFileReferences(),
  });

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

  // Filter files based on selected filter
  const filteredFiles = fileReferences?.filter((file) => {
    if (filter === 'duplicates') return file.is_duplicate;
    if (filter === 'originals') return !file.is_duplicate;
    return true; // 'all'
  }) || [];

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-gray-900">My Uploaded Files</h2>

        <div className="flex items-center gap-3">
          {/* Filter Dropdown */}
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'all' | 'duplicates' | 'originals')}
            className="px-3 py-1.5 text-sm font-medium border border-gray-300 rounded-lg bg-white text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Files ({fileReferences?.length || 0})</option>
            <option value="duplicates">
              Duplicates Only ({fileReferences?.filter(f => f.is_duplicate).length || 0})
            </option>
            <option value="originals">
              Originals Only ({fileReferences?.filter(f => !f.is_duplicate).length || 0})
            </option>
          </select>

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
              List View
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
              Group View
            </button>
          </div>
        </div>
      </div>

      {!fileReferences || fileReferences.length === 0 ? (
        <div className="text-center py-12">
          <DocumentIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">No files</h3>
          <p className="mt-1 text-sm text-gray-500">
            Get started by uploading a file
          </p>
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="text-center py-12">
          <DocumentIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">No files match the filter</h3>
          <p className="mt-1 text-sm text-gray-500">
            Try selecting a different filter option
          </p>
        </div>
      ) : viewMode === 'group' ? (
        <FileGroupView
          files={filteredFiles}
          onDownload={handleDownload}
          onDelete={(id) => deleteMutation.mutate(id)}
        />
      ) : (
        <div className="mt-6 flow-root">
          <ul className="-my-5 divide-y divide-gray-200">
            {filteredFiles.map((fileRef: FileReference) => (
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