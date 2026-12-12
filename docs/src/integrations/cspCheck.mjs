import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CSP_META_RE = /http-equiv="content-security-policy"\s+content="([^"]*)"/i;
const INLINE_ELEMENT_RE = /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
const ATTRIBUTE_RE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const JSON_TYPE_RE = /^application\/(?:ld\+)?json$/i;

/** Return the sources of the first directive in `names` that the policy has. */
function findDirective(policy, names) {
  const directives = new Map(
    policy.split(';').map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }),
  );
  return names.map((name) => directives.get(name)).find(Boolean) ?? [];
}

/** Return the attributes of a tag. The names are in lowercase. */
function parseAttributes(source) {
  return new Map(
    [...source.matchAll(ATTRIBUTE_RE)].map(([, name, double, single, bare]) => [
      name.toLowerCase(),
      double ?? single ?? bare ?? '',
    ]),
  );
}

/** Return each inline script and style that the policy of the page blocks. */
function findBlockedElements(html) {
  const policy = html.match(CSP_META_RE)?.[1].replaceAll('&#39;', "'").replaceAll('&#x27;', "'");
  if (!policy) return [{ kind: 'page', hash: 'no CSP meta tag', preview: '' }];

  const allowed = {
    script: findDirective(policy, ['script-src-elem', 'script-src']),
    style: findDirective(policy, ['style-src-elem', 'style-src']),
  };

  const blocked = [];
  for (const [, tag, attributes, content] of html.matchAll(INLINE_ELEMENT_RE)) {
    const kind = tag.toLowerCase();
    // An external script is not inline. The browser does not run a JSON data block.
    if (kind === 'script') {
      const parsed = parseAttributes(attributes);
      if (parsed.has('src') || JSON_TYPE_RE.test(parsed.get('type') ?? '')) continue;
    }
    const hash = `sha256-${createHash('sha256').update(content).digest('base64')}`;
    if (!allowed[kind].includes(`'${hash}'`)) {
      blocked.push({ kind, hash, preview: content.trim().replace(/\s+/g, ' ').slice(0, 60) });
    }
  }
  return blocked;
}

/**
 * Fail the build when the Content Security Policy of a page blocks an inline script or style.
 *
 * Without this check, a stale hash breaks the site at runtime only.
 */
export function cspCheck() {
  return {
    name: 'csp-check',
    hooks: {
      'astro:build:done'({ dir, logger }) {
        const root = fileURLToPath(dir);
        const pages = readdirSync(root, { recursive: true }).filter((file) =>
          file.endsWith('.html'),
        );

        const failures = new Map();
        for (const page of pages) {
          const html = readFileSync(path.join(root, page), 'utf8');
          for (const { kind, hash, preview } of findBlockedElements(html)) {
            const failure = failures.get(hash) ?? { kind, preview, pages: new Set() };
            failure.pages.add(page);
            failures.set(hash, failure);
          }
        }

        if (failures.size > 0) {
          for (const [hash, { kind, preview, pages: blockedPages }] of failures) {
            logger.error(
              `Blocked ${kind} '${hash}' on ${blockedPages.size} page(s), ` +
                `for example ${[...blockedPages][0]}: ${preview}`,
            );
          }
          throw new Error(
            `The CSP blocks ${failures.size} inline element(s). See docs/AGENTS.md to fix this.`,
          );
        }

        logger.info(`The CSP allows each inline script and style on ${pages.length} pages.`);
      },
    },
  };
}
