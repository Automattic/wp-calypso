/**
 * Reader Chat Entry Point
 *
 * Loads the Agents Manager chat UI for blog readers (logged-out visitors).
 * Reads config from window.JetpackReaderChatConfig, mounts to #jetpack-reader-chat.
 *
 * IMPORTANT: Dependency extraction only emits the cache-busting asset manifest.
 * Externalization is disabled, so React, WordPress data, and all other WP packages
 * are bundled inline. This makes the bundle safe to load on the frontend where
 * WordPress's script loader is absent.
 */

/* global __i18n_text_domain__ */

import './config';
import AgentsManager, { AGENTS_MANAGER_STORE } from '@automattic/agents-manager';
import { createCalypsoAuthProvider } from '@automattic/agents-manager/src/auth/calypso-auth-provider';
import { wasReaderChatLeftOpen } from '@automattic/agents-manager/src/utils/reader-chat-open-state';
import { hasAgentticTranslations, loadAgentticTranslations } from '@automattic/agenttic-ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { dispatch, select, subscribe } from '@wordpress/data';
import { useState, useEffect } from '@wordpress/element';
import { __, setLocaleData, sprintf } from '@wordpress/i18n';
import { createRoot } from 'react-dom/client';

/**
 * Push a Tracks event onto the global _tkq queue.
 *
 * Equivalent to @automattic/calypso-analytics' recordTracksEvent but
 * without the 23MB of transitive deps (getCurrentUser, super-props,
 * tracking prefs, event-name validation, etc.) that would bloat this
 * public-facing blog bundle. The queue is drained by stats.js / the
 * Tracks library if/when it loads on the page — and on blogs where
 * it doesn't load, events simply stay queued with no ill effect.
 * @param {string} eventName Must start with an allowed source prefix
 *                           (e.g. 'jetpack_...') to be accepted by Tracks.
 * @param {Object} [props]   Flat property bag. Nested objects are not
 *                           supported by Tracks — keep values scalar.
 */
function recordTracksEvent( eventName, props ) {
	if ( typeof window === 'undefined' ) {
		return;
	}
	window._tkq = window._tkq || [];
	window._tkq.push( [ 'recordEvent', eventName, props || {} ] );
}

const queryClient = new QueryClient();

/**
 * Reset inherited styles from the host theme. Blog themes often set a
 * serif body font that cascades into the chat UI and makes it look
 * foreign. Scoping font-family and line-height to the mount node
 * restores the AgentsManager's intended look without affecting the
 * rest of the page.
 */
