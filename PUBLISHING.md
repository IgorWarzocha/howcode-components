# Publishing components

Publication is manual. `.github/workflows/release.yml` never publishes on commits, pull requests or tags. It builds and checks without npm credentials, then optionally publishes those same checksum-verified tarballs from the default branch through the `npm` GitHub environment. Configure required reviewers on that environment before enabling publication.

## Bootstrap blockers

All 26 component manifests currently use `0.1.0`. None of those exact versions was available on the public npm registry on 28 October 2026. Components now consume Portable `0.9.0` through public APIs. Root development overrides use the official GitHub `v0.9.0` release tarballs, verified against that release's `SHA256SUMS`. The lockfile pins their integrity. Clean runners can install and build without sibling checkouts or npm publishing credentials.

GitHub assets are not npm publications. Before publishing components, publish the ten consumed Portable `0.9.0` packages on npm. Component tarballs declare registry versions, never GitHub URLs or checkout paths. Publication preflight checks the actual registry and blocks missing dependencies. The check-only workflow can run before Portable npm bootstrap. Once npm availability is confirmed, the root GitHub overrides can be removed and `bun.lock` regenerated with `bun install`. Until component npm publication is confirmed, keep using content-hashed component tarballs in Howcode.

## Prepare and inspect

Use Bun 1.4.4 and npm 11.20.0. Node 24 is used in Actions. From the repository root:

```sh
bun install --frozen-lockfile --ignore-scripts
bun run lint
bun run check
bun run pack
bun run release:dry-run
bun run release:check
```

`dist/artifacts.json` lists package names, versions, content-hashed filenames and full SHA-256 checksums. `release:dry-run` runs `npm publish --dry-run` against the actual Bun tarballs without publishing. `release:check` reads public registry metadata without credentials. Add `--ci` to reject local root overrides too. Optional dependencies and peers must also resolve. Packages selected in the same release may satisfy each other's version requirements.

Build and pack checks do not need dependency lifecycle scripts. Native runtime validation still belongs in the consuming app.

Select packages by directory name, for example `bun run release:check sdk` or `bun run release:dry-run sdk,git`. The default is `all`. The SDK publishes first, before its consumers. A selected version already on npm fails preflight, never silently skips or overwrites. For a partial release, select only the remaining unpublished packages. Once a package is published, any content change needs a new version. Update affected SDK peer ranges when changing the SDK version.

## Configure npm and GitHub

For each existing npm package, configure a trusted publisher with:

| Field | Value |
| --- | --- |
| Owner | `IgorWarzocha` |
| Repository | `howcode-components` |
| Workflow filename | `release.yml` |
| Environment | `npm` |

Allow direct `npm publish` in the trusted publisher configuration. A stage-only configuration does not authorise this workflow. Newly created configurations expire unless their first successful publication happens within two days. Trusted publishing requires npm 11.5.1 or newer, Node 22.14.0 or newer and GitHub-hosted runners. Public repository OIDC publications receive provenance automatically.

If npm requires an initial publication before package settings are available, use the explicit `token` authentication option for bootstrap. Store a short-lived granular write token authorised for the `@howaboua` scope as the `NPM_TOKEN` secret in the protected `npm` environment. CI tokens need the appropriate 2FA bypass permission. Never put the token in chat, source files or command arguments. It is exposed only to the bootstrap publishing step and its temporary npm configuration is removed afterwards. Configure OIDC after bootstrap, verify it on a subsequent version, then revoke the token and restrict token publication in npm settings.

## Release

1. Commit the intended versions, dependency ranges and lockfile. Review the built package contents.
2. Run **Component release** on the intended commit with `publish` disabled. Choose `sdk` for an SDK-only bootstrap or select a component batch. Inspect the dry-run and download the `component-packages` artifact.
3. Run the workflow on the same reviewed default-branch commit with `publish` enabled. Use `oidc` normally, or `token` only for bootstrap. Approve the protected environment after checks succeed.
4. Confirm each published version with `npm view <package>@<version> dist.integrity`. Only then replace Howcode's local tarball references with those registry versions and regenerate its lockfile.

Publishing is not atomic across packages. If a batch fails, inspect npm before retrying. Select only unpublished packages, or bump versions deliberately. Do not unpublish and reuse a version. The workflow does not create Git tags or GitHub releases.

References: [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/), [npm publish](https://docs.npmjs.com/cli/v11/commands/npm-publish/).
