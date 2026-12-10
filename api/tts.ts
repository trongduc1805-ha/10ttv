import type { IncomingMessage, ServerResponse } from 'http';

interface VercelReq extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

interface VercelRes extends ServerResponse {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
}

async function fetchPublicVietnameseTts(
  text: string
): Promise<{ buffer: Buffer; contentType: string }> {
  const encoded = encodeURIComponent(text);
  const endpoints = [
    `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`,
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=vi&q=${encoded}`,
    `https://translate.google.com.vn/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`,
  ];

  let lastError: Error | null = null;

  for (const url of endpoints) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
          Referer: 'https://translate.google.com/',
          Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        lastError = new Error(`TTS upstream responded with ${response.status}`);
        continue;
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length < 100) {
        lastError = new Error('TTS upstream returned empty audio payload');
        continue;
      }

      const contentType = response.headers.get('content-type') || 'audio/mpeg';
      return { buffer, contentType };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError || new Error('Unable to synthesize Vietnamese TTS');
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const rawQuery = req.query?.q;
  const rawText = Array.isArray(rawQuery) ? rawQuery[0] || '' : rawQuery || '';
  const text = rawText.replace(/\s+/g, ' ').trim();

  if (!text) {
    res.status(400).json({ error: 'Missing query parameter q' });
    return;
  }

  if (text.length > 350) {
    res.status(400).json({ error: 'Text chunk exceeds 350 character limit' });
    return;
  }

  try {
    const { buffer, contentType } = await fetchPublicVietnameseTts(text);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, max-age=86400');
    res.status(200).end(buffer);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'TTS proxy error',
    });
  }
}