function injectScopedReset() {
	if ( document.getElementById( 'jetpack-reader-chat-reset' ) ) {
		return;
	}
	const style = document.createElement( 'style' );
	style.id = 'jetpack-reader-chat-reset';
	style.textContent = `
		#jetpack-reader-chat,
		#jetpack-reader-chat *,
		.agents-manager-chat,
		.agents-manager-chat *,
		.components-popover,
		.components-popover * {
			font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", Arial, sans-serif !important;
		}
		/*
		 * Form controls don't inherit font-family by default — browsers
		 * apply UA styles. The * selector above is unreliable across
		 * browsers for input/textarea/button, so target them explicitly
		 * to match the display text.
		 */
		#jetpack-reader-chat input,
		#jetpack-reader-chat textarea,
		.agents-manager-chat input,
		.agents-manager-chat textarea {
			font-family: inherit !important;
			font-size: inherit !important;
			letter-spacing: inherit !important;
			text-transform: none !important;
		}
		#jetpack-reader-chat button,
		.agents-manager-chat button {
			font-family: inherit !important;
			text-transform: none !important;
		}
		#jetpack-reader-chat input::placeholder,
		#jetpack-reader-chat textarea::placeholder,
		.agents-manager-chat input::placeholder,
		.agents-manager-chat textarea::placeholder {
			letter-spacing: inherit !important;
			text-transform: none !important;
		}
		/*
		 * Themes often give inputs/textareas thick borders that leak
		 * into the chat composer. Reset them to let the AgentsManager's
		 * own focus ring show through.
		 */
		#jetpack-reader-chat input,
		#jetpack-reader-chat textarea,
		.agents-manager-chat input,
		.agents-manager-chat textarea {
			border: 0 !important;
			outline: 0 !important;
			box-shadow: none !important;
			background: transparent !important;
		}
		#jetpack-reader-chat,
		.agents-manager-chat {
			font-size: 16px !important;
			line-height: 1.5 !important;
			color: #1e1e1e !important;
		}
		/*
		 * The .agenttic widget's sizes are derived from --base-font-size. Some blog
		 * themes set html { font-size: 62.5%; }, which shrinks every rem in
		 * the widget. Pin the wrapper and widget base to px so inherited em
		 * text and rem-derived spacing do not inherit the host page's scale.
		 */
		.agents-manager-chat .agenttic {
			--base-font-size: 16px !important;
		}
		.agents-manager-chat .components-button {
			-webkit-appearance: none !important;
			appearance: none !important;
			font-family: inherit !important;
			font-size: inherit !important;
			font-weight: 400 !important;
			letter-spacing: normal !important;
			line-height: normal !important;
			text-decoration: none !important;
			text-transform: none !important;
		}
		.agents-manager-chat .components-button.has-icon:not(.components-dropdown-menu__menu-item) {
			align-items: center !important;
			background: transparent !important;
			border: 0 !important;
			border-radius: 4px !important;
			box-shadow: none !important;
			color: var( --color-foreground, #1e1e1e ) !important;
			display: inline-flex !important;
			justify-content: center !important;
			margin: 0 !important;
		}
		.agents-manager-chat .agents-manager-chat-header .components-button.has-icon:not(.components-dropdown-menu__menu-item),
		.agents-manager-chat .agents-manager-copy-action-button.components-button.has-icon {
			cursor: pointer !important;
			height: 32px !important;
			padding: 6px !important;
			width: 32px !important;
		}
		.agents-manager-chat .agents-manager-chat-header .components-button.has-icon:not(.components-dropdown-menu__menu-item):hover:not(:disabled):not([aria-disabled="true"]),
		.agents-manager-chat .agents-manager-copy-action-button.components-button.has-icon:hover:not(:disabled):not([aria-disabled="true"]) {
			background: var( --color-muted, rgba( 0, 0, 0, 0.06 ) ) !important;
		}
		.agents-manager-chat-header__menu-popover {
			--color-foreground: #1e1e1e;
			font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", Arial, sans-serif !important;
			font-size: 13px !important;
			line-height: 1.4 !important;
			color: var( --color-foreground, #1e1e1e ) !important;
		}
		.agents-manager-chat-header__menu-popover .components-button,
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item {
			-webkit-appearance: none !important;
			appearance: none !important;
			background: transparent !important;
			border: 0 !important;
			box-shadow: none !important;
			color: var( --color-foreground, #1e1e1e ) !important;
			font-family: inherit !important;
			font-size: inherit !important;
			font-weight: 400 !important;
			letter-spacing: normal !important;
			line-height: inherit !important;
			text-decoration: none !important;
			text-transform: none !important;
		}
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item,
		.agents-manager-chat .agents-manager-chat-header .components-dropdown-menu__menu .components-dropdown-menu__menu-item {
			align-items: center !important;
			border: 1px solid transparent !important;
			border-radius: 4px !important;
			box-sizing: border-box !important;
			cursor: pointer !important;
			display: flex !important;
			gap: 4px !important;
			height: 32px !important;
			justify-content: flex-start !important;
			padding: 6px 8px !important;
			text-align: left !important;
			white-space: nowrap !important;
			width: 100% !important;
		}
		.agents-manager-chat .agents-manager-chat-header .components-dropdown-menu__menu .components-dropdown-menu__menu-item {
			margin: 0 !important;
			max-width: none !important;
		}
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item:hover:not(:disabled):not([aria-disabled="true"]),
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item:focus-visible:not(:disabled):not([aria-disabled="true"]) {
			background: #e9e9e9 !important;
			color: var( --color-foreground, #1e1e1e ) !important;
			outline: none !important;
		}
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item[aria-disabled="true"],
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item:disabled {
			background: transparent !important;
			color: #949494 !important;
			cursor: default !important;
		}
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item svg:not([stroke]) {
			fill: currentColor !important;
		}
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item svg[stroke]:not([fill]) {
			fill: none !important;
		}
		/*
		 * Popover itself has z-index: auto by default — sits behind the
		 * chat container's stacking context. Force it above everything
		 * so the menu is actually visible when opened.
		 */
		.components-popover {
			z-index: 2147483647 !important;
		}
		/*
		 * Blog pages may not load the wp-components styles, so match the main
		 * chat's menu here: one box, on the popover.
		 */
		.agents-manager-chat-header__menu-popover .components-popover__content {
			background: #ffffff !important;
			border: 0 !important;
			border-radius: 4px !important;
			box-shadow: 0 0 0 1px #cccccc, 0 2px 3px rgba( 0, 0, 0, 0.05 ), 0 4px 5px rgba( 0, 0, 0, 0.04 ), 0 12px 12px rgba( 0, 0, 0, 0.03 ), 0 16px 16px rgba( 0, 0, 0, 0.02 ) !important;
			box-sizing: border-box !important;
			padding: 0 !important;
			width: min-content !important;
		}
		.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu {
			display: flex !important;
			flex-direction: column !important;
			gap: 2px !important;
			padding: 8px !important;
			background: transparent !important;
			border: 0 !important;
			box-shadow: none !important;
		}
		/*
		 * Move reader-chat launcher and panel to the bottom-left.
		 * Default agents-manager positioning is bottom-right (see
		 * packages/agents-manager/src/components/agent-dock/style.scss).
		 * Reader-chat is opt-in per-blog so the FAB sits in the reader's
		 * lower-left to avoid clashing with the host theme's floating
		 * widgets (share buttons, cookie banners) that almost always
		 * anchor to the bottom-right.
		 */
		.agents-manager-sidebar-fab {
			left: 16px !important;
			right: auto !important;
		}
		.agents-manager-chat--undocked [data-slot="chat-footer"] > [data-slot="suggestions"] button {
			background: #ffffff !important;
		}

	`;
	document.head.appendChild( style );
}

// Read config injected by PHP.
const readerConfig = window.JetpackReaderChatConfig || {};
const readerAgentId = readerConfig.agentId || 'reader-chat';
const readerSiteId = normalizeReaderSiteId( readerConfig.siteId );
const readerCurrentPost = getReaderCurrentPost( readerConfig );

// Set agentId for useAgentConfig() to pick up via agentsManagerData global.
window.agentsManagerData = window.agentsManagerData || {};
window.agentsManagerData.agentId = readerAgentId;
window.agentsManagerData.siteId = readerSiteId;

// Expose page context on the global so the default context provider
// and agent hooks can read it. The AgentsManager default context
// provider sends window.location info; we augment with post-level data.
window.agentsManagerData.currentPost = readerCurrentPost;
window.agentsManagerData.siteName = readerConfig.siteName || '';
window.agentsManagerData.siteUrl = readerConfig.siteUrl || '';

/**
 * Build fallback suggested prompts based on the current page context.
 * These appear immediately while AI-generated suggestions fetch, and
 * stay if the AI call fails.
 */
