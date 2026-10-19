# Context inspector

Inspect a conversation's committed model context, instruction sections and currently offered tool schemas without changing the conversation. Open the **Context inspector** workspace tab, filter entries, expand their children and select an item to read it. **Refresh** captures the latest committed context. Chat remains available in its own tab.

Content is read in 64 KiB character pages. Each page checks the selected item's SHA-256 revision against a fresh native read. If the item changed, refresh before continuing.

Token counts are estimates from serialised native JSON character counts divided by four. They include metadata and do not measure provider tokens, image costs or cache usage. The total covers committed model context only. The current tool inventory and resolved configuration are separate entries, and parent counts overlap their children. Model capacity is shown when the host's model catalogue knows it.

Instruction render callbacks are never invoked for inspection. Committed sections can differ from those prepared at the next model request, while offered tools and configuration reflect the current agent. Durable's native message order is retained; Afreet's provider-specific turn grouping and prompt-tag classification are not inferred.

## Provenance

Behaviour port authorised by the owner from local Afreet `src/extensions/bundled/context-inspector` at revision `384d8865f57ed206d03cf69358e49adf632fe5b9`. That checkout has no Git remote, root licence file or package licence declaration. This implementation is written for Howcode's public SDK and Durable APIs, with no Afreet imports or runtime dependency. The new package follows this repository's MIT licence.
