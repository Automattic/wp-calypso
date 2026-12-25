# Login Analytics Events

This document outlines all the analytics events tracked during the login process, particularly for magic login flows.

## Magic Login Authentication Events

### `calypso_login_magic_authenticate_attempt`

**Description**: Tracks when a magic login authentication is attempted (either code or link)

**Properties**:

- `flow` (string|null): The client's login flow (e.g., gravatar flows)
- `token_type` (string): Either "code" or "link"

### `calypso_login_magic_authenticate_success`

**Description**: Tracks successful magic login authentication

**Properties**:

- `flow` (string|null): The client's login flow
- `token_type` (string): Either "code" or "link"

### `calypso_login_magic_authenticate_failure`

**Description**: Tracks failed magic login authentication attempts

**Properties**:

- `flow` (string|null): The client's login flow
- `token_type` (string): Either "code" or "link"
- `error_code` (number): HTTP status code of the error
- `error_message` (string): Error type/message

## Magic Code Verification Events

### `calypso_login_magic_code_submit`

**Description**: Tracks when user submits a magic code for verification

**Properties**:

- `code_length` (number): Length of the submitted verification code

## Email Link Events

### `calypso_login_email_link_submit`

**Description**: Tracks when user requests a magic login email

**Properties**:

- `flow` (string|null): The client's login flow
- `token_type` (string): Token type being requested

### `calypso_login_email_link_success`

**Description**: Tracks successful email link request

**Properties**:

- `flow` (string|null): The client's login flow
- `token_type` (string): Token type that was requested

### `calypso_login_email_link_failure`

**Description**: Tracks failed email link requests

**Properties**:

- `flow` (string|null): The client's login flow
- `token_type` (string): Token type that was requested
- `error_code` (string): Error code from the API
- `error_message` (string): Error message from the API

### `calypso_login_email_link_handle_click_view`

**Description**: Tracks when user views the email link handling page

**Properties**:

- `needs_confirmation` (boolean): Whether the user has to click to proceed. `false` means either the page logs in on its own (needs a link requested from this browser in the last 15 minutes, `client/state/login/magic-login/requested-links.ts`) or a logged-out non-paywall subscription confirmation redirects directly to `subscribe.wordpress.com` without logging in
- `bypassed_login` (boolean, optional): Set to `true` when a logged-out non-paywall subscription confirmation redirects straight to `subscribe.wordpress.com` without authenticating on WordPress.com

## General Login Events

### `calypso_login_success`

**Description**: Tracks overall successful login completion

**Properties**:

- `is_jetpack` (boolean): Whether this is a Jetpack login
- `is_magic_login` (boolean): Whether magic login was used
- `login_method` (string): The method used for login

### `calypso_login_sign_up_link_click`

**Description**: Tracks when user clicks a link from the login page to signup

**Properties**:

- `origin` (string): Which link was clicked
  - `login-footer`: the signup line below the buttons at 960px and up: "New here? Create an account" on the main login view, and "Don't have an account? Sign up" on the other login views
  - `login-layout`: "Create an account" in the top bar, everywhere else
  - `login-notice`: the notice shown when signup finds an existing account

Before the footer line existed, desktop clicks on the main login view reported `login-layout`.

### `calypso_login_logo_click`

**Description**: Tracks when user clicks the WordPress.com logo in the top bar, which links to the homepage (plain WordPress.com logins only)

**Properties**:

- `page` (string): The current route

### `calypso_signup_logo_click`

**Description**: Tracks when user clicks the WordPress.com logo in the top bar of the `/start/account` or `/setup/onboarding/user` signup screens, which links to the homepage

**Properties**:

- `page` (string): The current route (`/start/account` only)
- `flow` (string): The stepper flow (`/setup/onboarding/user` only)
- `step` (string): The stepper step (`/setup/onboarding/user` only)

## Social Account Events

These cover the screens between a social login and a connected account. Every event has `social_account_type` (string), the social login's service, such as `google` or `apple`.

When no WordPress.com account matches the social login:

- `calypso_login_social_no_account_create_click`: "Create an account"
- `calypso_login_social_no_account_log_in_click`: "I already have an account"
- `calypso_login_social_no_account_tos_link_click`: "Terms of Service"
- `calypso_login_social_no_account_privacy_link_click`: "Privacy Policy"