function getFallbackSuggestions() {
	const post = readerCurrentPost;

	if ( ! post ) {
		const [ recent, about, recommend ] = getBlogFallbackLabels();
		return [
			{
				id: 'recent',
				label: recent,
				prompt: __( 'What recent posts can I read on this blog?', __i18n_text_domain__ ),
			},
			{
				id: 'about',
				label: about,
				prompt: __( 'What is this blog about? What topics does it cover?', __i18n_text_domain__ ),
			},
			{
				id: 'recommend',
				label: recommend,
				prompt: __( 'Can you recommend a good post to read on this blog?', __i18n_text_domain__ ),
			},
		];
	}

	const title = decodeHtmlEntities( post.title ) || __( 'this post', __i18n_text_domain__ );
	const [ takeaway, details, context ] = getPostFallbackLabels();

	return [
		{
			id: 'takeaway',
			label: takeaway,
			prompt: sprintf(
				/* translators: %s: the title of the post the visitor is reading */
				__( 'What is the main takeaway from "%s"?', __i18n_text_domain__ ),
				title
			),
		},
		{
			id: 'details',
			label: details,
			prompt: sprintf(
				/* translators: %s: the title of the post the visitor is reading */
				__( 'What details from "%s" are most important?', __i18n_text_domain__ ),
				title
			),
		},
		{
			id: 'context',
			label: context,
			prompt: sprintf(
				/* translators: %s: the title of the post the visitor is reading */
				__( 'What related ideas or posts help explain "%s"?', __i18n_text_domain__ ),
				title
			),
		},
	];
}

const SUGGESTIONS_ENDPOINT =
	'https://public-api.wordpress.com/wpcom/v2/ai/agent/reader-chat-suggestions';
const SUGGESTIONS_TIMEOUT_MS = 15000;
const FOLLOWUP_DEBOUNCE_MS = 2500;
const MIN_FOLLOWUP_AGENT_TEXT_LENGTH = 40;
const MAX_SUGGESTION_LABEL_LENGTH = 48;
const MAX_SUGGESTION_LABEL_WORDS = 7;
const LANGUAGE_FILE_TIMEOUT_MS = 3000;
const DEFAULT_READER_SCRIPT_URL = 'https://widgets.wp.com/agents-manager/reader-chat.min.js';
// Read while the bundle executes: currentScript is null once it has finished.
const readerScriptUrl = document.currentScript?.src || DEFAULT_READER_SCRIPT_URL;
// Agenttic bundles neither of these; each reads the bundled locale that shares its script.
const AGENTTIC_LOCALE_FALLBACKS = { 'zh-hk': 'zh-tw', 'zh-sg': 'zh-cn' };
// The locales whose language file is named with a region; every other one uses the language alone.
const REGIONAL_LANGUAGE_FILES = [
	'de-ch',
	'el-po',
	'en-gb',
	'es-cl',
	'es-mx',
	'fr-be',
	'fr-ca',
	'fr-ch',
	'pt-br',
	'zh-cn',
	'zh-hk',
	'zh-sg',
	'zh-tw',
];

// Translated on each call: the locale data is registered after this module loads.
function getPostFallbackLabels() {
	return [
		__( 'Main takeaway', __i18n_text_domain__ ),
		__( 'Key details', __i18n_text_domain__ ),
		__( 'Related context', __i18n_text_domain__ ),
	];
}

function getBlogFallbackLabels() {
	return [
		__( 'Explore recent posts', __i18n_text_domain__ ),
		__( 'Learn about this blog', __i18n_text_domain__ ),
		__( 'Recommend a post', __i18n_text_domain__ ),
	];
}

function getFollowupFallbackLabels() {
	return [
		__( 'Go deeper', __i18n_text_domain__ ),
		__( 'Learn more', __i18n_text_domain__ ),
		__( 'Ask a follow-up', __i18n_text_domain__ ),
	];
}

/**
 * Reduce a locale to the slug the language files are named with: "nl_NL" -> "nl", "pt_BR" -> "pt-br".
 * @param   {string} locale WordPress locale or BCP 47 language tag.
 * @returns {string}        Language slug, "en" when there is none.
 */
function normalizeReaderLocale( locale ) {
	const slug = String( locale || '' )
		.trim()
		.toLowerCase()
		.replace( /_/g, '-' );
	// A variant such as "de-ch-informal" still reads its region's file.
	const [ language, region ] = slug.split( '-' );
	const regional = region ? `${ language }-${ region }` : '';
	if ( REGIONAL_LANGUAGE_FILES.includes( regional ) ) {
		return regional;
	}
	// The slug goes into a URL, so accept only a plain language code.
	return /^[a-z]{2,3}$/.test( language ) ? language : 'en';
}

function resolveReaderLocale( config = readerConfig, doc = document ) {
	return normalizeReaderLocale( config?.locale || doc?.documentElement?.lang );
}

const readerLocale = resolveReaderLocale();

/**
 * The line that asks the suggestions agent for the blog's language; its prompts are English.
 * @param   {string} locale Language slug, as returned by resolveReaderLocale.
 * @returns {string}        One sentence to end a prompt with.
 */
function getSuggestionsLanguageLine( locale ) {
	return `Write every "label" and "prompt" in the blog's language, whose locale is "${ locale }".`;
}

function getLanguageFileUrl( locale, scriptUrl = readerScriptUrl ) {
	const script = new URL( scriptUrl, window.location.href );
	const url = new URL( `languages/${ locale }-v1.1.json`, script );
	const version = script.searchParams.get( 'ver' );
	if ( version ) {
		url.searchParams.set( 'ver', version );
	}
	return url.href;
}

/**
 * Load the language file the Agents Manager release publishes next to the bundles.
 * @param   {string}  locale Language slug, as returned by normalizeReaderLocale.
 * @returns {Promise}        Settles once the file is registered, failed, or took too long. Never rejects.
 */
async function loadLanguageFile( locale ) {
	// Aborting drops a late file, so the chat never changes language after it mounted.
	const controller = new AbortController();
	const timeoutId = setTimeout( () => controller.abort(), LANGUAGE_FILE_TIMEOUT_MS );
	try {
		const response = await fetch( getLanguageFileUrl( locale ), { signal: controller.signal } );
		if ( response.ok ) {
			setLocaleData( await response.json(), __i18n_text_domain__ );
		}
	} catch {
		// A locale without a file, or one that is too slow, stays in English.
	} finally {
		clearTimeout( timeoutId );
	}
}

