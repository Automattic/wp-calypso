# Permissions

Electron grants every web permission (clipboard read, camera, microphone, location, notifications…) to any page unless the app handles the request, and links to other sites open inside the app. This handler denies permissions by default on the default session, which the main view, popups and the print window share.

- Clipboard writes and fullscreen are allowed for every page, as browsers allow them without a prompt.
- Notifications are allowed only for Calypso and the Dashboard (`wordpress.com` and `my.wordpress.com`, or the `WP_DESKTOP_BASE_URL` origin when it is set), the same pages `lib/trusted-sender` lets use the IPC bridge.
- Links that open another app are allowed only for `mailto:`, `tel:` and `sms:`.
- Everything else, including camera, microphone, location, clipboard read and USB/HID/serial devices, is denied.
