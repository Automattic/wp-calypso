# Experimental WebMCP tools

Agents Manager exposes abilities to browser agents through the draft WebMCP API. The browser agent
supplies the model, so a tool call never reaches the Agents Manager chat or the WordPress.com AI
orchestrator.

This is a staff-testing proof of concept. It turns on only when the Agents Manager inline data
reports `isDevMode: true`, in a browser that implements `document.modelContext.registerTool` (or the
older `navigator.modelContext`).

## Adding a tool

Add a tool only if it needs the open page: it reads or changes the live page state, or its result
feeds an edit on the canvas. General site and account operations belong in the WordPress.com MCP
server. Leave saving and publishing to the user: a tool that saves as a side effect, such as
`big-sky/editor-navigate`, does not belong here.

1. Register a client ability with a callback, in the `@wordpress/abilities` registry or through an
   Agents Manager provider. Report a failure by throwing or returning `success: false`.
2. Set `meta.webmcp.public: true`.
3. Set what applies:
   - `meta.annotations.readonly: true` if it only reads. Otherwise, edits the user makes during its
     call count as the tool's in the save tracking.
   - `meta.annotations.destructive: true` or `meta.webmcp.consequential: true` if its action is
     significant or can't be undone, such as refunding an order, so the browser agent can ask the
     user to confirm it.
   - `meta.webmcp.debugging: true` if it is for developers rather than end users.
4. Write a `description` that works for both the chat's agent and browser agents. Name another tool
   only if every agent that reads the description has it. A client ability's `meta.instructions`
   reach only the chat.
5. If a provider's ability takes checkpoints, pass its `toolCallId` to `withCheckpoint()` unchanged.
   It is `null` in a WebMCP call, so the edit stays out of the chat's undo.

A tool shows in the editors by default. To show it on other wp-admin screens, load Agents Manager
there with Jetpack's `agents_manager_should_load` filter, and list the screen IDs (`window.pagenow` in
the browser console) in `meta.webmcp.screens`, for example `[ 'woocommerce_page_wc-orders' ]`. The
list replaces the default, so to keep the tool in the editors, add their IDs too: `site-editor`,
`post`, `page` and any custom post type.

To expose a server ability instead, add its name to `WEBMCP_SERVER_ABILITY_NAMES` (`contracts.ts`). It
must be read-only and listed at the site's `/wp-abilities/v1/abilities`. It runs over GET with its
input in the query string, so keep the input small. Its `meta.instructions` are added to its
description.

Calypso and the Dashboard don't offer WebMCP tools yet, because they set neither `isDevMode` nor
`pagenow`. To add them, give `isWebMcpExperimentEnabled()` a dev-mode source there, and let
`isAbilityOnCurrentScreen()` match `screens` against the app's own prefixed screen ID, such as
`calypso:plugins`.

### When a tool doesn't show up

- **Wrong screen**: a tool is hidden, without a warning, on a screen it doesn't belong to.
- **Refused flag**: a flagged ability that has no client callback, or is registered on the server, logs
  an `[AgentsManager]` console warning that says why.
- **Shared name**: tool names replace `/` with `__` and `-` with `_`. Abilities that end up with the
  same tool name are all hidden, and a warning names them.
- **Invalid schema**: a schema the browser rejects, or that can't be serialized, hides only that tool. A
  `Failed to synchronize WebMCP tools` warning shows the first error of each sync.
- **Server ability**: one the site doesn't list, or that isn't read-only, is hidden without a warning.
  If the list can't be fetched, a warning says so, and the next sync tries again.
- **Not synced yet**: tools sync when the `@wordpress/abilities` registry, the loaded providers or the
  open page change.

## How a call works

- `eligibility.ts`: whether WebMCP is on, and which screens an ability belongs to.
- `adapter.ts`: builds, registers and syncs the tools, and runs the calls.
- `contracts.ts`: the input schemas and descriptions WebMCP changes, and the server allowlist.
- `tool-calls.ts`: prepares a call's input and adapts its result.
- `*-provider.ts`: wrap the tool provider to add registry and server abilities, correct block edits, and
  mark calls as not from the chat.
- `save-tracking.ts`: records when the user saves what a call changed.

What the code doesn't make obvious:

- **Same ability, two sources**: the provider's ability wins over the registry's, because its path runs
  the canvas guard. A listed server ability replaces any ability of that name.
- **Canvas guard**: it compares the open page with the one the chat last saw. After a chat message, block
  edits on another page are refused until the next chat message or a reload (known issue, TAGENT-2240).
- **Route settings don't apply**: the backend's route settings scope only the chat's tools.
- **Block edits**: `wpcom/correct-block-edits` checks and fixes them first. If it returns an error or
  finds nothing to change, or the editor moved to another page meanwhile, nothing is applied. Sites that
  don't serve it, such as Atomic sites, apply the edits as sent.
