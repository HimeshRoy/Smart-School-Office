import type { MetadataRoute } from 'next';
import { resolveAppUrl } from '@/lib/seo/app-url';

export default function sitemap(): MetadataRoute.Sitemap {
  const appUrl = resolveAppUrl();

  return [
    {
      url: `${appUrl}/login`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 1,
    },
  ];
}
