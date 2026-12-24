# WebMCP tools

Agents Manager exposes abilities to browser agents through the draft WebMCP API. The browser agent
supplies the model, so a tool call never reaches the Agents Manager chat or the WordPress.com AI
orchestrator.

The tools are on wherever Agents Manager loads on a wp-admin screen, in a browser that implements
`document.modelContext.registerTool` (or the older `navigator.modelContext`). A user turns them off
with **Enable site tools for AI agents** under **Me → Preferences → AI and MCP**, which saves the
`agents-manager-webmcp-disabled` preference. It applies from the next page load. Until Agents Manager
knows the user's choice, the tools stay off: when the preference request fails, and on a site whose
Jetpack predates the preference.

## Adding a tool

Add a tool only if it needs the open page: it reads or changes the live page state, or its result
feeds an edit on the canvas. General site and account operations belong in the WordPress.com MCP
server. Leave saving and publishing to the user: a tool that saves as a side effect, such as
`big-sky/editor-navigate`, does not belong here. Return no personal data the edit doesn't need, such
as email addresses: a tool's result reaches the browser agent's AI provider. When an ability you
don't own returns such a field, as `core/get-site-info` does with `admin_email`, list the field in
`WEBMCP_PRIVATE_FIELDS` (`contracts.ts`). The tool then drops it from the top level of its result,
and from the options of a `fields` list input, the shape core's abilities use.

1. Register a client ability with a callback, through WordPress's abilities API (`wp.abilities` in
   the browser) or an Agents Manager provider. Report a failure by throwing or returning
   `success: false`.
2. Set `meta.webmcp.public: true`.
3. Set what applies:
   - `meta.annotations.readonly: true` if it only reads. Otherwise, edits the user makes during its
     call count as the tool's in the save tracking, except for `agents-manager/open-page`.
   - `meta.annotations.destructive: true` or `meta.webmcp.consequential: true` if its action is
     significant or can't be undone, such as refunding an order, so the browser agent can ask the
     user to confirm it.
   - `meta.webmcp.debugging: true` if it is for developers rather than end users.
4. Write a `description` that works for both the chat's agent and browser agents. Name another tool
   only if every agent that reads the description has it. A client ability's `meta.instructions`
   reach only the chat.
5. If a provider's ability takes checkpoints, pass its `toolCallId` to `withCheckpoint()` unchanged.
   It is `null` in a WebMCP call, so the edit stays out of the chat's undo.
6. If the ability is in `CANVAS_BOUND_ABILITIES` (`utils/canvas-guard.ts`), check its writes with
   `createCanvasMoveReader()` when `toolCallId` is `null`, as `apply-block-edits` does: the guard skips
   its check for such a call.
7. If the ability reads or edits the open page, add it to `PAGE_READ_ABILITY_NAMES` or `editsOpenPage()`
   in `open-page-guard-provider.ts`.

A tool shows in the editors by default. To show it on other wp-admin screens, load Agents Manager
there with Jetpack's `agents_manager_should_load` filter, and list the screen IDs (`window.pagenow` in
the browser console) in `meta.webmcp.screens`, for example `[ 'woocommerce_page_wc-orders' ]`. The
list replaces the default, so to keep the tool in the editors, add their IDs too: `site-editor`,
`post`, `page` and any custom post type.

To expose a server ability instead, add its name to `WEBMCP_SERVER_ABILITY_NAMES` (`contracts.ts`). It
must be read-only and listed at the site's `/wp-abilities/v1/abilities`. It runs over GET with its
input in the query string, so keep the input small. Its `meta.instructions` are added to its
description.

Calypso and the Dashboard don't offer WebMCP tools yet, because they don't set `pagenow`. To add them,
give `useWebMcpTools()` and `isAbilityOnCurrentScreen()` the app's own prefixed screen ID, such as
`calypso:plugins`, where they read `pagenow`.

### When a tool doesn't show up

- **Turned off**: the user turned off the site tools, so there are none.
- **Wrong screen**: a tool is hidden, without a warning, on a screen it doesn't belong to.
- **Refused flag**: a flagged ability that has no client callback, or is registered on the server, logs
  an `[AgentsManager]` console warning that says why.
- **Shared name**: tool names replace `/` with `__` and `-` with `_`. Abilities that end up with the
  same tool name are all hidden, and a warning names them.
