# @automattic/agents-manager

AI agent manager for WordPress and Calypso.

## Installation

An internal workspace package, not published to npm — add `@automattic/agents-manager` as a dependency in the consuming `wp-calypso` workspace (used by Calypso, the Dashboard, `apps/agents-manager`, Help Center and Image Studio).

## Usage

### Basic integration

The main component is `AgentsManager`. It handles agent initialization, session management, and UI rendering.

```tsx
import AgentsManager from '@automattic/agents-manager';

function MyApp() {
	const site = { ID: 456, domain: 'example.com', URL: 'https://example.com' };

	return (
		<AgentsManager
			sectionName="dashboard"
			site={ site }
			currentSiteId={ site.ID }
			currentRoute="/dashboard"
		/>
	);
}
```

### External providers

Plugins register provider modules through the PHP filter `agents_manager_agent_providers` (Jetpack's `agents-manager` package). The entries reach the client as `agentsManagerData.agentProviders`, and Agents Manager imports them.

See `src/extension-types.ts` for the tool and context provider interfaces, and `LoadedProviders` in `src/utils/load-external-providers.ts` for everything else a provider module can export: suggestions, markdown components and extensions, an interactive UI catalog, chat components, message transforms, task updates, abilities setup, checkpoint hooks, site-build utilities and capabilities.

### Opening and closing the chat

Use the chat actions, imported from their own file so that the button doesn't load the whole chat. They respect the minimized state and a host's `chatPresentation`, which writing to the store directly would skip.

```tsx
import {
	closeAgentsManagerChat,
	isAgentsManagerChatVisible,
	openAgentsManagerChat,
} from '@automattic/agents-manager/src/utils/chat-actions';
import { __ } from '@wordpress/i18n';

function ToggleAgentButton() {
	const toggle = () =>
		isAgentsManagerChatVisible() ? closeAgentsManagerChat() : openAgentsManagerChat();

	return (
		<button type="button" onClick={ toggle }>
			{ __( 'Toggle Agent' ) }
		</button>
	);
}
```

`AGENTS_MANAGER_STORE` holds the saved UI preferences (`getAgentsManagerState()`). Its `isOpen` is the saved preference, not the effective state; use `isAgentsManagerChatVisible()` for that.

A host that renders its own AI chat entry button reads `useAiChatEntryState()` for `isChatVisible`, and wraps its label text in `<AiChatEntryLabel>`, which shows it only while the chat is hidden.

### Dedicated AI experiences

A host that owns a dedicated AI experience can set the [document-scoped presentation configuration](src/hooks/custom-actions/README.md#document-scoped-presentation) before loading Agents Manager, to keep the chat open and hide the wp-admin and editor entry toggles. The chat state APIs report the effective open state, and close requests are ignored while `dismissible` is `false`.

### Teaser

In the block editor of a site that cannot use the agent yet, Jetpack loads the `agents-manager-gutenberg-teaser` bundle (`apps/agents-manager`) instead of the chat. It renders `AgentTeaser` from `src/components/teaser-dock`: the agent's entry buttons and panel, with an upgrade prompt where the chat would be. It reads `agentsManagerData.teaser`:

| Field        | Type                | Description                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `upgradeUrl` | `string`            | Where the upgrade button goes. Without it, the bundle renders nothing. Its `redirect_to` and `cancel_to` return to the address the page loaded at; in the Site Editor, which changes page without a reload, the bundle rebuilds both for the address the user is on, keeping the parameters only `redirect_to` has. The host keeps those parameters off `cancel_to`, even when the page was opened with one. |
| `variation`  | `string` (optional) | The experiment arm, sent as `variation` on the teaser's Tracks events.                                                                                                                                                                                                                                                                                                                                       |
| `videoUrl`   | `string` (optional) | The demo video, which the play button opens in a dialog that plays it muted, on a loop, without controls; the controls appear only if it can't play or gets paused. Absent or empty hides it.                                                                                                                                                                                                                |
| `posterUrl`  | `string` (optional) | The still behind the play button, and the video's poster in the dialog. Absent or empty leaves the browser's default (usually the first frame).                                                                                                                                                                                                                                                              |
| `tourUrl`    | `string` (optional) | Where “Watch the full tour” goes, in a new tab. Absent or empty hides it.                                                                                                                                                                                                                                                                                                                                    |

Where `agentsManagerData.teaser` is set, `AGENTS_MANAGER_STORE` neither reads nor saves any of the user's saved preferences (open, docked, minimized and the floating position), which they share across all their sites.

### Window API

Agents Manager exposes a `window.__agentsManagerActions` API and window events, to control the chat from outside its React tree: a host app, legacy code or a separate bundle. See `src/hooks/custom-actions/README.md`.

### URL parameters

The host page URL can carry these query parameters:

| Parameter       | Description                                                                                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai-open`       | `ai-open=true` opens the chat (docked or undocked) on page load, e.g. for links from emails. Stripped from the URL after being applied.                                                            |
| `agent`         | Overrides the agent ID, for testing (e.g. `?agent=wpcom-workflow-support_chat`). Ignored when the host passes an `agentId` prop.                                                                   |
| `version`       | Overrides the agent version, for testing (e.g. `?version=1.0.25`).                                                                                                                                 |
| `am_credits`    | Seeds a mock site credits balance as a percentage, for demos and testing on pages without a site, outside Reader Chat (e.g. `?am_credits=55`).                                                     |
| `am_plan`       | With `am_credits`, the mock plan: `paid`, or `free` (the default).                                                                                                                                 |
| `wp-agent-chat` | The orchestrator session to resume, handed off by a same-tab link from another origin (e.g. wp-admin to Calypso) so the conversation continues there. Stripped from the URL, with `wp-agent-site`. |
| `wp-agent-site` | The handed-off session's site. The session resumes only on pages for that site, and is stored for it otherwise.                                                                                    |

## API reference

### `AgentsManager` props

| Prop                             | Type                                   | Description                                                                                                              |
| -------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `sectionName`                    | `string`                               | The name of the current section (e.g. `wp-admin`, `gutenberg`).                                                          |
| `currentUser`                    | `CurrentUser` (optional)               | Current user (from `@automattic/data-stores`). Sets `isLoggedIn`.                                                        |
| `isA11n`                         | `boolean` (optional)                   | Whether the user is an Automattician, for Tracks. Only needed on pages without a server-injected `isA11n`.               |
| `site`                           | `AgentsManagerSite \| null` (optional) | The selected site object (from `@automattic/data-stores`).                                                               |
| `currentRoute`                   | `string` (optional)                    | The current route path.                                                                                                  |
| `currentSiteId`                  | `number` (optional)                    | The ID of the selected site. When set, chat state is scoped to this site. When omitted, uses a shared "no-site" context. |
| `agentId`                        | `string` (optional)                    | Explicit agent ID supplied by the host.                                                                                  |
| `zendeskConversationTags`        | `string[]` (optional)                  | Zendesk conversation tags to apply when a new support conversation is created.                                           |
| `zendeskSmoochIntegrationKey`    | `string` (optional)                    | Index selecting a dedicated Smooch integration for new support conversations (e.g. `woo`).                               |
| `zendeskTicketProductFieldValue` | `string` (optional)                    | Zendesk Product ticket-field value to apply to new support conversations.                                                |
| `isInternalOnly`                 | `boolean` (optional)                   | Shows an "A8C Only" badge in the chat header when the current screen enables the agent for internal users only.          |
| `hasMasterbarAiChatButton`       | `boolean` (optional)                   | Whether the host's masterbar renders the AI chat button, so the chat minimizes to it instead of a floating bubble.       |

### Exports

Besides the default `AgentsManager` component:

- **Chat**: `AGENTS_MANAGER_STORE`.
- **Feedback**: `submitFeedback`, `rateMessage` and the `FeedbackInput` component.
- **Site credits**: the balance, purchase links, notices and Tracks values other chats share with the dock ([`SITE-CREDITS.md`](./SITE-CREDITS.md)).
- **Other**: `getAgentsManagerInlineData()` for the server-injected `agentsManagerData`.

An entry button outside the chat imports what it needs from `src`, as the Dashboard's does: the chat actions above, `AiChatEntryLabel` from `src/components/ai-chat-entry-label` and `recordAgentsManagerTracksEvent` from `src/utils/tracks`.

Types:

```tsx
import type {
	Ability,
	ToolProvider,
	ContextProvider,
	ClientContextType,
	BaseContextEntry,
	ContextEntry,
	Suggestion,
	CreditsStatus,
	CreditsAccess,
	CreditsCtaType,
	CreditsPurchaseAction,
	CreditsPurchaseKind,
	CreditsPurchaseLink,
	CreditsPurchaseOptions,
} from '@automattic/agents-manager';
```

`Ability` and `Suggestion` are re-exported from `@wordpress/abilities` and `@automattic/agenttic-ui`, which own their shapes. The provider interfaces are documented in `src/extension-types.ts`.

## Interactive chat surfaces

The agent can show buttons, forms and pickers in the chat. [`@automattic/ai-ui-renderer`](../ai-ui-renderer/README.md) renders them and holds only the basic or shared components; each chat's own components live in its project, such as Agents Manager, WooCommerce AI or the Jetpack AI sidebar. See [`src/interactive-ui/README.md`](./src/interactive-ui/README.md) for how it works.

## Development

Calypso, the Dashboard and `apps/agents-manager` import `src/` directly (`calypso:src`), so no build is needed during development. See `AGENTS.md` → Testing for tests, type-checks, lint and sandbox testing. `yarn build`, `yarn watch` and `yarn clean`, run in this package, only manage `dist/`.

## License

GPL-2.0-or-later
