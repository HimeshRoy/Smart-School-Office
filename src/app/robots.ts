import type { MetadataRoute } from 'next';
import { resolveAppUrl } from '@/lib/seo/app-url';

export default function robots(): MetadataRoute.Robots {
     const appUrl = resolveAppUrl();

     return {
          rules: [
               {
                    userAgent: '*',
                    allow: ['/', '/login', '/opengraph-image'],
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
          sitemap: `${appUrl}/sitemap.xml`,
     };
}