/**
 * Register the translations for a locale: Agenttic's are bundled, the rest are fetched.
 * English and locales without translations change nothing.
 * @param   {string}  locale Language slug, as returned by resolveReaderLocale.
 * @returns {Promise}        Settles when the chat can render. Never rejects.
 */
function loadReaderTranslations( locale ) {
	if ( locale === 'en' ) {
		return Promise.resolve();
	}
	// Agenttic bundles fewer locales, so "fr-ca" uses its "fr".
	const agentticLocale = [
		locale,
		AGENTTIC_LOCALE_FALLBACKS[ locale ],
		locale.split( '-' )[ 0 ],
	].find( ( candidate ) => candidate && hasAgentticTranslations( candidate ) );
	if ( agentticLocale ) {
		loadAgentticTranslations( agentticLocale, { domain: 'a8c-agenttic' } );
	}
	return loadLanguageFile( locale );
}

function normalizeReaderSiteId( siteId ) {
	const numericSiteId = Number( siteId );
	return Number.isFinite( numericSiteId ) && numericSiteId > 0 ? numericSiteId : undefined;
}

function decodeHtmlEntities( text ) {
	if ( typeof document === 'undefined' ) {
		return String( text || '' );
	}
	const textarea = document.createElement( 'textarea' );
	textarea.innerHTML = String( text || '' );
	return textarea.value.replace( /\u00a0/g, ' ' );
}

function normalizeReaderUrl( url ) {
	try {
		const parsed = new URL( url );
		return `${ parsed.origin }${ parsed.pathname }`.replace( /\/+$/, '' );
	} catch {
		return String( url || '' ).replace( /\/+$/, '' );
	}
}

function getReaderCurrentPost( config ) {
	const post = config?.currentPost || null;
	if ( ! post ) {
		return null;
	}

	const postUrl = normalizeReaderUrl( post.url );
	const siteUrl = normalizeReaderUrl( config?.siteUrl );

	return postUrl && siteUrl && postUrl === siteUrl ? null : post;
}

function getReaderEmptyViewHeading( config ) {
	if ( config?.display?.emptyViewHeading ) {
		return config.display.emptyViewHeading;
	}

	return getReaderCurrentPost( config )
		? __( 'Ask me anything about this post.', __i18n_text_domain__ )
		: __( 'Ask me anything about this blog.', __i18n_text_domain__ );
}

function getReaderClientContext( currentPost = readerCurrentPost, siteId = readerSiteId ) {
	return {
		...( siteId ? { selectedSiteId: siteId } : {} ),
		...( currentPost ? { currentPost } : {} ),
	};
}

function createAbortController() {
	return typeof window.AbortController === 'function' ? new window.AbortController() : null;
}

function slugify( label ) {
	return String( label || '' )
		.toLowerCase()
		.replace( /[^a-z0-9]+/g, '-' )
		.replace( /^-|-$/g, '' )
		.slice( 0, 40 );
}

/**
 * Extract the assistant text from a JSON-RPC SSE response like:
 *   data: {"jsonrpc":"2.0","result":{"status":{"message":{"parts":[{"type":"text","text":"..."}]}}}}
 *
 * Returns the first "text" part content, or null if not found.
 */
function parseAgentSseResponse( raw ) {
	for ( const line of raw.split( /\r?\n/ ) ) {
		const trimmed = line.trim();
		if ( ! trimmed.startsWith( 'data:' ) ) {
			continue;
		}
		const json = trimmed.slice( 'data:'.length ).trim();
		if ( ! json || json === '[DONE]' ) {
			continue;
		}
		try {
			const payload = JSON.parse( json );
			const parts = payload?.result?.status?.message?.parts;
			if ( Array.isArray( parts ) ) {
				const textPart = parts.find( ( p ) => p?.type === 'text' && typeof p.text === 'string' );
				if ( textPart ) {
					return textPart.text;
				}
			}
		} catch {
			// skip malformed events
		}
	}
	return null;
}

function parseSuggestionsResponse( text ) {
	const unfenced = String( text || '' )
		.trim()
		.replace( /^```(?:json)?\s*/i, '' )
		.replace( /\s*```$/i, '' )
		.trim();

	try {
		return JSON.parse( unfenced );
	} catch {
		const start = unfenced.indexOf( '[' );
		const end = unfenced.lastIndexOf( ']' );
		if ( start === -1 || end <= start ) {
			return null;
		}
		try {
			return JSON.parse( unfenced.slice( start, end + 1 ) );
		} catch {
			return null;
		}
	}
}

function isConciseSuggestionLabel( label ) {
	if ( ! label ) {
		return false;
	}
	return (
		label.length <= MAX_SUGGESTION_LABEL_LENGTH &&
		label.split( /\s+/ ).length <= MAX_SUGGESTION_LABEL_WORDS
	);
}

function getFallbackSuggestionLabel( index, resultIdPrefix ) {
	if ( resultIdPrefix === 'followup' ) {
		const labels = getFollowupFallbackLabels();
		return labels[ index ] || labels[ labels.length - 1 ];
	}
	if ( readerCurrentPost ) {
		return getPostFallbackLabels()[ index ] || __( 'Ask about this post', __i18n_text_domain__ );
	}
	return getBlogFallbackLabels()[ index ] || __( 'Explore this blog', __i18n_text_domain__ );
}

function normalizeSuggestions( items, resultIdPrefix ) {
	const valid = ( Array.isArray( items ) ? items : [] ).filter(
		( s ) => s && typeof s.label === 'string' && typeof s.prompt === 'string'
	);
	if ( valid.length === 0 ) {
		return null;
	}
	return valid.slice( 0, 3 ).map( ( s, i ) => {
		const prompt = decodeHtmlEntities( s.prompt ).trim();
		const labelCandidate = decodeHtmlEntities( s.label ).trim();
		const label = isConciseSuggestionLabel( labelCandidate )
			? labelCandidate
			: getFallbackSuggestionLabel( i, resultIdPrefix );
		return {
			id: s.id || `${ resultIdPrefix }-${ i }-${ slugify( prompt ) }`,
			label,
			prompt,
		};
	} );
}

