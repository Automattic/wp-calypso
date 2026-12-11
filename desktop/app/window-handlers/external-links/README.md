# External Links

Hooks into the `will-navigate` events and `setWindowOpenHandler` to override Calypso behavior.

The following rules are applied:

- Requests to open a new window (`target="_blank"` links, `window.open()`) for an `http:` or `https:` URL load in the main view instead
- Requests for any other scheme (`file:`, `javascript:`, `data:`, …) are dropped
- A blank window request (e.g. Post Preview) uses the last hovered link instead, under the same rules
- The Google social login popup is allowed to open a new Electron window
