import {previewAccessToken, checkFirestore} from '../server/gcp-preview.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (process.env.VERCEL_ENV !== 'preview') return res.status(404).end();
  if (req.method !== 'GET') return res.status(405).end();
  // Require an authenticated Vercel deployment protection session at the platform layer.
  // Explicit opt-in prevents exposing a credential exchange on public previews.
  if (process.env.TPX_ENABLE_BACKEND_HEALTH !== 'true') return res.status(404).end();
  try {
    const token = await previewAccessToken();
    await checkFirestore(token);
    return res.status(200).json({ok:true, firestoreRead:true});
  } catch(error) {
    console.error('TPX backend health:', /^[a-z-]+(?::[0-9]{3})?$/.test(error.message) ? error.message : 'unexpected');
    return res.status(503).json({ok:false});
  }
}
