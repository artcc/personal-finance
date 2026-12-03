# Project versioning

Personal Finance uses one `MAJOR.MINOR.PATCH` version for the whole application. The root [`package.json`](../package.json) records the current project version; the [changelog](../CHANGELOG.md) records what changed in each version.

## Preparing a release

1. Set `version` to the same value in `package.json`, `apps/api/package.json`, `apps/web/package.json`, and `packages/api-client/package.json`.
2. Record the changes in `CHANGELOG.md` under `## [MAJOR.MINOR.PATCH] - YYYY-MM-DD`. For example, `## [0.0.2] - 2026-12-03`.
3. When publishing, use the same version with a `v` prefix for the GitHub release tag (for example, `v0.0.2`). The [release workflow](release-images.md#ci-and-release-publication) derives both Docker image tags and the release template's `IMAGE_TAG` from that tag. `latest` is a moving alias.

OpenAPI `info.version` is read from `apps/api/package.json`; there is no separate value to edit.

## Compatibility versions

The HTTP route prefix (`/api/v1`) identifies the API contract clients use. The financial JSON `formatVersion` (`1`) identifies the file schema the importer understands. An application release alone changes neither value. Review them separately when changing API or file compatibility. Third-party dependencies and base images also retain their own versions.
