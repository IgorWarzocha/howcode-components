# Howcode components

Howcode-specific plugins, starting with GitOps, and the small shared host SDK they use. Portable Pi Durable capabilities remain in `../pi-durable-components`.

```sh
bun install
bun run check
bun run pack
```

Packages ship JavaScript and declarations, not aliases to Howcode source. Service contributions run under stock Node; renderer contributions use the consuming app's React instance and stylesheet tokens.

For release preparation, bootstrap requirements and the manual GitHub Actions workflow, see [Publishing components](PUBLISHING.md).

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

Install ordinary components with `howcode install <package-source>`. Their public contributions load through the installed-package lifecycle. Only shell-integrated adapters belong in Howcode's `howcodeComponents` composition and require a shell build and supported handoff.

Linked Durable dependencies resolve and load from that same installed package tree. There is no second package installation or global Pi settings change. Actual Extension exports join the app registry; SDK libraries load without inventing extensions. Persisted agent-tool choices remain separate from UI presentation.

Development overrides resolve Portable `0.9.0` from its verified GitHub release tarballs. Packed components declare ordinary registry dependencies. Until those dependencies and the components are published on npm, use the content-hashed tarballs from `dist/artifacts.json` in Howcode's dependency and override references before `bun install`. The filenames prevent Bun from reusing stale same-version contents. These local references are not release dependencies.

## Installation assistant

Bots adds an **Assistant** sidebar shortcut alongside workspace bots. Select it to set up a name and instructions in a dialog, then chat normally. The shortcut opens the current conversation; its **Manage assistant** button lets you edit the identity, start a new conversation or reopen a previous one. Notes and Board remain the selected components' responsibility.

The initial selection uses Context for Notes and context windows, Agents for delegation and Board, and Howcode's app-control tool. Install Context and Agents before setup, or choose your own installed replacements under **Tools for new conversations**. This selection applies only to new conversations. The current chat's **Tools** controls remain authoritative.

Context installs as `@howaboua/howcode-context`. It is opt-in for ordinary chats and does not trigger automatic idle rollover.

## Inspect context and tool use

`@howaboua/howcode-context-inspector` adds a Context inspector panel to chats. Browse instructions, tool schemas and committed conversation context, then open an item to read its content. Token sizes are estimates, not provider billing counts. This component is independent of Context's notes and rollover policy.

`@howaboua/howcode-harness-observability` adds a Tool usage panel. Compare enabled tools with recorded use in the current chat, including tools with no recorded calls. Filter by model and enable or disable the extensions that provide those tools. Changes apply to the chat's existing capability selection.

Usage comes from retained Durable records, including nested calls made through Code or Notebook. The panel states its coverage. No recorded use within that scope does not mean a tool is useless, and a completed nested task does not prove its tool result succeeded.

## Develop against the SDK

The SDK is the public contract. Component development does not require the Howcode source tree. Declare `@howaboua/howcode-sdk` as a peer dependency for the supported version and install that version as a development dependency. This repository uses `workspace:*` for the development copy and `0.1.0` for the current peer contract. The SDK contains runtime primitives as well as types, so it must not be a development-only requirement.

Check each public export where it is defined:

```ts
import type { PluginServiceContribution } from '@howaboua/howcode-sdk/plugins'

export default { create } satisfies PluginServiceContribution
```

Use `PluginRendererContribution` and `PluginHostContribution` for the corresponding exports. `satisfies` checks the contract without hiding the component's more specific inferred types. Do not replace it with a type assertion.

In this monorepo, `bun run check` uses TypeScript project references to build updated SDK declarations before checking every component. Its incremental JavaScript and declaration outputs stay in ignored build directories. `bun run pack` performs a clean build before packing. Neither command reads or changes a Howcode checkout.

### Components in another repository

Install the SDK artifact for the Howcode version you target. The SDK is currently unpublished, so use its supplied tarball rather than assuming the npm package is available. For example, with the tarball in `vendor/`:

```sh
bun add --dev ./vendor/howaboua-howcode-sdk-0.1.0.tgz typescript @types/node @types/react @types/react-dom
```

