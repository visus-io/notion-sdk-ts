# Docs Site Agent Instructions

## CSP Script Hashes

`astro.config.mjs` sets script hashes in `security.csp.scriptDirective.hashes`. These hashes allow
Starlight's `is:inline` scripts to run under the site's Content Security Policy. Astro cannot hash
`is:inline` scripts.

The `cspCheck()` integration (`src/integrations/cspCheck.mjs`) reads each built page. It fails the
build when the policy blocks an inline script or style. The error log shows each blocked hash.

If the check fails, for example after an `@astrojs/starlight` upgrade, recompute the hashes:

1. Set the `hashes` array in `astro.config.mjs` to `[]`. This removes the stale hashes.
2. Run `bun run build` in this directory. The check logs each hash that the site needs.
3. Make sure that each logged script comes from Starlight or from this site.
4. Add the logged script hashes to the `hashes` array.
5. Run `bun run build` again. Confirm that the check passes.

Do not remove `build.inlineStylesheets: 'never'`. Astro does not hash all of the styles that it puts
inline, so the policy blocks some of them.
