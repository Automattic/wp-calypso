/**
 * Global type declarations for the Agents Manager package.
 */

/**
 * Text domain placeholder, replaced at build time by webpack's DefinePlugin
 * with `'default'`. Must be used as the bare identifier (not a quoted
 * `__i18n_text_domain__` string) so DefinePlugin can substitute it — a quoted
 * literal is never rewritten and resolves to a dead text domain at runtime,
 * leaving strings untranslated. Matches the convention in other Calypso
 * packages (help-center, odie-client, components, …).
 */
declare const __i18n_text_domain__: string;

/**
 * `agentsManagerData` is set as a global const via wp_add_inline_script
 * in Jetpack's Agents Manager feature.
 *
 * `agentProviders` entries may be URL strings (dynamically imported as ES
 * modules) or already-loaded `LoadedProviders` objects with the same shape.
 * A provider's stable ID is read from the loaded module's `providerId` export.
 */
declare const agentsManagerData:
	| {
			agentProviders?: ( string | import( './utils/load-external-providers' ).LoadedProviders )[];
			agentId?: string;
			/** Dev/internal context (localhost, jurassic, proxied a11ns, internal Atomic). Drives `is_test`. */
			isDevMode?: boolean;
			/** Whether the site has AI credits metering. Absent until the host sets it, then the balance read decides. */
			isMetered?: boolean;
			/** Whether the current request is attributed to an Automattician for tracking. */
			isA11n?: boolean;
			/**
			 * The site's own usage-tracking opt-in, where the host has one (a WooCommerce
			 * store's). `false` stops every Tracks event; absent means allowed. Also sent
			 * in the client context, where only `true` lets the orchestrator record events.
			 */
			isTrackingAllowed?: boolean;
			/** Whether the site is WordPress.com-hosted (Simple/WoA). */
			isWpcomPlatform?: boolean;
			/** The deployed bundle build, as `{variant}:{version}`. */
			version?: string;
			/** The host section the chat runs in, e.g. `wp-admin` or `gutenberg`. */
			sectionName?: string;
			/** The site's canonical identity; injected on wp-admin only. */
			site?: { ID?: number; domain?: string };
			/** Whether Settings → Guidelines exists for this user. Absent on hosts that predate the flag. */
			hasGuidelines?: boolean;
			emptyViewHeading?: string;
			emptyViewHelp?: string;
			/**
			 * Set where the site hasn't used the agent yet: the empty view then offers a button
			 * that sends `prompt` as the user's first message. Each text falls back to this
			 * package's own wording.
			 */
			agentIntro?: {
				heading?: string;
				description?: string;
				buttonLabel?: string;
				note?: string;
				prompt?: string;
				tourUrl?: string;
				upgradeUrl?: string;
				upgradeDescription?: string;
				upgradeLabel?: string;
				upgradeNote?: string;
			};
			/** Set where Big Sky is enabled; AM then sends Big Sky's page context and shows AM's editor suggestions. */
			bigSkyEnabled?: boolean;
			/** Set by Jetpack where the Jetpack AI sidebar loads; it then offers its own text and image actions. */
			jetpackAiSidebar?: { enabled?: boolean };
			/** Set where the site cannot use the agent yet and loads the teaser bundle instead of the chat. */
			teaser?: import( './components/teaser-dock/types' ).AgentTeaserData;
	  }
	| undefined;

declare module '@wordpress/block-editor' {
	import type { StoreDescriptor } from '@wordpress/data';
	interface BlockEditorSelectors {
		getSelectedBlock(): {
			clientId: string;
			name: string;
			attributes?: {
				content?: {
					text?: string;
				};
			};
		} | null;
	}

	interface BlockEditorActions {
		clearSelectedBlock(): void;
	}

	export const store: StoreDescriptor< BlockEditorSelectors, BlockEditorActions >;
	export const BlockIcon: React.ComponentType< { icon: unknown } >;
}

/**
 * Chat state returned by `getChatState()`.
 */
interface AgentsManagerChatState {
	isOpen: boolean;
	isDocked: boolean;
	floatingPosition: string;
}

type AgentsManagerExternalContextDelivery = 'next-message' | 'conversation';

interface AgentsManagerExternalContextEntry {
	id: string;
	type?: string;
	source?: string;
	title?: string;
	description?: string;
	data?: unknown;
	delivery?: AgentsManagerExternalContextDelivery;
	createdAt?: string;
}

