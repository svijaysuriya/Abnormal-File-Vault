import axios from 'axios';
import { FileReference } from '../types/file';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000/api';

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
   * Get user's file references (their uploads)
   * Uses /api/file-references/ endpoint
   */
  async getFileReferences(user?: string): Promise<FileReference[]> {
    const params = user ? { user } : {};
    const response = await axios.get(`${API_URL}/file-references/`, { params });
    return response.data;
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