import type { MetadataRoute } from 'next';

const siteUrl = 'https://tab-copier.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['', '/features', '/how-to-use', '/pricing', '/privacy'];

  return pages.map((page) => ({
    url: `${siteUrl}${page}`,
  }));
}
