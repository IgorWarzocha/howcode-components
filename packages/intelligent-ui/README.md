# Intelligent UI

Let the agent turn an answer into a working HTML view and refine it through complete revisions. Views appear in chat and can move into the main area, either sidebar, or a floating panel. Copy a view's qualified ID to render it in another chat.

Install `@howaboua/howcode-intelligent-ui`, add it to Howcode's `howcodeComponents`, then regenerate components and rebuild and restart Howcode. The agent's `visualise` tool returns its help when called with empty input. Agent capability selection remains independent of presentation.

Validation requires Chromium at `/usr/bin/chromium`. Set `HOWCODE_CHROMIUM_EXECUTABLE` to use another installation. Each create or edit executes the candidate in a fresh sandboxed Chromium frame and reports startup console errors with author-source locations. Failed source remains editable while the last working view is marked stale.

Generated views use standard, self-contained HTML, CSS and JavaScript. They have no access to the host app, browser storage or the network. Images can use data URLs. Installed plugins themselves remain trusted host code.

Current-turn drafts freeze when the turn ends. Historical attachments cannot be edited. Moving a view between placements keeps its running iframe, but reopening it starts a new runtime. Validation observes startup for 500 milliseconds and cannot guarantee error-free later interaction.

With the optional Spaces component installed, views are also browsable in collections. Spaces opens the same stored views and their retained working revisions. Delete and Keep latest only physically remove content through Intelligent UI after confirmation, without deleting conversations. Deleted IDs remain reserved so historical references cannot acquire replacement content.
