import crypto from 'crypto';

/**
 * HACKTRACK – Secure Cloudinary Upload Signature Endpoint (Vercel Serverless Function)
 * ====================================================================================
 * Keeps CLOUDINARY_API_SECRET strictly on the server — NEVER exposed to browser code.
 *
 * Required Server-Only Environment Variables in Vercel Project Settings:
 *   - CLOUDINARY_CLOUD_NAME
 *   - CLOUDINARY_API_KEY
 *   - CLOUDINARY_API_SECRET
 *   - VITE_FIREBASE_API_KEY (used only to verify caller's Firebase ID token)
 */

const ALLOWED_EXT = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'txt', 'md', 'csv', 'json', 'doc', 'docx', 'pptx', 'zip',
]);
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: {
    reflectionId?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
  };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string } | null> {
  const apiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) return null;

  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) return null;
  const data = (await resp.json()) as {
    users?: { localId?: string; email?: string }[];
  };
  const user = data.users?.[0];
  if (!user?.localId || !user?.email) return null;
  return { uid: user.localId, email: user.email };
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret || cloudName.startsWith('YOUR_')) {
    return res.status(503).json({
      error:
        'Cloudinary server credentials are not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Vercel Project Settings → Environment Variables.',
    });
  }

  // Verify Firebase Authentication Bearer token
  const authHeader = String(req.headers.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return res.status(401).json({ error: 'Missing Firebase Authentication token.' });
  }

  const caller = await verifyFirebaseIdToken(idToken);
  if (!caller) {
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }

  const reflectionId = String(req.body?.reflectionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const fileName = String(req.body?.fileName || '').trim();
  const fileSize = Number(req.body?.fileSize || 0);
  const mimeType = String(req.body?.mimeType || '');

  if (!reflectionId || !fileName) {
    return res.status(400).json({ error: 'reflectionId and fileName are required.' });
  }

  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
  if (!ALLOWED_EXT.has(ext)) {
    return res.status(400).json({ error: `Unsupported file extension ".${ext}".` });
  }

  if (fileSize <= 0 || fileSize > MAX_SIZE_BYTES) {
    return res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
  }

  const isImage = mimeType.startsWith('image/') && ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
  const resourceType: 'image' | 'raw' = isImage ? 'image' : 'raw';

  // Scope uploads strictly by authenticated UID so members can never overwrite another member's files
  const safeBase = fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const folder = `hacktrack/reflections/${caller.uid}/${reflectionId}`;
  const publicId = `${Date.now()}_${safeBase}`;
  const timestamp = Math.floor(Date.now() / 1000);

  // Build canonical Cloudinary SHA-1 signature (alphabetical param order)
  const paramsToSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}`;
  const signature = crypto
    .createHash('sha1')
    .update(`${paramsToSign}${apiSecret}`)
    .digest('hex');

  return res.status(200).json({
    cloudName,
    apiKey,
    signature,
    timestamp,
    folder,
    publicId,
    resourceType,
  });
}
