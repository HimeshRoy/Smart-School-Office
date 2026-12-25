import crypto from 'node:crypto';

export function verifyHmacSha256(
     rawBody: string,
     signatureHeader: string | null,
     secret: string | undefined,
     prefix = 'sha256='
): boolean {
     if (!secret || !signatureHeader) return false;

     const provided = signatureHeader.startsWith(prefix)
          ? signatureHeader.slice(prefix.length)
          : signatureHeader;

     const expected = crypto
          .createHmac('sha256', secret)
          .update(rawBody, 'utf8')
          .digest('hex');

     const providedBuf = Buffer.from(provided, 'utf8');
     const expectedBuf = Buffer.from(expected, 'utf8');

     if (providedBuf.length !== expectedBuf.length) return false;
     return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function verifySharedSecret(
     provided: string | null,
     expected: string | undefined
): boolean {
     if (!provided || !expected) return false;
     const clean = provided.startsWith('Bearer ') ? provided.slice(7).trim() : provided.trim();
     const a = Buffer.from(clean, 'utf8');
     const b = Buffer.from(expected, 'utf8');
     if (a.length !== b.length) return false;
     return crypto.timingSafeEqual(a, b);
}
