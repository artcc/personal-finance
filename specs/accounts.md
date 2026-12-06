# Accounts and spaces

An account is a destination for planned cash. It has a name, optional institution and display reference, and the workspace currency. An account can contain up to 100 named spaces. Allocating directly to an account is distinct from allocating to a space under that account. Neither is a bank balance.

In list and card views, accounts with spaces start expanded and accounts without spaces start collapsed. Each account can be toggled independently; its manual state is kept while browsing the page.

Account lists are scoped to the current user, searchable by name, institution or reference, and paginated (25 by default, maximum 100). Space lists belong to one account and are searchable by name. Both use a selected month and exclude archived destinations by default.

Accounts support an optional image. The editor accepts PNG, JPEG or WebP up to 4 MiB, fits it within 96 × 96 pixels and saves only the PNG thumbnail. Both lists and cards use the account icon when no image is present. In account API writes, omitting `image` preserves the current thumbnail; `null` removes it.

The editor encodes the resized pixels as a static RGBA PNG, independent of the browser's default PNG format. Account creation and updates accept up to 64 KiB of base64 thumbnail data plus 4 KiB for the rest of the JSON body.

The shared account and income image picker reports the 4 MiB limit for oversized files and the supported formats for unsupported types. If a supported image cannot be decoded or converted, it shows a general processing error and keeps the previous thumbnail.

## Currency

The currency setting exposes the current denomination and whether the workspace is empty. A change to EUR, USD, GBP, PLN or SEK requires the expected current currency. A stale denomination or a change in a nonempty workspace is rejected. No exchange rate or conversion is applied.

## Archiving

Preview an archive for a specific month before confirming. The preview identifies affected spaces, the count of blocking references and up to 20 reference details. Confirmation rechecks references, the expected version and the exact set of affected space IDs in one transaction. A referenced destination cannot be archived while it is still needed. Creating, editing or archiving a space changes the parent version.

Archiving takes effect for the chosen month and later. It retains the records and does not change destination labels in stored plan snapshots. See the [accounts module](../apps/api/src/modules/accounts) and [workspace currency settings](../apps/api/src/shared/infrastructure/workspace-settings.ts).

Delete an unused account or space after confirmation. A child space, any referencing source revision, or a destination in any saved plan prevents deletion. Archiving retains those references. An archive review links blocking sources to their editors at the selected effective month.
