import type { MetadataRoute } from 'next';

const APP_URL =
     process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ||
     'http://localhost:3000';

export default function robots(): MetadataRoute.Robots {
     return {
          rules: [
               {
                    userAgent: '*',
                    allow: ['/', '/login'],
                    disallow: ['/admin/', '/faculty/', '/principal/', '/api/'],
               },
               {
                    userAgent: [
                         'GPTBot',
                         'ChatGPT-User',
                         'ClaudeBot',
                         'anthropic-ai',
                         'PerplexityBot',
                         'CCBot',
                         'Google-Extended',
                    ],
                    disallow: '/',
               },
          ],
          sitemap: `${APP_URL}/sitemap.xml`,
     };
}
