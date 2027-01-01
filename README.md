# aakashb.xyz

A static Astro portfolio with Git-backed browser publishing through Pages CMS and global delivery through Cloudflare Workers Static Assets.

## Work locally

```bash
nvm use
npm install
npm run dev
```

Run the full production validation with `npm test`. It type-checks the site, builds every route, checks internal links and assets, rejects unmigrated Liquid, and enforces the homepage HTML/JavaScript budget.

## Publish from anywhere

1. Install the [Pages CMS GitHub app](https://github.com/apps/pages-cms) for this repository only.
2. Open [app.pagescms.org](https://app.pagescms.org/), choose the repository, then create or edit an entry under **Writing** or **Projects**.
3. Upload images from the editor. They are stored in `public/img`; content remains Markdown in `src/content`.
4. Save to commit the change. A push to `main` runs validation and deploys only after the build succeeds.

The editor fields and media rules live in `.pages.yml`. The same Markdown can still be edited from an IDE, GitHub, or an AI coding tool.

## Link previews

The picture that shows when someone shares a link is made during the build. Each post gets its title over a photo. To choose the photo, set `cover` in the post to a file in `src/assets`, such as `photos/2026-09-17-birds-at-dusk.jpg`, or upload a **Social image** in Pages CMS. Posts without a cover use the default photo in `src/pages/og/[...path].jpg.ts`.

## Update the photo wall

The photos at `/photos/` are files in this repository. Pages CMS does not manage them, so change them from a computer or ask an AI coding tool to follow these steps.

To add a photo:

1. Export it from the Photos app. Choose a name with the date and a short description, such as `2027-03-14-blue-door.jpg`.
2. Make a smaller JPEG copy in the photos folder:

   ```bash
   sips -s format jpeg -Z 2400 ~/Downloads/photo.heic --out src/assets/photos/2027-03-14-blue-door.jpg
   ```

3. Remove the location and camera data. This repository is public, so never commit a photo before this step. Install the tool once with `brew install exiftool`.

   ```bash
   exiftool -overwrite_original -all= --icc_profile:all -tagsfromfile @ -orientation src/assets/photos/2027-03-14-blue-door.jpg
   ```

4. Add an entry to `src/data/photos.json`, with the file name as its key. Copy an existing entry and change its details. Every field is optional. Without an entry, the photo appears at the end of the page and takes its description from the file name.
5. Run `npm run dev` and look at the page, then run `npm test`.
6. Commit and push to `master` to publish.

The order of the entries in `src/data/photos.json` is the order on the page. Move an entry up or down to move its photo. To remove a photo, delete both the file and its entry. A removed photo stays in the Git history once it has been pushed.

## Cloudflare setup

The deployment workflow expects these GitHub Actions repository secrets:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN` with Workers Scripts edit and Workers Routes edit permissions for `aakashb.xyz`

`wrangler.jsonc` deploys the generated `dist` directory as static assets and attaches it to the `www.aakashb.xyz/*` zone route. The existing proxied DNS record remains as a rollback origin underneath the Worker. Static asset requests do not invoke Worker code.
