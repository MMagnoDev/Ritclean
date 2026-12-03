# Monthly close (rule version 1)

Site: appgprj_6af0b6990fdc8191acfad1852fd65c02
URL: https://ritmo-gestao-criativa.agenciaminimumdesign.chatgpt.site

The Site must retain its owner-private audience. Obtain fresh service access from
Sites get_site, passing its service token to this Site only as
`OAI-Sites-Authorization: Bearer <token>`. The platform consumes the token; it does
not create a visitor identity. No browser, PIN, source deployment or Drive action
is needed. Never persist or print the token.

POST /api/monthly-close with JSON {"action":"reconcile"}. The server uses its own
clock in America/Sao_Paulo, activates from the current month on its first call,
and saves all missing CLOSED months from activation onward. It never closes the
current month, accepts an arbitrary date, edits cards or replaces a saved result.
Repeat while complete=false (pendingMonth supplies progress). Then POST the same
URL with {"action":"status"}; confirm latest month, hash and winner(s). Status is
paginated (detailed UI history pages 12 months). For the routine scheduled run,
latest must equal the previous calendar month. If no month has ended since
activation, empty history is expected. Errors must be reported, never called a
successful complete close. Retries reuse and hash-check persisted snapshots.

The monthly schedule runs at 00:05 on the first day in America/Sao_Paulo, just
after the prior month's last day has fully ended. Production is evaluated for
the entire prior month. Snapshots preserve individual production, daily figures,
execution by service, weighted ideal/actual comparisons, quality, deadlines,
names of active and participating retired designers, and the exact ranking rule.
A final declared winner with missing historical weights is explicitly marked
closed_with_gaps; it does not certify an unsupported graduation. No production
means closed_without_winner, never an invented award. Exact ties share the award.
Detailed results require the existing leadership session. This history is stored
separately from the client-only Google Drive archive. Earlier months without a
snapshot remain a live consultation of surviving records, clearly labeled.
