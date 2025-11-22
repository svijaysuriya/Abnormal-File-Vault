import React, { useMemo, useState } from 'react';
import {
  DocumentDuplicateIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  SparklesIcon,
  CheckCircleIcon,
  ArrowDownTrayIcon,
  TrashIcon
} from '@heroicons/react/24/outline';
import { FileReference } from '../types/file';

interface FileGroup {
  file_hash: string;
  files: FileReference[];
  totalSize: number;
  spaceSaved: number;
  uploadCount: number;
}

interface FileGroupViewProps {
  files: FileReference[];
  onDownload: (fileUrl: string, filename: string) => void;
  onDelete: (id: string) => void;
}

const FileGroupView: React.FC<FileGroupViewProps> = ({ files, onDownload, onDelete }) => {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  // Group files by hash
  const fileGroups = useMemo(() => {
    const groups = new Map<string, FileGroup>();

    files.forEach((file) => {
      const hash = file.file_hash;
      if (!groups.has(hash)) {
        groups.set(hash, {
          file_hash: hash,
          files: [],
          totalSize: file.size,
          spaceSaved: 0,
          uploadCount: 0
        });
      }

      const group = groups.get(hash)!;
      group.files.push(file);
      group.uploadCount = file.total_uploads;
      
      // Calculate space saved (sum of all duplicate uploads)
      if (file.is_duplicate) {
        group.spaceSaved += file.space_saved;
      }
    });

    // Sort files within each group by upload time
    groups.forEach((group) => {
      group.files.sort((a, b) => 
        new Date(a.uploaded_at).getTime() - new Date(b.uploaded_at).getTime()
      );
    });

    // Convert to array and sort by upload count (most duplicates first)
    return Array.from(groups.values()).sort((a, b) => b.uploadCount - a.uploadCount);
  }, [files]);

  const toggleGroup = (hash: string) => {
    setExpandedGroups((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(hash)) {
        newSet.delete(hash);
      } else {
        newSet.add(hash);
      }
      return newSet;
    });
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  return (
    <div className="space-y-4">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="text-sm font-medium text-blue-900 mb-2">
          📊 File Groups Overview
        </h3>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-blue-600">Total Groups</p>
            <p className="text-2xl font-bold text-blue-900">{fileGroups.length}</p>
          </div>
          <div>
            <p className="text-blue-600">Files with Duplicates</p>
            <p className="text-2xl font-bold text-blue-900">
              {fileGroups.filter(g => g.uploadCount > 1).length}
            </p>
          </div>
          <div>
            <p className="text-blue-600">Total Space Saved</p>
            <p className="text-2xl font-bold text-blue-900">
              {formatFileSize(fileGroups.reduce((sum, g) => sum + g.spaceSaved, 0))}
            </p>
          </div>
        </div>
      </div>

      {fileGroups.map((group) => {
        const isExpanded = expandedGroups.has(group.file_hash);
        const isDuplicateGroup = group.uploadCount > 1;
        const firstFile = group.files[0];

        return (
          <div
            key={group.file_hash}
            className={`border rounded-lg overflow-hidden ${
              isDuplicateGroup ? 'border-green-300 bg-green-50' : 'border-gray-200 bg-white'
            }`}
          >
            {/* Group Header */}
            <button
              onClick={() => toggleGroup(group.file_hash)}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-opacity-80 transition-colors"
            >
              <div className="flex items-center gap-3">
                {isExpanded ? (
                  <ChevronDownIcon className="h-5 w-5 text-gray-500" />
                ) : (
                  <ChevronRightIcon className="h-5 w-5 text-gray-500" />
                )}

                <div className="flex items-center gap-2">
                  {isDuplicateGroup ? (
                    <DocumentDuplicateIcon className="h-6 w-6 text-green-600" />
                  ) : (
                    <SparklesIcon className="h-6 w-6 text-blue-600" />
                  )}
                  
                  <div className="text-left">
                    <p className="font-medium text-gray-900">
                      {firstFile.uploaded_filename}
                    </p>
                    <p className="text-sm text-gray-500">
                      {firstFile.file_type} • {formatFileSize(group.totalSize)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {isDuplicateGroup && (
                  <div className="text-right">
                    <p className="text-sm font-medium text-green-700">
                      {group.uploadCount} uploads
                    </p>
                    <p className="text-xs text-green-600">
                      💾 Saved {formatFileSize(group.spaceSaved)}
                    </p>
                  </div>
                )}
                
                {!isDuplicateGroup && (
                  <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-800">
                    <SparklesIcon className="h-3 w-3 mr-1" />
                    Single Upload
                  </span>
                )}
              </div>
            </button>

            {/* Expanded File List */}
            {isExpanded && (
              <div className="border-t border-gray-200 bg-white">
                {group.files.map((file, index) => (
                  <div
                    key={file.id}
                    className="px-4 py-3 border-b last:border-b-0 border-gray-100 hover:bg-gray-50"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 flex-1">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-100 text-gray-600 text-sm font-medium">
                          {index + 1}
                        </div>

                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="text-sm font-medium text-gray-900">
                              {file.uploaded_filename}
                            </p>
                            {!file.is_duplicate ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                <SparklesIcon className="h-3 w-3 mr-1" />
                                Original
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                                <CheckCircleIcon className="h-3 w-3 mr-1" />
                                Duplicate
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span>Uploaded by: {file.uploaded_by}</span>
                            <span>•</span>
                            <span>{formatDate(file.uploaded_at)}</span>
                            {file.is_duplicate && file.space_saved > 0 && (
                              <>
                                <span>•</span>
                                <span className="text-green-600 font-medium">
                                  💾 Saved {formatFileSize(file.space_saved)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onDownload(file.file_url, file.uploaded_filename)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Download"
                        >
                          <ArrowDownTrayIcon className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => onDelete(file.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Delete"
                        >
                          <TrashIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default FileGroupView;

