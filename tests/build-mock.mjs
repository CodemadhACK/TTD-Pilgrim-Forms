const { build } = await import('esbuild').catch(() => import('/opt/npm-tools/node_modules/esbuild/lib/main.js'));
const here = (p) => new URL(p, import.meta.url).pathname;
for (const [src, out] of [['./mock/app.jsx', './mock/app.bundle.js'], ['./mock-mui/app.jsx', './mock-mui/app.bundle.js'], ['./mock-dip/app.jsx', './mock-dip/app.bundle.js']]) {
  await build({
    entryPoints: [here(src)], bundle: true, minify: true, format: 'iife', jsx: 'automatic',
    outfile: here(out), nodePaths: [here('./node_modules'), '/opt/npm-tools/node_modules'],
    define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning',
  });
}
console.log('mocks built');