When the person logs in to the account that the social login will be connected to:

- `calypso_login_social_link_send_code`: A login code was requested. `is_resend` (boolean) is `true` for "resend the email" on the code step. The login form can send the first code on its own, without a click
- `calypso_login_social_link_use_password`: "Use your password instead"
- `calypso_login_social_link_use_code`: "Email me a code instead"
- `calypso_login_social_link_use_different_account`: "Use a different account"
- `calypso_login_social_link_code_success`: The code was right

`send_code`, `use_different_account` and `code_success` have `origin` (string): `social-link` for the screen that confirms the matching account, or `login-form` when no account matched and the person logs in to one they already have.

When the social login is connected to the account:

- `calypso_login_social_connect_button_click`: "Connect". Some services connect on their own, without this click
- `calypso_login_social_connect_success` and `calypso_login_social_connect_failure`: The result. `is_automatic` is `true` for a connection without a click, and `is_after_login` is `true` for one made on a second trip to the service after the login. Otherwise they are absent. A failure has `error_code` (string)
- `calypso_login_social_connect_retry_click`: "Try again" after a failure, or after a cancel at the service, which records no failure event
- `calypso_login_social_connect_skip_click`: "Continue without connecting" after a failure or a cancel
- `calypso_login_social_connect_error_continue_click`: "Continue" in the notice for a connection the server no longer accepts. `error_code` (string) is the server's error

## ChatGPT and Claude connections

### `calypso_mcp_oauth_login_step`

Use this event to follow one connection through login or signup. A person can start in ChatGPT and sign in with Google. In that case, `integration` stays `chatgpt` and `method` changes to `google`.

- Match `integration` and `attempt_id` to a validated server start within its 15-minute window. A browser hint alone cannot establish a start. The ID can link activity before and after sign-in.
- When signup sends someone to login, Stepper can send the current page or the next step. Match its signup URL and the live attempt in the destination. An ordinary signup from `/start/account` can leave a previous destination in the tab. The Stepper signup form saves its full user URL, which can include a locale.
- On a provider return that uses `login_redirect_to` or `signup_redirect_to`, require a matching departure from the same tab. With analytics enabled, `mcp_oauth_handoff` stores only the departure expiry and a SHA-256 digest of the provider, connector, attempt ID and expiry. Each departure replaces or clears it. Check the digest against the saved destination and use the earlier expiry. Without a match, leave the callback unattributed.
- When the browser reports a reload or a history traversal, skip attribution from a saved login or signup destination. An earlier callback can reopen after a different connection has left for the same provider. A callback pasted into the address bar looks like a fresh navigation.
- Count `login_visible` and `signup_visible` when the form appears. A form mounted behind a spinner adds no view. An automatic `provider_handoff` needs no `method_selected` event.
- A provider return, a successful code exchange and a completed sign-in are separate steps. A successful `social_login` can still require a second factor. Check the server events for a signed-in return, consent and token redemption.
- Count a retry on the same attempt once per transition. Keep a switch to another method separate from a failure. A missing event can reflect consent preferences, expiry, a new tab or a redirect. It cannot establish a cancellation.

Use [the step recorder](../lib/login/mcp-oauth-step.ts) for the allowed `step` and `result` pairs and the optional `reason`. Use `unknown` when the method, entry or path is unclear. Keep URLs, credentials, provider responses and free-form error messages out of the event.

## Event Flow

1. **Email Request**: `calypso_login_email_link_submit` → `calypso_login_email_link_success`/`calypso_login_email_link_failure`
2. **Link Click**: `calypso_login_email_link_handle_click_view`
3. **Code Entry** (if applicable): `calypso_login_magic_code_submit`
4. **Authentication**: `calypso_login_magic_authenticate_attempt` → `calypso_login_magic_authenticate_success`/`calypso_login_magic_authenticate_failure`
5. **Final Success**: `calypso_login_success`

## Implementation Files

- **Email requests**: `client/state/data-layer/wpcom/auth/send-login-email/index.js`
- **Authentication**: `client/state/login/magic-login/actions.js`
- **Code verification**: `client/login/magic-login/verify-login-code.jsx`
- **Final login**: `client/state/login/actions/reboot-after-login.ts`
