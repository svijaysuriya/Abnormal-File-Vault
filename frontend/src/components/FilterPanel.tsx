import React, { useState } from 'react';
import {
  FunnelIcon,
  XMarkIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from '@heroicons/react/24/outline';

export interface FileFilters {
  search: string;
  fileType: string;
  minSize: string;
  maxSize: string;
  dateFrom: string;
  dateTo: string;
  duplicateStatus: 'all' | 'duplicates' | 'originals';
}

interface FilterPanelProps {
  filters: FileFilters;
  onFiltersChange: (filters: FileFilters) => void;
  availableFileTypes: string[];
  isOpen: boolean;
  onToggle: () => void;
}

/**
 * FilterPanel component for comprehensive file filtering.
 * 
 * Features:
 * - File type filtering
 * - Size range filtering with presets
 * - Date range filtering with presets
 * - Duplicate status filtering
 * - Clear all filters
 * - Collapsible sections
 */
const FilterPanel: React.FC<FilterPanelProps> = ({
  filters,
  onFiltersChange,
  availableFileTypes,
  isOpen,
  onToggle,
}) => {
  const [expandedSections, setExpandedSections] = useState({
    fileType: true,
    size: true,
    date: true,
    status: true,
  });

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const handleFilterChange = (key: keyof FileFilters, value: string) => {
    onFiltersChange({
      ...filters,
      [key]: value,
    });
  };

  const handleClearAll = () => {
    onFiltersChange({
      search: '',
      fileType: '',
      minSize: '',
      maxSize: '',
      dateFrom: '',
      dateTo: '',
      duplicateStatus: 'all',
    });
  };

  const hasActiveFilters = () => {
    return (
      filters.fileType !== '' ||
      filters.minSize !== '' ||
      filters.maxSize !== '' ||
      filters.dateFrom !== '' ||
      filters.dateTo !== '' ||
      filters.duplicateStatus !== 'all'
    );
  };

  const getActiveFilterCount = () => {
    let count = 0;
    if (filters.fileType) count++;
    if (filters.minSize || filters.maxSize) count++;
    if (filters.dateFrom || filters.dateTo) count++;
    if (filters.duplicateStatus !== 'all') count++;
    return count;
  };

  // Size presets in bytes
  const setSizePreset = (preset: 'small' | 'medium' | 'large') => {
    switch (preset) {
      case 'small':
        onFiltersChange({ ...filters, minSize: '', maxSize: '1048576' }); // < 1MB
        break;
      case 'medium':
        onFiltersChange({ ...filters, minSize: '1048576', maxSize: '10485760' }); // 1-10MB
        break;
      case 'large':
        onFiltersChange({ ...filters, minSize: '10485760', maxSize: '' }); // > 10MB
        break;
    }
  };

  // Date presets
  const setDatePreset = (preset: 'today' | 'week' | 'month' | 'year') => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let dateFrom = '';

    switch (preset) {
      case 'today':
        dateFrom = today.toISOString().split('T')[0];
        break;
      case 'week':
        const weekAgo = new Date(today);
        weekAgo.setDate(weekAgo.getDate() - 7);
        dateFrom = weekAgo.toISOString().split('T')[0];
        break;
      case 'month':
        const monthAgo = new Date(today);
        monthAgo.setMonth(monthAgo.getMonth() - 1);
        dateFrom = monthAgo.toISOString().split('T')[0];
        break;
      case 'year':
        const yearAgo = new Date(today);
        yearAgo.setFullYear(yearAgo.getFullYear() - 1);
        dateFrom = yearAgo.toISOString().split('T')[0];
        break;
    }

    onFiltersChange({ ...filters, dateFrom, dateTo: '' });
  };

  // Format bytes to readable size
  const formatBytes = (bytes: string) => {
    if (!bytes) return '';
    const num = parseInt(bytes);
    if (num < 1024) return `${num} B`;
    if (num < 1048576) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / 1048576).toFixed(1)} MB`;
  };

  if (!isOpen) {
    return (
      <button
        onClick={onToggle}
        className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-lg bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <FunnelIcon className="h-5 w-5 mr-2" />
        Filters
        {hasActiveFilters() && (
          <span className="ml-2 inline-flex items-center justify-center px-2 py-0.5 text-xs font-bold leading-none text-white bg-blue-600 rounded-full">
            {getActiveFilterCount()}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-200">
        <div className="flex items-center">
          <FunnelIcon className="h-5 w-5 text-gray-500 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900">Filters</h3>
          {hasActiveFilters() && (
            <span className="ml-2 inline-flex items-center justify-center px-2 py-0.5 text-xs font-bold leading-none text-white bg-blue-600 rounded-full">
              {getActiveFilterCount()}
            </span>
          )}
        </div>
        <div className="flex items-center space-x-2">
          {hasActiveFilters() && (
            <button
              onClick={handleClearAll}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium"
            >
              Clear All
            </button>
          )}
          <button
            onClick={onToggle}
            className="text-gray-400 hover:text-gray-600 focus:outline-none"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* File Type Filter */}
      <div className="space-y-2">
        <button
          onClick={() => toggleSection('fileType')}
          className="flex items-center justify-between w-full text-left"
        >
          <span className="text-sm font-medium text-gray-700">File Type</span>
          {expandedSections.fileType ? (
            <ChevronUpIcon className="h-4 w-4 text-gray-500" />
          ) : (
            <ChevronDownIcon className="h-4 w-4 text-gray-500" />
          )}
        </button>
        {expandedSections.fileType && (
          <select
            value={filters.fileType}
            onChange={(e) => handleFilterChange('fileType', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Types</option>
            {availableFileTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Size Range Filter */}
      <div className="space-y-2">
        <button
          onClick={() => toggleSection('size')}
          className="flex items-center justify-between w-full text-left"
        >
          <span className="text-sm font-medium text-gray-700">File Size</span>
          {expandedSections.size ? (
            <ChevronUpIcon className="h-4 w-4 text-gray-500" />
          ) : (
            <ChevronDownIcon className="h-4 w-4 text-gray-500" />
          )}
        </button>
        {expandedSections.size && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-600 mb-1">Min Size (bytes)</label>
                <input
                  type="number"
                  value={filters.minSize}
                  onChange={(e) => handleFilterChange('minSize', e.target.value)}
                  placeholder="0"
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {filters.minSize && (
                  <p className="text-xs text-gray-500 mt-0.5">{formatBytes(filters.minSize)}</p>
                )}
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">Max Size (bytes)</label>
                <input
                  type="number"
                  value={filters.maxSize}
                  onChange={(e) => handleFilterChange('maxSize', e.target.value)}
                  placeholder="∞"
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {filters.maxSize && (
                  <p className="text-xs text-gray-500 mt-0.5">{formatBytes(filters.maxSize)}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setSizePreset('small')}
                className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded border border-gray-300"
              >
                &lt; 1MB
              </button>
              <button
                onClick={() => setSizePreset('medium')}
                className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded border border-gray-300"
              >
                1-10MB
              </button>
              <button
                onClick={() => setSizePreset('large')}
                className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded border border-gray-300"
              >
                &gt; 10MB
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Date Range Filter */}
      <div className="space-y-2">
        <button
          onClick={() => toggleSection('date')}
          className="flex items-center justify-between w-full text-left"
        >
          <span className="text-sm font-medium text-gray-700">Upload Date</span>
          {expandedSections.date ? (
            <ChevronUpIcon className="h-4 w-4 text-gray-500" />
          ) : (
            <ChevronDownIcon className="h-4 w-4 text-gray-500" />
          )}
        </button>
        {expandedSections.date && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-600 mb-1">From</label>
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">To</label>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => handleFilterChange('dateTo', e.target.value)}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setDatePreset('today')}
                className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded border border-gray-300"
              >
                Today
              </button>
              <button
                onClick={() => setDatePreset('week')}
                className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded border border-gray-300"
              >
                Last 7 Days
              </button>
              <button
                onClick={() => setDatePreset('month')}
                className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded border border-gray-300"
              >
                Last 30 Days
              </button>
              <button
                onClick={() => setDatePreset('year')}
                className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded border border-gray-300"
              >
                This Year
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Duplicate Status Filter */}
      <div className="space-y-2">
        <button
          onClick={() => toggleSection('status')}
          className="flex items-center justify-between w-full text-left"
        >
          <span className="text-sm font-medium text-gray-700">Status</span>
          {expandedSections.status ? (
            <ChevronUpIcon className="h-4 w-4 text-gray-500" />
          ) : (
            <ChevronDownIcon className="h-4 w-4 text-gray-500" />
          )}
        </button>
        {expandedSections.status && (
          <div className="space-y-2">
            <label className="flex items-center">
              <input
                type="radio"
                name="duplicateStatus"
                value="all"
                checked={filters.duplicateStatus === 'all'}
                onChange={(e) => handleFilterChange('duplicateStatus', e.target.value)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
              />
              <span className="ml-2 text-sm text-gray-700">All Files</span>
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                name="duplicateStatus"
                value="duplicates"
                checked={filters.duplicateStatus === 'duplicates'}
                onChange={(e) => handleFilterChange('duplicateStatus', e.target.value)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
              />
              <span className="ml-2 text-sm text-gray-700">Duplicates Only</span>
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                name="duplicateStatus"
                value="originals"
                checked={filters.duplicateStatus === 'originals'}
                onChange={(e) => handleFilterChange('duplicateStatus', e.target.value)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
              />
              <span className="ml-2 text-sm text-gray-700">Originals Only</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
};

export default FilterPanel;

