# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A static [Astro](https://astro.build) portfolio and blog for https://www.aakashb.xyz. Content is Markdown edited from an IDE or through [Pages CMS](https://pagescms.org) (`.pages.yml`), and the built site is deployed to Cloudflare Workers Static Assets.

## Development Commands

Use the Node version in `.nvmrc` (22), the same one CI uses.

```bash
npm ci                 # install dependencies from package-lock.json
npm run dev            # dev server on http://localhost:4321
npm run build          # astro check (type-check) + astro build into dist/
npm test               # build, then scripts/check-build.mjs validates dist/
npm run format:check   # Prettier check, run in CI
npm run format         # Prettier write
```

`npm test` checks internal links and assets, rejects unmigrated Liquid syntax, and enforces the homepage HTML/JavaScript budget. Run it and `npm run format:check` before pushing; CI runs both.

## Architecture

- `astro.config.mjs` - site URL, sitemap integration, Markdown/Shiki settings
- `src/content.config.ts` - content collection schemas (`blog`, `projects`, `pages`)
- `src/content/blog/` - blog posts (`YYYY-MM-DD-slug.md`), served at `/blog/<year>/<slug>/`
- `src/content/projects/` - project pages, served at `/projects/<slug>/`
- `src/content/pages/` - standalone Markdown pages such as `uses.md`
- `src/pages/` - routes, including tag/category archives, RSS (`feed.xml`, `rss.xml`), sitemap, and robots.txt
- `src/layouts/`, `src/components/` - Astro layouts and components
- `src/lib/content.ts` - shared helpers for querying collections
- `src/styles/global.css` - site styles
- `public/` - static files copied as-is; CMS image uploads go to `public/img`
- `scripts/check-build.mjs` - post-build validation used by `npm test`
- `.pages.yml` - Pages CMS fields, media rules, and the deploy action

The Jekyll/al-folio directories (`_posts/`, `_pages/`, `_layouts/`, `_includes/`, `_sass/`, `_config.yml`, `Gemfile`, Docker files) are leftovers from the previous site and are not part of the Astro build.

## Deployment

`.github/workflows/deploy.yml` runs `npm ci`, `npm run format:check`, and `npm test` on pushes and pull requests to `main`/`master`. On pushes it then deploys `dist/` with `npx wrangler@latest deploy`, configured by `wrangler.jsonc`. It needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.

## Amp Orbs

`.agents/setup` installs the `.nvmrc` Node version and runs `npm ci`. `.amp/services.yaml` declares the dev server; start it with `amp orb services ensure`.