function getSuggestionsFetchHeaders( siteId = readerSiteId ) {
	return createCalypsoAuthProvider( siteId, { logWpcomJwtFailure: false } )();
}

/**
 * Call the reader-chat-suggestions agent with an arbitrary user message and
 * return a list of {id,label,prompt} suggestions, or null on failure.
 *
 * Both the initial contextual chips and the post-turn follow-ups use this
 * path — the only differences are the prompt text, the JSON-RPC request-id
 * prefix, and the fallback id prefix applied to normalized results.
 * @param   {Object} params                 Parameters.
 * @param   {string} params.messageText     Prose message to send to the agent.
 * @param   {string} params.requestIdPrefix JSON-RPC request id prefix (debugging aid).
 * @param   {string} params.resultIdPrefix  Prefix used when synthesizing missing ids on returned items.
 * @param   {AbortSignal} [params.signal]   Optional signal for cancelling stale requests.
 * @returns {Promise<Array|null>}           Normalized suggestions, or null on failure.
 */
async function fetchSuggestions( { messageText, requestIdPrefix, resultIdPrefix, signal } ) {
	const body = {
		jsonrpc: '2.0',
		id: `${ requestIdPrefix }-${ Date.now() }`,
		method: 'message/stream',
		params: {
			message: {
				role: 'user',
				parts: [
					{ type: 'text', text: messageText },
					{
						type: 'data',
						data: {
							clientContext: getReaderClientContext(),
						},
					},
				],
				kind: 'message',
				messageId: `msg-${ Date.now() }`,
			},
		},
		tokenStreaming: false,
	};

	if ( signal?.aborted ) {
		return null;
	}

	const controller = createAbortController();
	const timeoutId = controller
		? setTimeout( () => controller.abort(), SUGGESTIONS_TIMEOUT_MS )
		: null;
	const abortRequest = () => controller?.abort();
	signal?.addEventListener( 'abort', abortRequest, { once: true } );

	try {
		const fetchOptions = {
			method: 'POST',
			credentials: 'omit',
			headers: await getSuggestionsFetchHeaders(),
			body: JSON.stringify( body ),
		};
		if ( controller ) {
			fetchOptions.signal = controller.signal;
		}
		const response = await fetch( SUGGESTIONS_ENDPOINT, fetchOptions );
		if ( ! response.ok ) {
			return null;
		}
		// SSE response wraps a JSON-RPC result; we read the whole thing and
		// pull out the assistant message text from the first completed event.
		const text = parseAgentSseResponse( await response.text() );
		if ( ! text ) {
			return null;
		}

		const parsed = parseSuggestionsResponse( text );
		const suggestions = normalizeSuggestions( parsed, resultIdPrefix );
		if ( ! suggestions ) {
			return null;
		}
		return suggestions;
	} catch {
		return null;
	} finally {
		if ( timeoutId ) {
			clearTimeout( timeoutId );
		}
		signal?.removeEventListener( 'abort', abortRequest );
	}
}

/**
 * Fetch AI-generated suggestions based on the current page context.
 * Falls back to static templates if the call fails or returns empty.
 *
 * Called fire-and-forget after mount — the empty view shows fallback
 * chips immediately and re-renders with AI suggestions when they arrive.
 */
function fetchAiSuggestions( signal, locale = readerLocale, post = readerCurrentPost ) {
	const siteName = readerConfig.siteName || '';
	const siteUrl = readerConfig.siteUrl || '';
	const postTitle = decodeHtmlEntities( post?.title || '' );
	const postExcerpt = decodeHtmlEntities( post?.excerpt || '' );

	// Build the message: post-specific if we're on a singular view, site-level
	// if we're on the home/archive. The agent handles both — it just needs a
	// prose description of what the reader is looking at.
	const messageText = post?.url
		? `Context: a reader is on a specific blog post.
Post title: ${ postTitle }

Post excerpt:
${ postExcerpt }

Return only a JSON array of exactly 3 objects, with no markdown or commentary.
Each object must have:
- "label": short chip text, 2-5 words, max 48 characters. Prefer a specific reader question; question marks are okay.
- "prompt": a full question for the blog assistant to answer.

Generate questions a reader might click to learn more ABOUT THIS POST specifically.
Use concrete details from the title or excerpt when possible.
Avoid generic labels like "Summarize this post", "Explain this post", or "Find related posts".
Do not ask the author personal interview questions.
Do not address the author as "you" or "your".
Phrase prompts around "this post", "the post", "the author", or the topic discussed.
${ getSuggestionsLanguageLine( locale ) }`
		: `Context: a reader is on the home/stream of a blog (no specific post selected).
Site name: ${ siteName }
Site URL: ${ siteUrl }

Return only a JSON array of exactly 3 objects, with no markdown or commentary.
Each object must have:
- "label": short chip text, 2-5 words, max 48 characters. Question marks are okay.
- "prompt": a full question for the blog assistant to answer.

Generate questions a reader might click to explore THIS BLOG overall: its topics, recent posts, or recommendations.
Do not ask the site owner personal interview questions.
Do not address the site owner as "you" or "your".
${ getSuggestionsLanguageLine( locale ) }`;

	return fetchSuggestions( {
		messageText,
		requestIdPrefix: 'reader-suggestions',
		resultIdPrefix: 'ai-suggestion',
		signal,
	} );
}

/**
 * Fetch 2-3 follow-up questions based on the last user+agent turn.
 * Reuses the reader-chat-suggestions agent with a message shape that
 * describes the exchange and asks for follow-ups.
 */
