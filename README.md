# Howcode components

Howcode-specific plugins, starting with GitOps, and the small shared host SDK they use. Portable Pi Durable capabilities remain in `../pi-durable-components`.

```sh
bun install
bun run build
bun run check
bun run test
bun run pack
```

Packages ship JavaScript and declarations, not aliases to Howcode source. Service contributions run under stock Node; renderer contributions use the consuming app's React instance and stylesheet tokens.

## Plugin registration

A plugin declares public contribution exports in its `package.json`:

```json
{
  "howcode": {
    "renderer": "./renderer",
    "host": "./host-contribution",
    "service": "./service-contribution",
    "durable": ["@howaboua/pi-durable-git"]
  }
}
```

Every field is optional. Linked Durable names must also be ordinary npm dependencies. A standalone Howcode plugin needs no Durable package. npm owns package names, versions and dependency ranges; this metadata does not repeat them.

Install the package in Howcode and add its npm name to `howcodeComponents` in Howcode's `package.json`. `bun install` generates renderer, host and service registries from the installed exports. Rebuild and restart Howcode to load new renderer code. Registration requires no app-source registry edit; new host capabilities may need a new explicit host contract.

Linked Durable dependencies resolve and load from that same installed package tree. There is no second package installation or global Pi settings change. Actual Extension exports join the app registry; SDK libraries load without inventing extensions. Persisted agent-tool choices remain separate from UI presentation.

The current development packages use local, unpublished Durable tarballs. After packing, copy each tarball to a filename suffixed with its first eight SHA-256 characters and update Howcode's dependency and override references before `bun install`. The new filenames prevent Bun from reusing stale same-version contents; these local references are not release dependencies.

## Ownership

Git owns its review/editor UI, workspace preferences, wire contracts, repository operations, action policy and resource cleanup. Howcode supplies directory/session metadata, model completion, shell post-effects and docking composition. Its optional draft-input renderer composes existing dictation; Git does not implement dictation.
