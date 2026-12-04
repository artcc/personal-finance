# Changelog management

[`CHANGELOG.md`](../CHANGELOG.md) is the source for public release notes. Write in English for users, self-hosting operators and contributors. Specifications describe current behavior; the changelog records when a notable change ships.

## During development

- Add an entry under `## [Unreleased]` in the same change as the behavior it describes. Leave the package versions alone until preparing a release.
- Group entries under the applicable Keep a Changelog headings: `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`. Omit empty categories. Combine related commits into one bullet explaining the observable result.
- Include upgrade actions, compatibility boundaries and effects on existing data when relevant. For a fix, describe the symptom that disappeared. Internal rearrangements need no entry unless they affect how someone uses, operates or contributes to the project.
- Record implemented changes only. Do not copy commit logs, plans, test-run reports or private data into release notes.

## Preparing and publishing a release

1. Choose the [project version](versioning.md). Move the entries being released into a new `## [MAJOR.MINOR.PATCH] - YYYY-MM-DD` section directly below `## [Unreleased]`. Use the release date, omit the `v` prefix and keep versioned sections newest first.
2. Set the same version in the four package manifests in the same release change. Read the section on its own: it will become the GitHub release notes.
3. On an eligible push to `main` after CI, the [release workflow](../.github/workflows/release-images.yml) checks the first versioned heading against the package version. It extracts the body of the matching section up to the next `## [` heading. Keep category headings at level three so they remain in the release notes.
4. Leave published sections as the record of that release. Document subsequent fixes under `Unreleased`. Updating an older section in Git does not by itself republish its GitHub release.