function fetchFollowupSuggestions( userText, agentText, signal ) {
	if ( ! userText || ! agentText ) {
		return Promise.resolve( null );
	}

	const messageText = `The reader just had this exchange on a blog:

Reader asked: ${ userText }

Blog replied: ${ agentText }

Return only a JSON array of 2-3 objects, with no markdown or commentary. Each object must have "label" and "prompt" strings.
Labels must be short chip text, 2-5 words, max 48 characters. Question marks are okay.
Generate follow-up questions the reader might want to ask next, based only on the reader's question and the blog reply above.
Anchor every question in a concrete detail, place, person, phrase, or theme from the reply.
Do not ask for broad advice, outside recommendations, popularity, traffic, trends, or facts not implied by the reply.
Do not ask the author/site owner personal interview questions or address them as "you".
Questions should feel like natural next-step curiosity: clarify a detail, go deeper on a named point, or ask how two details connect.
Write every "label" and "prompt" in the language the reader asked in.`;

	return fetchSuggestions( {
		messageText,
		requestIdPrefix: 'reader-followup',
		resultIdPrefix: 'followup',
		signal,
	} );
}

/**
 * Read the shared Agents Manager store state, treating an unusable store
 * as "no state". `select( storeName )` can throw in some @wordpress/data
 * implementations when the store isn't registered.
 * @param {Function} [selectFn] @wordpress/data select, injectable for tests.
 */
function getAgentsManagerState( selectFn = select ) {
	try {
		return selectFn( AGENTS_MANAGER_STORE )?.getAgentsManagerState?.();
	} catch {
		return undefined;
	}
}

/**
 * Append a "follow-up chips" strip below the chat panel. Clicking a chip
 * fills the input and submits it. Observes the chat thread for new
 * assistant messages via MutationObserver; after each one, fires a
 * fetch for fresh follow-ups.
 */
function setupFollowupChips() {
	// Shared state the useSuggestions hook will read.
	// A MutationObserver watches the chat DOM for new assistant messages;
	// when one completes, we fetch fresh chips and dispatch an event so
	// the React hook re-renders with them.
	window.agentsManagerData = window.agentsManagerData || {};
	window.__jetpackReaderFollowupChips = [];
	window.__jetpackReaderFollowupVersion = 0;

	// Supply a useSuggestions hook that AgentsManager will pick up via the
	// host-hook path in load-external-providers. This plugs our chips into
	// the native suggestion rendering (above the input, same as the
	// orchestrator's chip strip) — no custom DOM required.
	window.agentsManagerData.useSuggestions = function useReaderFollowupSuggestions() {
		const [ chips, setChips ] = useState( window.__jetpackReaderFollowupChips || [] );
		useEffect( () => {
			const handler = () => {
				setChips( window.__jetpackReaderFollowupChips || [] );
			};
			window.addEventListener( 'reader-chat-followups-updated', handler );
			return () => window.removeEventListener( 'reader-chat-followups-updated', handler );
		}, [] );
		return { suggestions: chips };
	};

	function publish( chips ) {
		window.__jetpackReaderFollowupChips = chips || [];
		window.__jetpackReaderFollowupVersion++;
		window.dispatchEvent( new Event( 'reader-chat-followups-updated' ) );
	}

	function getLatestExchange( chat ) {
		const agentMessages = chat.querySelectorAll(
			'[data-slot="message"][data-role="agent"], [data-slot="message"][data-role="assistant"]'
		);
		const userMessages = chat.querySelectorAll( '[data-slot="message"][data-role="user"]' );
		if ( agentMessages.length === 0 || userMessages.length === 0 ) {
			return null;
		}
		const agentText = ( agentMessages[ agentMessages.length - 1 ].textContent || '' ).trim();
		const userText = ( userMessages[ userMessages.length - 1 ].textContent || '' ).trim();
		if ( agentText.length < MIN_FOLLOWUP_AGENT_TEXT_LENGTH || ! userText ) {
			return null;
		}
		return {
			agentText,
			userText,
			key: `${ userMessages.length }:${ userText }`,
		};
	}

	// Observe the chat DOM for new complete assistant messages.
	let debounceTimer = null;
	let pendingExchangeKey = '';
	let lastPublishedExchangeKey = '';
	let followupController = null;
	let requestSeq = 0;
	let observedChat = null;
	let chatObserver = null;
	let pageObserver = null;
	let unsubscribeOpen = null;
	let observeScheduled = false;

	function cleanup() {
		if ( debounceTimer ) {
			clearTimeout( debounceTimer );
		}
		followupController?.abort();
		chatObserver?.disconnect();
		pageObserver?.disconnect();
		unsubscribeOpen?.();
	}

	window.addEventListener( 'pagehide', cleanup, { once: true } );

	const handleChatMutation = () => {
		const exchange = getLatestExchange( observedChat );
		if (
			! exchange ||
			exchange.key === pendingExchangeKey ||
			exchange.key === lastPublishedExchangeKey
		) {
			return;
		}

		if ( debounceTimer ) {
			clearTimeout( debounceTimer );
		}

		debounceTimer = setTimeout( async () => {
			const stableExchange = getLatestExchange( observedChat );
			if (
				! stableExchange ||
				stableExchange.key !== exchange.key ||
				stableExchange.agentText !== exchange.agentText ||
				stableExchange.key === pendingExchangeKey ||
				stableExchange.key === lastPublishedExchangeKey
			) {
				return;
			}

			followupController?.abort();
			const requestController = createAbortController();
			followupController = requestController;
			const requestId = ++requestSeq;
			pendingExchangeKey = stableExchange.key;
			publish( [] ); // clear while fetching

			const chips = await fetchFollowupSuggestions(
				stableExchange.userText,
				stableExchange.agentText,
				requestController?.signal
			);

			if ( requestId !== requestSeq || requestController?.signal.aborted ) {
				pendingExchangeKey = '';
				followupController = null;
				return;
			}

			lastPublishedExchangeKey = stableExchange.key;
			pendingExchangeKey = '';
			followupController = null;
			publish( chips || [] );
		}, FOLLOWUP_DEBOUNCE_MS );
	};

	function attachToChat( chat ) {
		if ( ! chat || chat === observedChat ) {
			return;
		}

		chatObserver?.disconnect();
		observedChat = chat;
		chatObserver = new window.MutationObserver( handleChatMutation );
		chatObserver.observe( chat, { childList: true, subtree: true, characterData: true } );
	}

	function tryObserve() {
		const chat = document.querySelector( '[data-slot=conversation-view]' );
		if ( chat ) {
			attachToChat( chat );
			return;
		}

		if ( observedChat && document.body && ! document.body.contains( observedChat ) ) {
			chatObserver?.disconnect();
			chatObserver = null;
			observedChat = null;
		}
	}

	function scheduleObserve() {
		if ( observeScheduled ) {
			return;
		}
		observeScheduled = true;
		const run = () => {
			observeScheduled = false;
			tryObserve();
		};
		if ( typeof window.requestAnimationFrame === 'function' ) {
			window.requestAnimationFrame( run );
		} else {
			setTimeout( run, 0 );
		}
	}

	if ( document.body ) {
		pageObserver = new window.MutationObserver( scheduleObserve );
		pageObserver.observe( document.body, { childList: true, subtree: true } );
	}

	unsubscribeOpen = subscribe( () => {
		if ( getAgentsManagerState()?.isOpen ) {
			scheduleObserve();
		}
	} );

	tryObserve();
}