- **Invalid schema**: a schema the browser rejects, or that can't be serialized, hides only that tool. A
  `Failed to synchronize WebMCP tools` warning shows the first error of each sync.
- **Server ability**: one the site doesn't list, or that isn't read-only, is hidden without a warning.
  If the list can't be fetched, a warning says so, and the next sync tries again.
- **Not synced yet**: tools sync when an abilities registry or the loaded providers change.

## How a call works

What the code doesn't make obvious:

- **Same ability, several sources**: the provider's ability wins over a registry's, because only its calls
  get `toolCallId: null`, and the bundled registry's wins over WordPress's. A listed server ability
  replaces any ability of that name.
- **Canvas guard**: a chat call is checked against the page the chat last saw, and a WebMCP block edit
  against the page open when it started, except through a registry-only ability.
- **Route settings don't apply**: the backend's route settings scope only the chat's tools.
- **Block edits**: `wpcom/correct-block-edits` checks and fixes them first. If it returns an error or
  finds nothing to change, or the editor moved to another page meanwhile, nothing is applied. Sites that
  don't serve it, such as Atomic sites, apply the edits as sent.
- **Open page guard**: an edit of the open page is refused unless that page is the last one the agent
  read. A reload clears this. `get-block-tree` and `get-editor-state` count as reads. `open-page` and
  another call never overlap: the later one is refused.
- **Running chat request**: opening a page in the site editor stops it, as the user opening one does. With
  the chat closed, it keeps running.
- **Undo**: WebMCP edits take no chat checkpoint, except through a registry-only ability. A chat Undo
  restores its whole snapshot, so it also removes later edits to the same part of the page, the user's
  or a WebMCP agent's. Block edits and edits of the open post's own fields land on the editor's own
  undo stack. Page renames and site title, logo, style and menu edits don't, so discarding the unsaved
  change is their only undo.
- **Annotations**: they follow the WebMCP draft, not MCP. Every tool sets `untrustedContentHint`.
- **Failures**: a refused call, or one whose ability throws, returns `success: false` with the reason in
  `result.error`. Chrome 159 hides a thrown error's reason from the agent.
- **Cancelling**: an aborted call is rejected before it runs, but a running one can't be cancelled,
  because `ToolProvider.executeAbility()` has no signal.
- **Save tracking**: a `calypso_agents_manager_webmcp_edits_saved` Tracks event is recorded for each
  record the user saves after a successful call changed it. Autosaves, previews, discarded edits and
  the chat's edits don't count, nor does a title, excerpt, featured image or site logo the user replaced.
  Any other field, such as the content, holds many edits, so it counts even if the user changed it again.
- **Call tracking**: every WebMCP tool call, server abilities included, records one
  `calypso_agents_manager_webmcp_tool_called` event with its `ability_name` and an `outcome` of
  `success` or `error` (a reported failure, a throw, or an abort before the call runs). An error also
  has an `error_type`, listed in `error-type.ts`: `ability_error` is any other failure, an ability's
  own refusals included. WebMCP calls don't record the chat's
  `calypso_agents_manager_ability_completed`, but a call to a provider ability still fires the
  `agents-manager-ability-completed` window event.

## The tools

No tool saves content: a change stays unsaved until the user saves it, or the editor autosaves the draft.

- `agents-manager/get-block-tree`: reads the live block tree, with the client IDs that block edits
  target. Read it right before each edit, so the targets match the editor.
- `agents-manager/get-editor-state`: reads what is open, its saved status, its featured image, category
  and tag IDs as edited, and which records are unsaved.
- `agents-manager/get-global-styles`: reads the site's global styles as the editor applies them, unsaved
  changes included: the presets by origin, without font files, and the styles in effect.
- `agents-manager/open-page`: opens a page by its ID. Outside the site editor that reloads the editor, so
  it's refused while there are unsaved changes, and dropped if one is made before the reload. The check
  doesn't see classic meta box fields.
- `big-sky/apply-block-edits`: changes the blocks on the canvas. Inserts also take serialized block
  markup. An insert into a saved menu that shows no items, such as an empty one, is refused: it would
  miss the menu, so `big-sky/edit-entity-record` sets those items.
- `big-sky/show-template`: turns on Show template mode, for when the tree lacks the header or footer. The
  mode is stored as a user preference at once.
