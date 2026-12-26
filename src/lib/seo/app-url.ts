export function resolveAppUrl(): string {
     const raw =
          process.env.NEXT_PUBLIC_APP_URL?.trim() ||
          (process.env.VERCEL_PROJECT_PRODUCTION_URL
               ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
               : '') ||
          (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
          'http://localhost:3000';

     const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
     return withScheme.replace(/\/+$/, '');
}
