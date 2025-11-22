import axios from 'axios';
import { FileReference } from '../types/file';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000/api';

export interface FileFilterParams {
  search?: string;
  file_type?: string;
  min_size?: string;
  max_size?: string;
  date_from?: string;
  date_to?: string;
  duplicate_status?: string;
  user?: string;
  page?: number;
  page_size?: number;
}

export const fileService = {
  /**
   * Upload a file - creates a FileReference
   * Uses /api/files/ endpoint which handles deduplication internally
   */
  async uploadFile(file: File, uploadedBy: string = 'user@abnormal.com'): Promise<FileReference> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('uploaded_by', uploadedBy);

    const response = await axios.post(`${API_URL}/files/`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    // The response includes reference_id which is the FileReference ID
    // Map the response to FileReference format
    return {
      id: response.data.reference_id,
      uploaded_filename: response.data.original_filename,
      uploaded_by: uploadedBy,
      uploaded_at: response.data.uploaded_at,
      file_url: response.data.file,
      file_type: response.data.file_type,
      size: response.data.size,
      file_hash: response.data.file_hash,
      is_duplicate: response.data.is_duplicate,
      space_saved: response.data.space_saved_by_dedup || 0,
      total_uploads: response.data.duplicate_count || 1,
    };
  },

  /**
   * Get user's file references (their uploads) with optional filters
   * Uses /api/file-references/ endpoint
   *
   * @param filters - Optional filter parameters for search and filtering
   * @returns Promise with array of FileReferences or paginated response
   */
  async getFileReferences(filters?: FileFilterParams): Promise<any> {
    // Build query parameters, excluding empty values
    const params: any = {};

    if (filters) {
      if (filters.search) params.search = filters.search;
      if (filters.file_type) params.file_type = filters.file_type;
      if (filters.min_size) params.min_size = filters.min_size;
      if (filters.max_size) params.max_size = filters.max_size;
      if (filters.date_from) params.date_from = filters.date_from;
      if (filters.date_to) params.date_to = filters.date_to;
      if (filters.duplicate_status) params.duplicate_status = filters.duplicate_status;
      if (filters.user) params.user = filters.user;
      if (filters.page) params.page = filters.page;
      if (filters.page_size) params.page_size = filters.page_size;
    }

    const response = await axios.get(`${API_URL}/file-references/`, { params });

    // Check if response is paginated
    if (response.data.results) {
      return response.data; // Return full paginated response
    }

    return response.data; // Return array directly
  },

  /**
   * Get available file types for filtering
   * Uses /api/file-references/file-types/ endpoint
   */
  async getFileTypes(): Promise<string[]> {
    const response = await axios.get(`${API_URL}/file-references/file-types/`);
    return response.data.file_types || [];
  },

  /**
   * Delete a file reference (user's upload)
   * Uses /api/file-references/{id}/ endpoint
   * This deletes the FileReference and handles physical file deletion internally
   */
  async deleteFileReference(id: string): Promise<void> {
    await axios.delete(`${API_URL}/file-references/${id}/`);
  },

  /**
   * Download a file from the given URL
   */
  async downloadFile(fileUrl: string, filename: string): Promise<void> {
    try {
      const response = await axios.get(fileUrl, {
        responseType: 'blob',
      });

      // Create a blob URL and trigger download
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download error:', error);
      throw new Error('Failed to download file');
    }
  },
};