/**
 * Invoke `onFirstOpen` the first time the chat panel opens.
 *
 * Checks current state first (covers a relaunch where the panel is
 * already open), then watches the shared store for isOpen turning
 * true. Fires at most once.
 *
 * @param {Function} onFirstOpen    Callback to run on the first open.
 * @param {Object}   deps           Store accessors, injectable for tests.
 * @param {Function} deps.select    @wordpress/data select.
 * @param {Function} deps.subscribe @wordpress/data subscribe.
 */
function watchFirstChatOpen( onFirstOpen, deps = { select, subscribe } ) {
	const isOpenNow = () => !! getAgentsManagerState( deps.select )?.isOpen;

	if ( isOpenNow() ) {
		onFirstOpen();
		return;
	}

	let fired = false;
	let unsubscribe = null;
	unsubscribe = deps.subscribe( () => {
		if ( fired || ! isOpenNow() ) {
			return;
		}
		fired = true;
		unsubscribe?.();
		onFirstOpen();
	} );
	// If the subscribe implementation invoked the callback synchronously,
	// the handle wasn't available inside the callback — release it now.
	if ( fired ) {
		unsubscribe();
	}
}

function setupInitialSuggestions() {
	const controller = createAbortController();
	window.addEventListener(
		'pagehide',
		() => {
			controller?.abort();
		},
		{ once: true }
	);

	fetchAiSuggestions( controller?.signal ).then( ( aiSuggestions ) => {
		if ( controller?.signal.aborted ) {
			return;
		}
		window.agentsManagerData.readerSuggestions = aiSuggestions || getFallbackSuggestions();
		// Signal to useEmptyViewSuggestions (inside AgentsManager) that
		// the global override changed — the hook re-reads on this event
		// and triggers a state update.
		window.dispatchEvent( new Event( 'reader-chat-suggestions-updated' ) );
	} );
}

/**
 * Wire up Reader-Chat-specific Tracks events.
 *
 * Reader Chat renders through an AgentsManager portal attached to `body`, so
 * UI events do not bubble through the #jetpack-reader-chat mount node. Attach
 * document-level listeners from this public reader-chat entry instead. All
 * events use the jetpack_reader_chat_* namespace to match the Jetpack-side
 * feature.
 *
 * Three events:
 * - jetpack_reader_chat_opened: chat UI goes from closed -> open, except when
 *   a chat left open on the previous page reopens by itself
 * - jetpack_reader_chat_suggestion_click: a prompt suggestion chip was clicked
 * - jetpack_reader_chat_message_sent: the user submitted a message
 *   (button click or Enter keypress on the composer textarea)
 *
 * All three work for anonymous readers — calypso-analytics pings the
 * public pixel endpoint with _ut=anon when no user is known.
 *
 */
function setupTracksEvents() {
	const config = window.JetpackReaderChatConfig || {};
	const baseProps = {
		is_a11n: config.isA11n ?? 'none',
		...( config.siteId && { blog_id: config.siteId } ),
	};

	// Chat open: watch the shared store for isOpen transitioning from
	// false -> true. Fires once per open; closing + reopening re-fires.
	let wasOpen = false;
	// Read before the chat mounts, which clears the saved state.
	let isRestoring = wasReaderChatLeftOpen( readerAgentId );
	const unsubscribe = subscribe( () => {
		const isOpen = !! getAgentsManagerState()?.isOpen;
		if ( isOpen && ! wasOpen ) {
			if ( ! isRestoring ) {
				recordTracksEvent( 'jetpack_reader_chat_opened', baseProps );
			}
			isRestoring = false;
		}
		wasOpen = isOpen;
	} );

	// The send button is only told apart from the stop button by its label, which is translated.
	const isActiveSendButton = ( button ) =>
		! button.disabled &&
		button.getAttribute( 'aria-label' ) === __( 'Send message', 'a8c-agenttic' );

	// Suggestion click + send-button click via event delegation so we
	// don't have to patch agenttic-ui or agents-manager.
	const handleClick = ( event ) => {
		const target = event.target;
		if ( ! target || typeof target.closest !== 'function' ) {
			return;
		}
		const suggestionBtn = target.closest( '[data-slot="suggestions"] button' );
		if ( suggestionBtn ) {
			recordTracksEvent( 'jetpack_reader_chat_suggestion_click', {
				...baseProps,
				suggestion: ( suggestionBtn.textContent || '' ).trim().slice( 0, 200 ),
			} );
			return;
		}
		const button = target.closest( 'button[aria-label]' );
		if ( button && isActiveSendButton( button ) ) {
			recordTracksEvent( 'jetpack_reader_chat_message_sent', {
				...baseProps,
				trigger: 'button',
			} );
		}
	};
	// Enter-to-send on the composer textarea. Shift+Enter inserts a
	// newline, plain Enter submits — match that convention.
	const handleKeydown = ( event ) => {
		// Safari reports the Enter that ends an IME composition only through keyCode 229.
		const isComposing = event.isComposing || event.keyCode === 229;
		if ( event.key !== 'Enter' || event.shiftKey || isComposing ) {
			return;
		}
		const target = event.target;
		if ( ! target || target.tagName !== 'TEXTAREA' ) {
			return;
		}
		const chatInput = target.closest( '[data-slot="chat-input"]' );
		if ( ! chatInput ) {
			return;
		}
		// Enter sends only when the send button would, so not while a reply is running.
		const buttons = [ ...chatInput.querySelectorAll( 'button[aria-label]' ) ];
		if ( ! buttons.some( isActiveSendButton ) ) {
			return;
		}
		recordTracksEvent( 'jetpack_reader_chat_message_sent', {
			...baseProps,
			trigger: 'enter',
		} );
	};
	// Capture phase: agenttic-ui stops propagation on suggestion-chip
	// clicks (Suggestions.tsx) and composer Enter keydowns (ChatInput.tsx),
	// so bubble-phase listeners on document never see those events —
	// suggestion_click recorded zero events in production. Capture runs
	// top-down before any handler can stop propagation.
	document.addEventListener( 'click', handleClick, true );
	document.addEventListener( 'keydown', handleKeydown, true );

	window.addEventListener(
		'pagehide',
		() => {
			unsubscribe?.();
			document.removeEventListener( 'click', handleClick, true );
			document.removeEventListener( 'keydown', handleKeydown, true );
		},
		{ once: true }
	);
}

