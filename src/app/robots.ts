import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
     return {
          rules: [
               {
                    userAgent: '*',
                    disallow: '/',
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
     };
}
