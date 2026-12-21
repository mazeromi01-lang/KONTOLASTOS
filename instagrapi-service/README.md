# Optional Instagram provider service (not used by default)

This Python service is retained as an optional integration for a separately managed host. It is not part of the standard Roti Manis deployment and is not required for the Scramjet + public Wisp workflow.

The default deployment remains GitHub + Netlify. Scramjet browser assets are created during Netlify build and connect to community-operated public Wisp relays. Do not deploy this Python service unless you intentionally choose and configure a separate host yourself.

The service may require authentication/API credentials according to its own provider adapter. Never place Instagram passwords, OTPs, session cookies, or API secrets in the public frontend or a public repository.
