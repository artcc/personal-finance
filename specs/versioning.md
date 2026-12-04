# Project versioning

Personal Finance uses one `MAJOR.MINOR.PATCH` version for the whole application. The root [`package.json`](../package.json) records the current project version; the [changelog](../CHANGELOG.md) records what changed in each version.

## Preparing a release

1. Set `version` to the same value in `package.json`, `apps/api/package.json`, `apps/web/package.json`, and `packages/api-client/package.json`.
2. Synchronize the existing local installation: `npm_config_offline=true node scripts/pnpm-local.mjs install --offline --frozen-lockfile --ignore-scripts`. A requested version bump includes this step. pnpm records the name and version of each workspace project in `node_modules/.pnpm-workspace-state-v1.json`. The pre-push dependency check rejects stale workspace metadata even when no dependency changed. The sync uses the existing cache, keeps the lockfile frozen and skips lifecycle scripts. If the cache is incomplete, report the blocker rather than enabling downloads or changing dependencies.
3. Promote the reviewed `Unreleased` entries following [changelog management](changelog.md#preparing-and-publishing-a-release).
4. Merge or push those changes to `main`. After CI passes, the [release workflow](release-images.md#ci-and-release-publication) creates the Git tag (for example, `v0.0.2`) on the tested commit, builds the images, and publishes the GitHub release with the changelog notes and deployment files. The template pins `IMAGE_TAG` to the release tag; `latest` is a moving image alias.

Publishing requires no manual tag or release. A subsequent commit with the same version runs CI without replacing the release. If publication fails after the tag is created, rerun the original CI run for that commit.

OpenAPI `info.version` is read from `apps/api/package.json`; there is no separate value to edit.

The web sidebar and mobile menu display the root manifest version included in the running frontend. A released web image keeps its build's version even if another release is available.

## Compatibility versions

The HTTP route prefix (`/api/v1`) identifies the API contract clients use. The financial JSON `formatVersion` (`1`) identifies the file schema the importer understands. An application release alone changes neither value. Review them separately when changing API or file compatibility. Third-party dependencies and base images also retain their own versions.
