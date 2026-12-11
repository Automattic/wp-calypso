import { createHelpCenterEmbedHost } from '@automattic/help-center/src/embed/host';
import { recordEmbedHostTracksEvent } from './tracks';

/**
 * Shows the Help Center from its own WordPress.com page, in a frame or in its own window, on a
 * page whose server set `window.helpCenterEmbed`. It answers the admin bar and support links,
 * and hands the host to the page's other entry points as `window.helpCenterEmbedHost`.
 */
export function launchEmbeddedHelpCenter() {
	const config = window.helpCenterEmbed;

	if ( ! config?.url || window.helpCenterEmbedHost ) {
		return;
	}

	const section = config.sectionName || 'wp-admin';
	const getEntry = () => document.getElementById( 'wp-admin-bar-help-center' );

	const host = createHelpCenterEmbedHost( {
		url: config.url,
		siteId: config.siteId,
		context: {
			sectionName: section,
			currentRoute: window.location.pathname + window.location.search,
		},
		strings: config.strings,
		restoreOpen: true,
		onChange( state ) {
			getEntry()?.classList.toggle( 'active', state.shown );
			getEntry()?.classList.toggle( 'has-unread', state.unreadCount > 0 );
		},
	} );

	window.helpCenterEmbedHost = host;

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

		const wasShown = host.getState().shown;
		const opened = doc ? host.open( { link: doc.href } ) : host.toggle();

		// When the browser blocks the window, the link still opens the page in a tab.
		if ( opened ) {
			event.preventDefault();
		}

		if ( entry ) {
			recordEmbedHostTracksEvent( 'wpcom_help_center_icon_interaction', {
				is_help_center_visible: wasShown,
				section,
			} );
			recordEmbedHostTracksEvent( `calypso_inlinehelp_${ wasShown ? 'close' : 'show' }`, {
				location: 'help-center',
				section,
			} );
		}
	} );
}
