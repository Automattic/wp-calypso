# Notifications

The _**notifications panel**_ (also known as "masterbar notifications" and "the bell notifications") is a cross-environment app that runs directly inside of Calypso and in an `iframe` on WordPress.com sites which aren't Calypso.

This module is where the code for the notifications panel lives. Calypso views are imported as normal `node` imports while the `iframe` version is served from `https://wordpress.com/widgets/notifications/` or from the legacy URL `https://widgets.wp.com/notifications/`.

This code is developed in the calypso monorepo at <https://github.com/Automattic/wp-calypso/tree/trunk/apps/notifications>.

## Building and developing

Most work on the notifications panel should happen in Calypso the same way other Calypso changes are developed.
That is, you can work in these files and rely on the normal Calypso dev server.
**However** things are often different inside the `iframe` in unexpected ways and so we need to verify that any changes apply properly in both environments.

TeamCity generates notifications panel build artifacts on every commit that it processes. You can find the last one in the PR checks by searching for `Notifications (WPCom Plugins)` then clicking the `artifacts` tab (requires access to the A8C TeamCity instance).

Alternatively you can manually build the app with `yarn` and pass `--sync` to sync to your sandbox automatically (requires your to configure an alias called `wpcom-sandbox` in `~/.ssh/config`):

1. `yarn dev --sync` to sync a dev build to your sandbox;
1. `yarn build --sync` to sync a production build to your sandbox.

You will also need to sandbox the `widgets.wp.com` domain.

```bash
# Builds files and places them in `apps/notifications/dist`
cd apps/notifications
yarn build
```

You will need to follow the directions in the Field Guide to deploy these artifacts.

## iframe communication

When running in an iframe communication with the parent frame occurs through a `postMessage()` exchange.

Messages we handle from the notifications iframe have the form:

```js
const obj = {
	type: 'notesIframeMessage',
	action: action,
	//... other properties depending on action ...
};
```

- `togglePanel`: This is a message from the client that the panel open state
  should be toggled. For example, the user may have pressed the ESC key, which
  means we should close the panel.

- `iFrameReady`: The client sends this message when it's code has loaded and
  it is ready to begin polling for notifications.

- `renderAllSeen`: A message to indicate that the user has seen all
  notifications (so we can clear the new notifications indicator).

- `widescreen`: The client is requesting that it's frame width be changed. We
  use this to set the appropriate classes so the notifications frame is rendered
  wider when the user clicks into the detail view of a note or narrower when
  they close the detail view. When receiving this action, there will be a
  boolean property `widescreen` indicating if widescreen mode should be on or
  not.

- `render`: Client sends this when the number of new notes changes. The property
  `num_new` will indicate the number of new notes available (possibly 0). The
  type of the latest note will also be available as a string in `latest_type`.

### Clipped full-page app iframe

The standalone app advertises `supportsIframeClipping: true` in `iFrameReady`.
A supporting parent gives the iframe and its wrapper the full visible viewport,
including the toolbar, then sends `{ action: 'clipReady' }`. All messages retain
`type: 'notesIframeMessage'` and the existing JSON transport.

The iframe viewport never changes with selection. Its existing media queries
choose side-by-side details at 960px and Back navigation below that breakpoint.
The child reports the visible panel, floating menus, tooltips, and slide bounds as
pixel insets from the iframe viewport:

```js
{ action: 'panelInsets', top: 0, left: 816, right: 0, bottom: 0 }
```

The parent validates finite nonnegative insets and applies
`clip-path: inset(toppx rightpx bottompx leftpx)` to the iframe itself. The four
values include a small shadow margin. Outside that rectangle, real clicks reach
the parent. Full-page wrappers must not intercept these clicks. During browsing,
do not make the parent inert, lock its scrolling, or use a modal parent dialog.
The child also disables its panel-wide tab trap in this mode.

Bounds are measured when content, layout, or viewport size changes. Measurements
are batched into animation frames and unchanged messages are omitted. Active
pane/popover animations are followed until they finish. The initial measurement
runs without waiting for an animation frame, since a fully clipped iframe can be
throttled. Keep the iframe full-size while awaiting the first panel insets; a
fully clipped frame must not be hidden with `display: none` while measuring.

Confirmation uses a separate handshake, without resizing the iframe:

1. Child sends `{ action: 'clipModal', open: true, requestId }`.
2. Parent removes clipping, makes the underlying page inert, locks its scrolling,
   then sends `{ action: 'clipModalReady', requestId }`.
3. Child mounts its existing modal only after the matching acknowledgement. The
   modal supplies the full-page backdrop; do not add another backdrop.
4. On close or unmount, child sends `{ action: 'clipModal', open: false, requestId }`.
   Parent restores the latest panel insets and the previous inert/scroll state.

While a modal is open, store new panel insets without applying them. Ignore stale
modal acknowledgements and requests for a hidden/obsolete frame. Existing
`togglePanel` messages handle showing and dismissal. Hiding the iframe or tearing
it down must also restore parent state. Escape closes the modal first, then the
panel; outside the clipped panel, clicks act on the parent without forwarding.

Validate message type, source window and origin; send to the known iframe origin.
Ignore legacy `widescreen` sizing after negotiating clipping. Without `clipReady`,
the child reports no insets and opens modals normally. The previous
`supportsFullPageOverlay` / `overlayReady` contract is retained for hosts already
using it. Older clients and v1/v2 hosts keep their existing behavior.

This mode requires both parent and child changes. Deploy a parent that gates
clipping on `supportsIframeClipping` before deploying the new child. See the
companion patch referenced in the pull request.

## Standalone app features

`NotificationApp`, `NotificationsInbox`, and `AppProvider` share a `features` object with `viewSettings`,
`markAsUnread`, `markAllAsRead`, `fullView`, `expandedActions`, and
`navigationShortcuts` booleans. Only navigation shortcuts default to true. The host supplies
`onOpenFullView` separately to choose where the full view opens.

When the host supplies the `features` query parameter, the standalone app uses
only the listed flags (`view-settings`, `full-view`, `mark-as-unread`, and
`mark-all-as-read`) and skips the membership request. An explicit `features=`
disables all four. `view-settings` enables the simplified layout and requests
`note_context` from the first fetch.

When the parameter is absent, the standalone app requests `/read/teams` as soon
as the API client is ready. Rendering and the iframe-ready message proceed
immediately. The panel enables full view, mark as unread, and mark all as read
in place if the request confirms `a8c` membership. All four flags stay disabled
for other users and on lookup failure. Dashboard and Reader keep their own flags.
