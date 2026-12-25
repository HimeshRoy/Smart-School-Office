import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
     return {
          name: 'Smart School Office · Operations Suite',
          short_name: 'Smart School',
          description:
               'Unified school ERP for attendance, fee receipts, report cards, circulars, and transfer certificates.',
          start_url: '/login',
          display: 'standalone',
          background_color: '#EFF3F3',
          theme_color: '#016563',
     };
}
