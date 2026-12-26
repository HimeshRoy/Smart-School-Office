/**
 * Neutralizes CSV/Excel formula injection (cells starting with =, +, -, @, tab, CR)
 */
export function sanitizeCell(value: unknown): string {
     const cleaned = String(value ?? '').trim();
     if (/^[=+\-@\t\r]/.test(cleaned)) {
          return cleaned.replace(/^[=+\-@\t\r]+/, '').trim();
     }
     return cleaned;
}

/**
 * Normalizes Indian WhatsApp numbers to E.164 digits (e.g., 919876543210)
 */
export function normalizeWhatsAppNumber(raw: string): string {
     const digits = raw.replace(/\D/g, '');
     if (digits.length === 10) return `91${digits}`;
     if (digits.length === 12 && digits.startsWith('91')) return digits;
     return digits;
}

/**
 * Verifies actual image file signature (magic bytes) to block spoofed uploads
 */
export function detectImageMime(
     buffer: Buffer
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
     if (buffer.length < 12) return null;

     // JPEG: FF D8 FF
     if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
          return 'image/jpeg';
     }
     // PNG: 89 50 4E 47
     if (
          buffer[0] === 0x89 &&
          buffer[1] === 0x50 &&
          buffer[2] === 0x4e &&
          buffer[3] === 0x47
     ) {
          return 'image/png';
     }
     // WebP: RIFF....WEBP
     if (
          buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buffer.subarray(8, 12).toString('ascii') === 'WEBP'
     ) {
          return 'image/webp';
     }

     return null;
}

/**
 * Verifies actual PDF or image magic bytes for circular attachments
 */
export function detectAttachmentMime(
     buffer: Buffer
): 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp' | null {
     if (
          buffer.length >= 5 &&
          buffer.subarray(0, 5).toString('ascii') === '%PDF-'
     ) {
          return 'application/pdf';
     }
     return detectImageMime(buffer);
}

const UUID_REGEX =
     /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
     return UUID_REGEX.test(value);
}
