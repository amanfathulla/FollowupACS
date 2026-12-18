<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep bulk-import duplicate detection in a browser-safe pure helper using the database phone normalization convention so warnings match equivalent Malaysian phone formats without changing import behavior.
- Use shared lead-category helpers for status transitions and legacy list normalization; conversion updates the existing row rather than creating another lead.
- Remove preview rows only from local import state so duplicate warnings and submitted rows stay aligned without deleting stored leads.
- Keep image-pool selection and spintax rendering in a browser-safe shared helper used by preview, cron, and manual sending so actual captions and recorded media match the selected variation.
- Reuse query results briefly across navigation while retaining polling and mutation invalidation; clear protected cache on sign-out to prevent cross-account reuse.
- Load the Excel parser only when importing or downloading a template so ordinary dashboard visits do not pay its loading cost.
- Keep the Live Chat subscription stable across thread selection and skip read-status writes when the fetched thread has no unread inbound messages to avoid redundant network work.
- Read Live Chat history in bounded newest-first cursor pages with timestamp/ID tie-breaking; merge chronologically in a browser-safe helper so old records stay reachable without loading the whole thread.
- Adapt native-app reference features into the existing web stack rather than importing desktop runtimes or changing the WhatsApp provider; exported history downloads locally and never goes to another service.
