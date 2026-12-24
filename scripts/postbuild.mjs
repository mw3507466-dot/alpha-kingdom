// Ensures a 404.html fallback exists in dist (copied from public by Vite) and drops .nojekyll.
import { existsSync, writeFileSync } from 'node:fs';
if (!existsSync('dist/404.html')) throw new Error('dist/404.html missing');
writeFileSync('dist/.nojekyll', '');
console.log('postbuild ok');