Declare `"@howaboua/howcode-sdk": "0.1.0"` in `peerDependencies` too. While using the unpublished tarball, also set the root package's `overrides` entry for `@howaboua/howcode-sdk` to the same `file:./vendor/howaboua-howcode-sdk-0.1.0.tgz` reference. Bun otherwise tries the registry when resolving the peer. Renderer components also declare the supported React and React DOM peers. Keep normal runtime dependencies in `dependencies`.

Use a strict TypeScript configuration and a `check` script running `tsc --noEmit`. Import only public SDK exports, apply the contribution types above, and declare the built public entrypoints in `exports` and `howcode`. A standalone repository needs neither workspace references nor a shell-check script. When a published SDK is available, replace the development tarball reference with its version and remove the local override.

Typechecking protects the structural contract. Validate runtime behaviour by installing the built component in a disposable Howcode profile and exercising it in the app.

### Composer actions and dictation

Export `ComposerActions` on a `PluginRendererContribution` to add controls to the main Composer, including new chats. It receives `{ host, composer }`. `composer` is the public `ComposerActionContext` from `@howaboua/howcode-sdk/composer-renderer`: directory, nullable workspace and conversation identities, lock and streaming status, and a draft snapshot. Conversation-only controls should return `null` when `conversationId` is null.

Use `composer.appendText(text)` to append a paragraph without replacing existing text. Use `composer.addAttachments(attachments)` to add attachment references, deduplicated by path without replacing existing records. Both return whether the edit was accepted. Neither submits a prompt. Snapshots are read-only views, not mutable editor state. These methods reject locked, retired and scope-switched editors. The shell also revokes each action's delegates when that action is removed or its generation retires. Async actions must check the returned boolean before clearing their own pending content.

The shell passes a stable `ComposerProps.composerActions` render function into Composer. Composer invokes it inside its owned footer with the current context. Keep each action component keyed to its admitted generation and revoke its mutation delegates on removal. Do not expose raw editor setters or submission callbacks through this slot.

Capture providers use the separate `draftInput` contribution and its `DraftInputApi` contract from `@howaboua/howcode-sdk/draft-input`. The shell explicitly selects one provider, passes its admitted host through `ComposerServices.draftInput`, and remounts editors when that binding changes. Missing or conflicting selections must remain visible rather than silently choosing a provider. Ordinary actions do not need a capture provider.

Dictation retains its existing API names. `stopDictationAndFlush()` must await pending microphone acquisition and transcription before submission reads the draft. Cancel capture and pending cloud transcription on scope changes, disablement and unmount, and reject late results from the old scope or session. Providers own microphone resources, shortcut registration and cleanup. Composer owns draft persistence and error presentation. A provider receives the explicit admitted host, never an ambient registry or another plugin's private state.

#### Dictation engines

In Components > Dictation, **Preferred dictation engine** selects Local Whisper, OpenAI Codex or Grok within the same browser capture component. Local Whisper remains the default. Existing settings and downloaded Whisper models are preserved. Local model controls appear only for Local Whisper. The shell's separate **Dictation component** choice selects a capture contribution, not an engine.

Cloud engines use the host's server-only `PluginServiceHost.models()` callback. Configure credentials in Models. Codex uses OpenAI Codex authentication. Grok offers API key authentication by default or an explicit OAuth choice. Readiness checks inspect credentials and may refresh authentication, but do not prove provider access or transcribe audio. Credentials never enter the renderer or Dictation settings.

Audio is sent to the chosen cloud engine only after deliberate dictation. Provider usage may incur charges. A failed engine never falls back to another. Recordings use mono 16 kHz PCM16, with the existing maximum of 10 minutes. Cloud recordings must contain at least 100 ms of audio. The portable engines enforce a 60-second transcription deadline. Feature-owned bounded chunks carry each recording through ordinary component requests, then one final request transcribes it. Engine or authentication changes, cancellation and removal abort pending cloud work. This integration does not start voice calls or export conversation context.

## Ownership

Git owns its review/editor UI, workspace preferences, wire contracts, repository operations, action policy and resource cleanup. Howcode supplies directory/session metadata, model completion, shell post-effects and docking composition. Its optional draft-input renderer composes existing dictation; Git does not implement dictation.
