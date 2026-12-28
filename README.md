# Kitebind console

The web console of the [Kitebind server](https://github.com/Kitebind/server): sign-in, first-run setup, rules,
firewall, bot check, sites, agents, team and admin. React 19, TypeScript, Vite, Tailwind 4 and shadcn/ui.

It is a multi-page site with no HTML files: each `src/pages/<name>.tsx` is one page with its own bundle, titled in
`src/pages.json`. The build writes `dist/`, and the server sends the document for each URL.

This repository is published automatically from the `web/` folder of Kitebind/server, which also contains it and
builds it into the server image. Changes pushed here directly are not kept; issues and pull requests are welcome and
are applied upstream.

## Layout

```
src/pages/        one file per page
src/components/   shadcn/ui components (components/ui) and shared pieces
src/shell.tsx     sidebar and page layout
src/Auth.tsx      sign-in, sign-up and setup screens
src/api.ts        calls to the server's /api/v1
src/Sky.tsx       the kite scene on the sign-in pages
```

## Develop

Run a Kitebind server on port 9310 (see Kitebind/server), then:

```bash
npm ci
npm run dev       # http://localhost:5173, with /api, /v1 and /challenge sent to the server on :9310
npm run build     # type-check and write dist/
```

## License

[Kitebind License 1.0](LICENSE): free for personal and business use, including in production. Not for military
use, and not to be sold as a hosted service. Source-available, not open source.
