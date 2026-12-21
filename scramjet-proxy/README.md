# Scramjet UI templates for Roti Manis

This folder contains the browser UI and automation templates copied into `public/scramjet/` by `scripts/install-scramjet.mjs` during the Netlify build.

There is no standalone Node server in this setup. Scramjet's browser runtime is downloaded and served as static assets from Netlify; the client connects to a community-operated public Wisp relay selected by `public/bootstrap-init.js`.

The proxy bootstrap package is installed as a root project dependency and used only at build time to fetch compatible Scramjet/controller/utils/libcurl bundles. It is not started as a network service.
