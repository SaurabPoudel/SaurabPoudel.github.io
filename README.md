# Saurab Poudel — Portfolio

A static portfolio built with Vite, TypeScript, and Three.js. The portrait is
sampled from `photo.png` and rendered as a GPU-driven particle field. Hash-based
navigation morphs the same particles between portfolio shapes.
Project names link to their matching GitHub repositories and open in a new tab.

## Development

Use Node.js 22 or newer:

```sh
npm ci
npm run dev
```

The development-only **Tune particles** panel adjusts particle count, size,
portrait contrast, and spring strength.

## Build and preview

```sh
npm run build
npm run preview
```

The static site is written to `dist/`.

## GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds and deploys the site when
changes are pushed to `main`. In the repository settings, set the Pages build
and deployment source to **GitHub Actions**.

The Vite base path is `/`, for deployment at the root of
`SaurabPoudel.github.io`.
