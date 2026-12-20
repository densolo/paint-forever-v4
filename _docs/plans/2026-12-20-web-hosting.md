# Web hosting on Cloudflare Pages

## Prompt
Publish a minimal landing page at **dc8.app** (styled like sleepybytes.com: a short intro and a list of apps, Paint Forever first, no contact details or email yet) and the Paint Forever web app itself at **paint-forever.dc8.app**. The domain is registered at GoDaddy; host both sites on the user's Cloudflare account. Deploy from GitHub Actions.

## Decisions
- **Two Pages projects, two repos.** The landing page lives in its own repo, `~/dc8/dc8-site` (Pages project `dc8-site`), so future apps can be added without touching this one. This repo deploys `modules/paint-web/dist` to the Pages project `paint-forever`.
- **paint-forever.dc8.app is the app itself**, not a product page.
- **DNS moves to Cloudflare; registration stays at GoDaddy.** The user changes the two nameservers in GoDaddy by hand. Cloudflare DNS is needed for the bare `dc8.app` (CNAME flattening) and gives automatic HTTPS, which `.app` requires.
- **Changed during setup (by the user):** paint-forever deploys as a **Cloudflare Worker with static assets** (`modules/paint-web/wrangler.jsonc`: name `paint-forever`, assets from `./dist`; `pnpm run deploy` = `wrangler deploy`), not a Pages project. `.github/workflows/deploy.yml` runs on every push to `master` (and by hand from the Actions tab), not on tags. It runs the Rust tests, `just build-web` and the Vitest tests before deploying. wrangler is a dev dependency in each repo.
- **`public/_headers`** (honoured by Workers static assets too): Vite's hashed files in `/assets/` are cached for a year; `index.html` is revalidated, so a release shows on the next load.
- Light theme only for the landing page.

## Setup (done by the user, once)
The steps as first written, for Pages projects; the user did the setup and moved paint-forever to a Worker (above).
1. **Add the zone.** Cloudflare dashboard → *Add a domain* → `dc8.app` → quick scan of DNS records → **Free** plan. Review the imported records: delete GoDaddy's parking records (A records for `@` pointing at GoDaddy, a `www` CNAME to the parking page); keep any MX/TXT records for email. Copy the two `*.ns.cloudflare.com` nameservers.
2. **Switch nameservers at GoDaddy.** If DNSSEC is on for dc8.app at GoDaddy, turn it off first. Then *Domains* → dc8.app → *DNS* → *Nameservers* → *Change nameservers* → *I'll use my own nameservers* → paste both → Save. Cloudflare marks the zone **Active** within minutes to a few hours (*Check nameservers now* speeds it up) and sends an email.
3. **Create the two Pages projects** (Workers & Pages → Create → Pages → *Drag and drop your files*): `dc8-site` with the folder `~/dc8/dc8-site/public`, and `paint-forever` with `modules/paint-web/dist` after `just build-web`. This is also the first deploy.
4. **API token.** My Profile → API Tokens → Create Token → *Create Custom Token*: permission *Account → Cloudflare Pages → Edit*, account resources *Include → this account*. Copy it once.
5. **Account ID.** Shown on the account home page (right column, *Account ID*), and in the dashboard URL.
6. **GitHub secrets** in both repos: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (repo → Settings → Secrets and variables → Actions, or `gh secret set NAME -R owner/repo`, which prompts for the value).
7. **Custom domains** (once the zone is Active): project `dc8-site` → *Custom domains* → `dc8.app` (optionally `www.dc8.app` too); project `paint-forever` → `paint-forever.dc8.app`. Cloudflare creates the DNS records and certificates itself.

## Releasing
A push to `master` deploys paint-forever after the tests pass. Cloudflare keeps earlier versions (Worker → *Deployments*), so a bad release can be rolled back there.

## Testing
- Landing page previewed locally (desktop and phone widths).
- `pnpm build` copies `_headers` into `dist/`; the 66 Vitest tests pass.
- Live: both sites are up on their domains. `favicon.ico` was missing (Safari and bookmarks ask for it directly), so it was added to both sites.

## Open questions
- Local `wrangler` needs Node ≥ 22.19 (this Mac has 22.18). Only matters for manual deploys; CI uses the latest Node 22.
- The App Store listing will need a privacy policy and a support URL on dc8.app.
