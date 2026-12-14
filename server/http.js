import {reportOperationalFailure} from './operation-report.js';
export class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}

export function previewOnly() {
  if (process.env.VERCEL_ENV !== 'preview') throw new HttpError(404, 'not-found');
}

export function body(req, allowed, maxBytes = 4096) {
  let value = req.body;
  if (typeof value === 'string') {
    if (Buffer.byteLength(value) > maxBytes) throw new HttpError(413, 'body-too-large');
    try { value = JSON.parse(value); } catch { throw new HttpError(400, 'invalid-body'); }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || Buffer.byteLength(JSON.stringify(value)) > maxBytes) throw new HttpError(400, 'invalid-body');
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new HttpError(400, 'unexpected-field');
  return value;
}

export function endpoint(methods, action) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      previewOnly();
      if (!methods.includes(req.method)) { res.setHeader('Allow', methods.join(', ')); throw new HttpError(405, 'method-not-allowed'); }
      return res.status(200).json(await action(req));
    } catch (error) {
      if (!(error instanceof HttpError)) console.error('TPX request failed:', /^[a-z-]+(?::[0-9]{3})?$/.test(error.message) ? error.message : 'upstream');
      if(error instanceof HttpError&&error.status===429&&Number.isSafeInteger(error.retryAfter))res.setHeader('Retry-After',String(error.retryAfter));
      reportOperationalFailure(req,error);
      return res.status(error instanceof HttpError ? error.status : 503).json({error:error instanceof HttpError ? error.message : 'service-unavailable'});
    }
  };
}
