import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

/**
 * Adds a Content-Security-Policy <meta> tag to the production build.
 *
 * `connect-src 'self'` is the key directive: the browser itself refuses any
 * network request to another origin, which enforces the "nothing is uploaded"
 * promise even if a future bug or dependency tried to send data elsewhere.
 *
 * Inline scripts (the pre-paint theme script in index.html) are allowed by
 * their SHA-256 hash, computed at build time. Not applied in development,
 * where Vite injects its own inline scripts.
 */
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'gpo:content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          ([, body = '']) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`,
        );

        const policy = [
          "default-src 'self'",
          `script-src 'self' ${hashes.join(' ')}`.trim(),
          // Radix UI and Sonner position elements with inline style attributes.
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self'",
          "connect-src 'self'",
          "worker-src 'self'",
          "manifest-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'none'",
        ].join('; ');

        return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
      },
    },
  };
}