interface AgentsManagerExternalContextCardAction {
	id?: string;
	label: string;
	prompt?: string;
	type?: 'prefill' | 'submit';
}

interface AgentsManagerExternalContextCard {
	id: string;
	/**
	 * IDs of context entries linked to this card. Dismissing the card or
	 * consuming any linked entry cleans up both sides. A card may reference
	 * multiple entries when its body aggregates data from several sources.
	 */
	contextEntryIds?: string[];
	/**
	 * Publisher-owned card body. AM renders this inside the card frame
	 * and only adds the dismiss button and actions row.
	 */
	body: import( 'react' ).ReactNode;
	actions?: AgentsManagerExternalContextCardAction[];
	createdAt?: string;
}

/**
 * Public API shape exposed on `window.__agentsManagerActions`.
 */
interface AgentsManagerActions {
	getChatState: () => Promise< AgentsManagerChatState >;
	getSessionId: () => string;
	/** The `tab_id` the chat's Tracks events carry, so a host's events can join on it. */
	getTabId?: () => string;
	/** The current turn's `turn_id`, or '' before the first send, so a host's requests can name the turn behind them. */
	getTurnId?: () => string;
	/** The id the agent knows a block by, so a host can name the block to it. */
	getAgentBlockId?: ( clientId: string ) => string;
	/**
	 * Records a Tracks event in the `jetpack_big_sky_` family with its base
	 * props. `eventName` includes the family prefix.
	 */
	recordBigSkyTracksEvent?: (
		eventName: import( './utils/tracks' ).BigSkyEventName,
		props?: Record< string, unknown >
	) => void;
	setChatOpen: ( isOpen: boolean ) => void;
	setChatDocked: ( isDocked: boolean ) => void;
	setChatEnabled: ( isEnabled: boolean ) => void;
	setChatCompactMode: ( isCompact: boolean ) => void;
	setChatDesktopMediaQuery: ( query: string ) => void;
	setChatInput?: ( value: string ) => void;
	submitChatMessage?: ( message?: string ) => Promise< void >;
	setContextEntry: ( entry: AgentsManagerExternalContextEntry ) => void;
	removeContextEntry: ( id: string ) => void;
	setContextCard: ( card: AgentsManagerExternalContextCard ) => void;
	removeContextCard: ( id: string ) => void;
	setSiteEditorAction: ( name: string, value: string | number | boolean | null ) => void;
	chatNavigate: import( 'react-router-dom' ).NavigateFunction;
	resumeChat: () => void;
	isChatVisible: () => boolean;
	isCompactMode?: boolean;
	isChatEnabled?: boolean;
	desktopMediaQuery?: string;
	/**
	 * Set to `true` once the actions API is fully populated and safe to call.
	 * Hosts that load after Agents Manager can check this flag synchronously
	 * instead of waiting for the `agents-manager-ready` event.
	 */
	isReady?: boolean;
}

/**
 * Extend Window interface for cross-bundle data sharing.
 */
interface Window {
	/** Host configuration set before loading Agents Manager; applies to this document only. */
	__agentsManagerConfig?: {
		chatPresentation?: {
			/** Allow closing or minimizing the chat. Defaults to true. */
			dismissible?: boolean;
			/** Show wp-admin and editor toolbar chat toggles. Defaults to true. */
			showEntryPoints?: boolean;
		};
	};
	__agentsManagerActions?: AgentsManagerActions;
	/** WordPress's visual editor, on wp-admin screens that have one. */
	tinymce?: { editors?: Array< { isDirty: () => boolean } > };
	/** WordPress's media uploader, on wp-admin screens that have one: the files still uploading. */
	wp?: { Uploader?: { queue?: { length: number } } };
	/** Build commit injected by Calypso's server-rendered document; absent on widgets.wp.com bundles. */
	COMMIT_SHA?: string;
	/** WordPress's current admin screen id, e.g. `woocommerce_page_wc-admin`; set on wp-admin pages. */
	pagenow?: string;
	/** Big Sky injects this on editor surfaces. Narrowed to the fields AM consumes. */
	bigSkyInitialState?: {
		bigSkyVersion?: string;
		isFreeTrial?: string;
		isDevMode?: string;
		currentScreen?: { screen?: string };
	};
}