function isCollapsedLauncherTarget( target, root = document ) {
	if ( ! target || typeof target.closest !== 'function' ) {
		return false;
	}

	const collapsedView = target.closest( '[data-slot="collapsed-view"]' );
	return !! collapsedView && ( ! root || root.contains( collapsedView ) );
}

function setupCollapsedLauncherPointerFallback() {
	const handleLauncherStart = ( event ) => {
		if ( ! isCollapsedLauncherTarget( event.target ) ) {
			return;
		}

		// Agenttic's draggable wrapper can prevent the later click in some
		// browsers. Open on the initial pointer/mouse/touch event so the public
		// reader launcher remains usable without changing shared AgentsManager
		// behavior.
		dispatch( AGENTS_MANAGER_STORE ).setIsOpen( true, false );
	};

	document.addEventListener( 'pointerdown', handleLauncherStart, true );
	document.addEventListener( 'mousedown', handleLauncherStart, true );
	document.addEventListener( 'touchstart', handleLauncherStart, true );

	window.addEventListener(
		'pagehide',
		() => {
			document.removeEventListener( 'pointerdown', handleLauncherStart, true );
			document.removeEventListener( 'mousedown', handleLauncherStart, true );
			document.removeEventListener( 'touchstart', handleLauncherStart, true );
		},
		{ once: true }
	);
}

function ReaderChatApp() {
	const config = window.JetpackReaderChatConfig || {};

	const site = readerSiteId
		? {
				ID: readerSiteId,
				URL: config.siteUrl || window.location.origin,
				name: config.siteName || '',
			}
		: null;

	return (
		<QueryClientProvider client={ queryClient }>
			<AgentsManager
				sectionName="reader-chat"
				site={ site }
				currentSiteId={ readerSiteId }
				agentId={ readerAgentId }
				isA11n={ config.isA11n }
			/>
		</QueryClientProvider>
	);
}

function mountReaderChat( container ) {
	// Set here, not at module load: the heading is translated once the locale data is in.
	window.agentsManagerData.emptyViewHeading = getReaderEmptyViewHeading( readerConfig );

	injectScopedReset();
	setupFollowupChips();
	setupTracksEvents();
	setupCollapsedLauncherPointerFallback();

	// Reader-chat defaults the floating panel to the left side of the
	// viewport. The shared AgentsManager reducer default is 'right' (set
	// for the wp-admin sidebar use-case); logged-out readers can't
	// persist preferences to the server, so we pass shouldSave=false to
	// avoid a doomed API call. Dragging within a session still works —
	// it just won't survive a reload, which is fine for anonymous
	// visitors.
	dispatch( AGENTS_MANAGER_STORE ).setFloatingPosition( 'left', false );

	// Start with an empty override so the empty view shows no chips
	// while we fetch AI suggestions. This avoids the flash where
	// generic "Summarize this post" chips appear for a beat and then
	// get replaced with contextual ones — the user sees the contextual
	// chips appear once, or the fallback if AI fails.
	window.agentsManagerData.readerSuggestions = [];

	const root = createRoot( container );
	root.render( <ReaderChatApp /> );

	// Defer the suggestions fetch until the reader actually opens the
	// chat. The widget mounts on every public page view of an enabled
	// site, but most visitors never open the chat — and on sites over
	// their AI Search quota an at-mount fetch logs a failed run on every
	// page view. First open → fetch once; the wpcom-side 24h cache keeps
	// repeat opens fast.
	watchFirstChatOpen( setupInitialSuggestions );
}

const container = document.getElementById( 'jetpack-reader-chat' );
if ( container ) {
	loadReaderTranslations( readerLocale ).then( () => mountReaderChat( container ) );
}

// Exported for unit tests only; injectScopedReset mutates document.head.
export {
	ReaderChatApp,
	parseAgentSseResponse,
	slugify,
	getFallbackSuggestions,
	isCollapsedLauncherTarget,
	normalizeReaderSiteId,
	decodeHtmlEntities,
	getReaderEmptyViewHeading,
	getReaderClientContext,
	normalizeSuggestions,
	parseSuggestionsResponse,
	getSuggestionsFetchHeaders,
	injectScopedReset,
	setupTracksEvents,
	watchFirstChatOpen,
	normalizeReaderLocale,
	resolveReaderLocale,
	getLanguageFileUrl,
	loadReaderTranslations,
	fetchAiSuggestions,
	fetchFollowupSuggestions,
};