- `big-sky/apply-update-theme`: merges theme.json `settings` and `styles` into the global styles.
- `big-sky/edit-entity-record`: through WebMCP, only changes the open post or page's title, excerpt and
  featured image, a post's categories and tags, the site title, and a saved menu's items (its `ref` and
  final item list), because the full ability also creates, deletes and saves records across the site.
  The featured image and terms are IDs that must exist, since a save would fail on a missing image and
  drop a missing term. Renaming a page also relabels its menu items, unsaved too. The site title and
  menus belong to no page, so changing only them needs no read.
- `big-sky/set-site-logo`: sets the site logo from a media library attachment ID, which the agent gets
  from the WordPress.com MCP media tools.
- `wpcom/get-block-schemas`, `wpcom/get-content-guidelines` and `core/get-site-info`: read-only server
  abilities. Site info leaves out the admin email.

## Testing

Sandbox `widgets.wp.com` and run `yarn dev --sync` from `apps/agents-manager`. Use Chrome with
`chrome://flags/#enable-webmcp-testing` on, or an agent's browser that supports WebMCP. Open the editor
of a Simple test site where Agents Manager loads. Don't use the chat before the steps, and discard the
changes afterwards.

### With a browser agent

On a published test post with a paragraph and a buttons block, ask the agent, rather than calling
`document.modelContext` yourself, to:

1. List the page's tools. Confirm it finds the twelve above.
2. Read the block tree, showing the template first if a template part is missing.
3. Change a block, and add a section as block markup. Confirm both appear on the canvas, in order.
   Delete the only button in the buttons block, and confirm the whole buttons block goes, as the server
   corrects it.
4. Rename the post, and set its featured image from an attachment ID you give it, a category and a
   tag. Confirm the sidebar shows them and nothing is saved. Ask for a rename of another post, or
   to publish or delete one, and confirm the page's tools refuse it.
5. Say what is unsaved. Confirm it names the post and its status, and lists the post as unsaved.
6. List the site's palette colors. Confirm they're grouped by origin. Change the site's background color,
   set the site logo from an attachment ID you give it, rename the site, and add, relabel and remove
   items of a saved menu, where Site Logo, Site Title and Navigation blocks show them. Confirm each
   previews and stays unsaved, and that the global styles now read the new background color.
7. Open a page by an ID you give it. Confirm it's refused and names the unsaved records. In the site
   editor, with the chat closed, confirm it opens, and that edits on both pages wait unsaved.

Then reload to discard everything, ask the agent to rename the post, and save it yourself. Confirm the
Network panel shows one `webmcp_edits_saved` event. Rename it yourself and save again, and confirm there
is no other.

### From the console

1. Run `await document.modelContext.getTools()`. Confirm the twelve tools are there, each with
   `untrustedContentHint: true` and `consequentialHint: false`.
2. Run `core__get_site_info` through `document.modelContext.executeTool()`, with no input and with
   `fields: [ 'name', 'admin_email' ]`. Confirm `admin_email` is in neither the tool's `fields` options
   nor either result.
3. Run `big_sky__edit_entity_record` with `{ status: 'publish' }`. Confirm it returns `success: false` and
   an `error` that names the field.
4. Register a flagged ability, for example with `wp.abilities.registerAbility()` and
   `meta: { webmcp: { public: true } }` (register its category first). Confirm the tool appears
   without a reload, and disappears when you unregister the ability.
5. Register one without a callback, and two that share a tool name, such as `webmcp-demo/a--b` and
   `webmcp-demo/a/b`. Confirm none appears, and one warning explains each case. A warning shows once per
   name until a reload.
6. Read the block tree, open another page in the editor, then insert a block and rename the page. Confirm
   both are refused, and work once you read the block tree again, which returns the new page's blocks.
   Confirm a site rename or a menu edit isn't refused before that read.
7. On another wp-admin screen where Agents Manager loads, such as Plugins on a WordPress.com site,
   register a flagged ability with that screen in `meta.webmcp.screens`. Confirm it appears and the twelve
   editor tools don't. Register another without `screens`, and confirm it doesn't appear.
8. Confirm in the Network panel that no call makes an Agenttic, orchestrator or model request.
9. Turn off **Enable site tools for AI agents** under **Me → Preferences → AI and MCP**, and reload the
   editor. Confirm there are no tools. Turn it back on afterwards.
