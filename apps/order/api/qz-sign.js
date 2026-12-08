import crypto from 'node:crypto';

/**
 * Vercel Serverless Function: POST /api/qz-sign (hoặc GET /api/qz-sign?request=...)
 * Ký chuỗi challenge từ QZ Tray bằng RSA-SHA512 sử dụng biến môi trường QZ_PRIVATE_KEY.
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).send('Method Not Allowed');
  }

  const rawPrivateKey = process.env.QZ_PRIVATE_KEY || '';
  if (!rawPrivateKey.trim()) {
    return res
      .status(503)
      .send('QZ_PRIVATE_KEY is not configured on server environment.');
  }

  let toSign = '';
  if (req.method === 'GET') {
    toSign = typeof req.query?.request === 'string' ? req.query.request : '';
  } else if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      toSign = typeof parsed?.request === 'string' ? parsed.request : req.body;
    } catch {
      toSign = req.body;
    }
  } else if (req.body && typeof req.body.request === 'string') {
    toSign = req.body.request;
  }

  if (!toSign) {
    return res.status(400).send('Missing "request" payload to sign.');
  }

  try {
    // Hỗ trợ cả key dán nhiều dòng lẫn key 1 dòng chứa ký tự \n escaped
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n').trim();
    const signer = crypto.createSign('SHA512');
    signer.update(toSign, 'utf8');
    signer.end();
    const signature = signer.sign(privateKey, 'base64');

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send(signature);
  } catch (err) {
    console.error('[api/qz-sign] Failed to sign QZ payload:', err);
    return res.status(500).send('Failed to sign QZ Tray request.');
  }
}
