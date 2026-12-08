# Awards Live (Netlify only)
Control panel: `/`  ·  Presentation screen: `/?event=ID&view=present`
No database, no external services: Netlify Functions + Netlify Blobs store everything.

## Deploy (free)
1. Put this folder in a GitHub repo (do not commit node_modules).
2. Netlify > Add new site > Import from Git. Build `npm run build`, publish `dist` (already in netlify.toml). No environment variables needed.
   Or with the CLI: `npm i -g netlify-cli && netlify deploy --prod`.
3. Open the site, enter an Event ID (use the long random one), then Settings > copy the Presentation link and open it full-screen on the projector.

## Local test
`npm install && npx netlify dev`  (plain `npm run dev` has no backend).

## Limits
Each uploaded photo/background/video must be under 5 MB. Free plan: ~125k function calls/month (a 3-hour event with 2 screens uses roughly 20k).
