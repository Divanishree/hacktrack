import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../firebase/config';
import { ALLOWED_REFLECTION_EXTENSIONS, MAX_ATTACHMENT_SIZE_BYTES } from '../utils/constants';

export interface CloudinarySignaturePayload {
  cloudName: string;
  apiKey: string;
  signature: string;
  timestamp: number;
  folder: string;
  publicId: string;
  resourceType: 'image' | 'raw';
}

export interface CloudinaryUploadResult {
  cloudinaryPublicId: string;
  secureUrl: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  resourceType: 'image' | 'raw' | 'video' | 'auto';
}

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '';
const SIGN_ENDPOINT = import.meta.env.VITE_CLOUDINARY_SIGN_ENDPOINT || '/api/cloudinary-sign';

function isPlaceholder(val: string | undefined): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  return !trimmed || trimmed.startsWith('YOUR_') || trimmed.includes('your_');
}

export const isCloudinaryConfigured: boolean = !isPlaceholder(CLOUD_NAME);

export function validateReflectionFile(file: File): string | null {
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  if (!ALLOWED_REFLECTION_EXTENSIONS.includes(ext)) {
    return `File type ".${ext || 'unknown'}" is not allowed. Supported: JPG, JPEG, PNG, WEBP, GIF, PDF, TXT, MD, CSV, JSON, DOC, DOCX, PPTX, ZIP.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" appears to be empty.`;
  }
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB maximum file size.`;
  }
  return null;
}

/**
 * Fetches an authenticated, short-lived upload signature from the secure backend.
 * API secrets NEVER touch frontend code.
 */
async function requestUploadSignature(
  reflectionId: string,
  file: File
): Promise<CloudinarySignaturePayload> {
  const useCloudFn = import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true';

  if (useCloudFn && functions) {
    const callable = httpsCallable<
      { reflectionId: string; fileName: string; fileSize: number; mimeType: string },
      CloudinarySignaturePayload
    >(functions, 'getCloudinaryUploadSignature');
    const res = await callable({
      reflectionId,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type,
    });
    return res.data;
  }

  const fbUser = auth?.currentUser;
  if (!fbUser) {
    throw new Error('You must be signed in with Firebase Authentication to upload files.');
  }

  const idToken = await fbUser.getIdToken();
  const resp = await fetch(SIGN_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      reflectionId,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type,
    }),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    let msg = 'Unable to obtain upload signature from backend.';
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      if (resp.status === 404) {
        msg =
          'Cloudinary signature endpoint (/api/cloudinary-sign) is not deployed yet. Add your Cloudinary keys in Vercel Environment Variables and redeploy.';
      }
    }
    throw new Error(msg);
  }

  return (await resp.json()) as CloudinarySignaturePayload;
}

/**
 * Uploads a single validated file directly to Cloudinary using a server-issued signature.
 * Reports real byte-level upload progress (0–100%).
 */
export async function uploadReflectionFileToCloudinary(
  file: File,
  reflectionId: string,
  onProgress?: (pct: number) => void
): Promise<CloudinaryUploadResult> {
  const validationError = validateReflectionFile(file);
  if (validationError) throw new Error(validationError);

  if (!isCloudinaryConfigured) {
    throw new Error(
      'Cloudinary is not configured yet. Set VITE_CLOUDINARY_CLOUD_NAME (and backend CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET) in your environment variables.'
    );
  }

  const sig = await requestUploadSignature(reflectionId, file);
  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloudName)}/${sig.resourceType}/upload`;

  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', sig.apiKey);
  formData.append('timestamp', String(sig.timestamp));
  formData.append('signature', sig.signature);
  formData.append('folder', sig.folder);
  formData.append('public_id', sig.publicId);

  const response = await new Promise<{
    public_id: string;
    secure_url: string;
    resource_type: 'image' | 'raw' | 'video' | 'auto';
    bytes: number;
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          reject(new Error('Invalid JSON response from Cloudinary.'));
        }
      } else {
        let errMsg = `Cloudinary upload failed (${xhr.status}).`;
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: { message?: string } };
          if (parsed.error?.message) errMsg = parsed.error.message;
        } catch {
          // keep default message
        }
        reject(new Error(errMsg));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading to Cloudinary.'));
    xhr.send(formData);
  });

  onProgress?.(100);

  return {
    cloudinaryPublicId: response.public_id,
    secureUrl: response.secure_url,
    originalFileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    fileSize: response.bytes || file.size,
    resourceType: response.resource_type || sig.resourceType,
  };
}