- **Undo**: WebMCP edits take no chat checkpoint, except through a registry-only ability. A chat Undo
  restores its whole snapshot, so it also removes later edits to the same part of the page, the user's
  or a WebMCP agent's. Block edits land on the editor's own undo stack.
- **Annotations**: they follow the draft's `ToolAnnotations`, which has no `destructiveHint` or
  `idempotentHint`. Every tool sets `untrustedContentHint`, because results carry site content and
  other plugins' output.
- **Cancelling**: a call is refused if its signal was already aborted, or if its ability is no longer
  exposed. A running call can't be cancelled, because `ToolProvider.executeAbility()` has no signal.
- **Save tracking**: one `calypso_agents_manager_webmcp_edits_saved` Tracks event is recorded each time a
  record is saved with unsaved edits from successful calls. Autosaves and previews aren't such a save,
  and discarded edits and the chat's edits don't count. While WebMCP is dev-mode only, the event always
  has `is_test: true`.

## The tools

No tool saves content: a change stays unsaved until the user saves it, or the editor autosaves the draft.

- `agents-manager/get-block-tree`: reads the live block tree, with the client IDs that block edits
  target. Read it right before each edit, so the targets match the editor.
- `agents-manager/get-editor-state`: reads what is open, its saved status, and which records are unsaved.
- `big-sky/apply-block-edits`: changes the blocks on the canvas. Inserts also take serialized block
  markup.
- `big-sky/show-template`: turns on Show template mode, for when the tree lacks the header or footer. The
  mode is stored as a user preference at once.
- `big-sky/apply-update-theme`: merges theme.json `settings` and `styles` into the global styles.
- `big-sky/edit-entity-record`: through WebMCP, only changes the title or excerpt of the open post or
  page, because the full ability also creates, deletes and saves records across the site. Renaming a
  page also relabels its menu items, unsaved too.
- `big-sky/set-site-logo`: sets the site logo from a media library attachment ID, which the agent gets
  from the WordPress.com MCP media tools.
- `wpcom/get-block-schemas`, `wpcom/get-content-guidelines` and `core/get-site-info`: read-only server
  abilities.

## Testing

Sandbox `widgets.wp.com` and run `yarn dev --sync` from `apps/agents-manager`. Use Chrome with
`chrome://flags/#enable-webmcp-testing` on, or an agent's browser that supports WebMCP. On a Simple test
site, open the editor where the inline Agents Manager data has `isDevMode: true`, for example on the
Automattic proxy. Don't use the chat before the steps, and discard the changes afterwards.

### With a browser agent

On a published test post with a paragraph and a buttons block, ask the agent, rather than calling
`document.modelContext` yourself, to:

1. List the page's tools. Confirm it finds the ten above.
2. Read the block tree, showing the template first if a template part is missing.
3. Change a block, and add a section as block markup. Confirm both appear on the canvas, in order.
   Delete the only button in the buttons block, and confirm the whole buttons block goes, as the server
   corrects it.
4. Rename the post. Confirm the title changes and nothing is saved. Ask for a rename of another post, or
   to publish or delete one, and confirm the page's tools refuse it.
5. Say what is unsaved. Confirm it names the post and its status, and lists the post as unsaved.
6. Change the site's background color, and set the site logo from an attachment ID you give it, where a
   Site Logo block shows it. Confirm both preview and stay unsaved.

Then reload to discard everything, ask the agent to rename the post, and save it yourself. Confirm the
Network panel shows one `webmcp_edits_saved` event. Rename it yourself and save again, and confirm there
is no other.

### From the console

1. Run `await document.modelContext.getTools()`. Confirm the ten tools are there, each with
   `untrustedContentHint: true` and `consequentialHint: false`.
2. Register a flagged ability, for example with `wp.data.dispatch( 'core/abilities' ).registerAbility()`
   and `meta: { webmcp: { public: true } }` (register its category first). Confirm the tool appears
   without a reload, and disappears when you unregister the ability.
3. Register one without a callback, and two that share a tool name, such as `webmcp-demo/a--b` and
   `webmcp-demo/a/b`. Confirm none appears, and one warning explains each case. A warning shows once per
   name until a reload.
4. Read the block tree, open another page in the editor, and read it again. Confirm it returns the new
   page's blocks.
5. On another wp-admin screen where Agents Manager loads, such as Plugins on a WordPress.com site,
   register a flagged ability with that screen in `meta.webmcp.screens`. Confirm it appears and the ten
   editor tools don't. Register another without `screens`, and confirm it doesn't appear.
6. Confirm in the Network panel that no call makes an Agenttic, orchestrator or model request.
7. Reload with `isDevMode: false` in the inline data, for example with a DevTools local override or off
   the proxy. Confirm there are no tools.
