import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas para que funcione en GitHub Pages (/neurocosos/),
  // en dominio raíz o en otros hostings estáticos como itch.io/Netlify.
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets'
  }
});
