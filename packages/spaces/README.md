# Spaces

Browse agent outputs without hunting through conversations. Search names, IDs, paths and other metadata, put outputs into named collections, and open them in Howcode's existing panels. Copy an output ID or its file or directory path from the collection.

Install `@howaboua/howcode-spaces`, add it to Howcode's `howcodeComponents`, then regenerate components and rebuild and restart Howcode. Intelligent UI is the first producer. Other installed components can contribute outputs through the SDK's `OutputProducer` and `OutputPreviewProps` contracts.

Select several outputs to delete them or keep only their latest revisions. Both actions require confirmation and run through the producer that owns the content. Deletion removes the artifact's stored source and revisions, but keeps conversations and tool history. Pruning a failed latest revision also removes its older working preview. Mutable applets cannot be deleted or pruned until their author turn ends. Each batch reports successes and failures separately.

The revision picker opens retained working revisions with their saved palette. Older Intelligent UI stores contain source files without complete historical preview metadata. Those revisions are marked unavailable unless the producer still has their exact working snapshot.

Spaces stores its catalogue and organisation separately from producer content. Normal refreshes consume persisted producer checkpoints. Removing Spaces leaves producer storage and rendering intact. Removing a producer leaves its catalogue records unavailable and does not delete its content. There is no automatic retention policy.

Producer service contributions expose `outputs`. Renderer contributions expose `OutputPreview`. Publish `{ type: 'outputs' }` after committing a producer change so Spaces can refresh. Producers report ordered metadata changes and explicit deletion tombstones, own their destructive operations, and may omit unsupported operations or a filesystem path. Spaces never reads producer content files itself.
