// FileReference represents a user's upload
export interface FileReference {
  id: string;                      // FileReference ID
  uploaded_filename: string;       // User's original filename
  uploaded_by: string;             // User who uploaded
  uploaded_at: string;             // Upload timestamp
  file_url: string;                // URL to download the file
  file_type: string;               // MIME type
  size: number;                    // File size in bytes
  file_hash: string;               // SHA256 hash
  is_duplicate: boolean;           // Whether this was a duplicate upload
  space_saved: number;             // Space saved by deduplication (bytes)
  total_uploads: number;           // Total times this file has been uploaded
}

// Legacy File interface (for backward compatibility)
export interface File {
  id: string;
  original_filename: string;
  file_type: string;
  size: number;
  uploaded_at: string;
  file: string;
}