/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async rewrites() {
    // The landing page is the front door; its buttons open /dashboard.
    // The standard public pages are static siblings of the landing, served at clean URLs.
    const pages = ["explore", "pricing", "docs", "about", "contact"].map((page) => ({
      source: `/${page}`,
      destination: `/landing/${page}.html`,
    }));
    return { beforeFiles: [{ source: "/", destination: "/landing/index.html" }, ...pages] };
  },
};

export default nextConfig;
