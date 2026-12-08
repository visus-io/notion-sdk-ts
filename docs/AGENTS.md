# Docs Site Agent Instructions

## CSP Script Hashes

`astro.config.mjs` hardcodes 5 script hashes in `security.csp.scriptDirective.hashes`.
These hashes allow Starlight's `is:inline` scripts to run under the site's Content Security
Policy. Astro's CSP feature cannot hash `is:inline` scripts automatically.

If `package.json` bumps the `@astrojs/starlight` version, recompute these hashes:

1. Run `bun run build` in this directory.
2. Scan `dist/**/*.html` for inline `<script>` tags. Find each tag whose content hash is missing
   from the `script-src` list of that page.
3. Replace the `hashes` array in `astro.config.mjs` with the new set.
4. Rebuild. Confirm that no page has a missing hash.

A stale hash does not fail the build. It blocks the matching script at runtime with no error.
This breaks search, the theme picker, and the saved state of the sidebar and table of contents.
