# model-dyno

Public source and GitHub Pages deployment for the model-dyno dashboard.

The `main` branch owns website source, tests, and the currently published PublicBundle
snapshot. GitHub Actions builds and deploys `dist/`; the historical `gh-pages` branch is
retained as the pre-migration publication record and rollback source.

## Local verification

```sh
npm ci
npm test
npm run build
test -f dist/index.html
test -f dist/public-bundles/index.json
```

A push to `main` that touches `src/` or the published data deploys by itself; any other change needs
the `deploy-pages` workflow run by hand. Snapshot pushes come from the data producer's own publish
workflow.

The website consumes only the five-file PublicBundle projection under
`public/public-bundles/`. It does not read private test sources, transcripts,
diffs, logs, profiles, or benchmark result trees.

## Updating public data

Replace `public/public-bundles/` only with an already cleared public feed, then run the local
verification commands and commit the source plus snapshot together. Every bundle referenced by
`index.json` is checked for its exact file set and manifest hashes before deployment.

The test framework and its records live elsewhere; this repository is only the public website.
