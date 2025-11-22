import React from 'react';
import {
  ChartBarIcon,
  DocumentDuplicateIcon,
  CloudArrowUpIcon,
  CircleStackIcon,
  SparklesIcon,
  ArrowPathIcon
} from '@heroicons/react/24/outline';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';

interface StorageStatsData {
  total_files: number;
  total_references: number;
  duplicate_references: number;
  total_size_without_dedup: number;
  total_size_with_dedup: number;
  space_saved: number;
  space_saved_kb: number;
  space_saved_mb: number;
  savings_percentage: number;
}

const StorageStats: React.FC = () => {
  const queryClient = useQueryClient();
  const { data: stats, isLoading, error, isFetching } = useQuery<StorageStatsData>({
    queryKey: ['storageStats'],
    queryFn: async () => {
      const response = await axios.get('http://localhost:8000/api/files/storage-stats/');
      return response.data;
    },
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['storageStats'] });
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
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
              <p className="text-sm text-red-700">Failed to load storage statistics.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const statCards = [
    {
      title: 'Total Files',
      value: stats.total_files.toString(),
      subtitle: 'Unique files stored',
      icon: CircleStackIcon,
      color: 'blue',
      bgColor: 'bg-blue-50',
      iconColor: 'text-blue-600',
      borderColor: 'border-blue-200'
    },
    {
      title: 'Total Uploads',
      value: stats.total_references.toString(),
      subtitle: `${stats.duplicate_references} duplicates`,
      icon: CloudArrowUpIcon,
      color: 'purple',
      bgColor: 'bg-purple-50',
      iconColor: 'text-purple-600',
      borderColor: 'border-purple-200'
    },
    {
      title: 'Space Saved',
      value: formatBytes(stats.space_saved),
      subtitle: `${stats.savings_percentage.toFixed(1)}% reduction`,
      icon: SparklesIcon,
      color: 'green',
      bgColor: 'bg-green-50',
      iconColor: 'text-green-600',
      borderColor: 'border-green-200'
    },
    {
      title: 'Deduplication Rate',
      value: `${stats.savings_percentage.toFixed(1)}%`,
      subtitle: 'Storage efficiency',
      icon: ChartBarIcon,
      color: 'yellow',
      bgColor: 'bg-yellow-50',
      iconColor: 'text-yellow-600',
      borderColor: 'border-yellow-200'
    }
  ];

  return (
    <div className="bg-white rounded-lg shadow animate-fade-in">
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Storage Statistics</h2>
            <p className="mt-1 text-sm text-gray-500">
              Real-time deduplication metrics and storage optimization
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRefresh}
              disabled={isFetching}
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all disabled:opacity-50"
              title="Refresh statistics"
            >
              <ArrowPathIcon className={`h-5 w-5 ${isFetching ? 'animate-spin' : ''}`} />
            </button>
            <DocumentDuplicateIcon className="h-8 w-8 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="p-6">
        {/* Stat Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {statCards.map((card) => (
            <div
              key={card.title}
              className={`${card.bgColor} border ${card.borderColor} rounded-lg p-4 transition-all hover:shadow-md`}
            >
              <div className="flex items-center justify-between mb-2">
                <card.icon className={`h-6 w-6 ${card.iconColor}`} />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">{card.title}</p>
                <p className={`text-2xl font-bold ${card.iconColor} mt-1`}>
                  {card.value}
                </p>
                <p className="text-xs text-gray-500 mt-1">{card.subtitle}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Detailed Breakdown */}
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center">
            <ChartBarIcon className="h-4 w-4 mr-2" />
            Storage Breakdown
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Storage without deduplication:</span>
              <span className="text-sm font-medium text-gray-900">
                {formatBytes(stats.total_size_without_dedup)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Storage with deduplication:</span>
              <span className="text-sm font-medium text-gray-900">
                {formatBytes(stats.total_size_with_dedup)}
              </span>
            </div>
            <div className="border-t border-gray-300 pt-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-green-700">Total Space Saved:</span>
              <span className="text-sm font-bold text-green-700">
                {formatBytes(stats.space_saved)}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
              <span>Storage Efficiency</span>
              <span>{stats.savings_percentage.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2.5">
              <div
                className="bg-gradient-to-r from-green-400 to-green-600 h-2.5 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(stats.savings_percentage, 100)}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Info Message */}
        {stats.duplicate_references > 0 && (
          <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-start">
              <SparklesIcon className="h-5 w-5 text-blue-600 mr-2 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-800">
                <p className="font-medium">Deduplication Active!</p>
                <p className="mt-1">
                  You've uploaded {stats.duplicate_references} duplicate file{stats.duplicate_references !== 1 ? 's' : ''}, 
                  saving {formatBytes(stats.space_saved)} of storage space.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StorageStats;

