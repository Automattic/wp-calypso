import { getDeepLinkIntent } from '@automattic/help-center/src/embed/deep-link';
import { createHelpCenterEmbedHost } from '@automattic/help-center/src/embed/host';
import { registerHelpCenterPageStore } from '@automattic/help-center/src/embed/page-store';
import { recordEmbedHostTracksEvent } from './tracks';

/**
 * Counts a click on an entry point, as the entry points of a Help Center on the page do.
 * @param state      The host's state before it answers the click.
 * @param properties What only that entry point knows.
 */
export function recordEntryClick( state, properties = {} ) {
	const section = window.helpCenterEmbed?.sectionName || 'wp-admin';

	recordEmbedHostTracksEvent( 'wpcom_help_center_icon_interaction', {
		is_help_center_visible: state.shown,
		embed_mode: state.mode,
		section,
	} );
	recordEmbedHostTracksEvent( `calypso_inlinehelp_${ state.shown ? 'close' : 'show' }`, {
		location: 'help-center',
		embed_mode: state.mode,
		section,
		...properties,
	} );
}

/**
 * Shows the Help Center from its own WordPress.com page, in a frame or in its own window, on a
 * page whose server set `window.helpCenterEmbed`. It answers the admin bar, support links, the
 * page's code that opens the Help Center through its store, and `?help-center=` links to the
 * page. It hands the host to the page's other entry points as `window.helpCenterEmbedHost`.
 */
export function launchEmbeddedHelpCenter() {
	const config = window.helpCenterEmbed;

	if ( ! config?.url || window.helpCenterEmbedHost ) {
		return;
	}

	const section = config.sectionName || 'wp-admin';
	const getEntry = () => document.getElementById( 'wp-admin-bar-help-center' );
	let pageStore;

	const host = createHelpCenterEmbedHost( {
		url: config.url,
		siteId: config.siteId,
		context: {
			sectionName: section,
			currentRoute: window.location.pathname + window.location.search,
		},
		strings: config.strings,
		preload: true,
		onChange( state ) {
			getEntry()?.classList.toggle( 'active', state.shown );
			getEntry()?.classList.toggle( 'has-unread', state.unreadCount > 0 );
			pageStore?.setState( state );
		},
		onEvent( { type, mode, reason, duration, visible } ) {
			recordEmbedHostTracksEvent(
				type === 'opened' ? 'calypso_helpcenter_embed_opened' : 'calypso_helpcenter_embed_failed',
				{ embed_mode: mode, reason, duration_ms: duration, is_visible: visible, section }
			);
		},
	} );

	window.helpCenterEmbedHost = host;

	const registerPageStore = () => {
		if ( ! pageStore ) {
			pageStore = registerHelpCenterPageStore( window.wp?.data, host );
			pageStore?.setState( host.getState() );
		}
	};

	registerPageStore();
	// A page can load `wp.data` after this script.
	document.addEventListener( 'DOMContentLoaded', registerPageStore, { once: true } );

	const deepLink = getDeepLinkIntent( window.location.search );

	if ( deepLink ) {
		host.open( deepLink, { offerWindow: true } );
	}

	document.addEventListener( 'click', ( event ) => {
		const target = typeof event.target?.closest === 'function' ? event.target : null;

		// The notifications panel opens over the same corner.
		if ( target?.closest( '#wp-admin-bar-notes' ) ) {
			host.close();
			return;
		}

		const entry = target?.closest( '#wp-admin-bar-help-center > .ab-item' );
		const doc = entry ? null : target?.closest( 'a[data-target="wpcom-help-center"]' );

		// A modified click keeps the browser's own behaviour, such as opening a tab.
		if (
			( ! entry && ! doc ) ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey
		) {
			return;
		}

		if ( entry ) {
			recordEntryClick( host.getState() );
		}

		const opened = doc ? host.open( { link: doc.href } ) : host.toggle();

		// When the browser blocks the window, the link still opens the page in a tab.
		if ( opened ) {
			event.preventDefault();
		}
	} );
}
