/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import { launchEmbeddedHelpCenter } from '../embed-launcher';

const mockRecordTracksEvent = vi.hoisted( () => vi.fn() );

vi.mock( '@automattic/calypso-analytics', async () => ( {
	...( await vi.importActual( '@automattic/calypso-analytics' ) ),
	recordTracksEvent: mockRecordTracksEvent,
} ) );

describe( 'launchEmbeddedHelpCenter', () => {
	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	it( 'counts each click on the admin bar icon, then what came of it', () => {
		const open = vi.fn();
		const site = { blog_id: 123, site_context_source: 'help_center_data' };
		const click = { embed_mode: 'popup', section: 'wp-admin', ...site };

		vi.stubGlobal( 'open', open );
		// The page learned on an earlier visit that cookies don't reach a frame.
		window.localStorage.setItem(
			'wpcom-help-center-embed-mode',
			JSON.stringify( { mode: 'popup', until: Date.now() + 60000 } )
		);
		window.helpCenterEmbed = { url: 'https://wordpress.com/widgets/help-center/', siteId: 123 };
		document.body.innerHTML =
			'<div id="wp-admin-bar-help-center"><a class="ab-item" href="#help">Help</a></div>';

		launchEmbeddedHelpCenter();

		const entry = document.querySelector( '.ab-item' );
		entry.click();
		open.mockReturnValue( { location: { href: 'about:blank' }, focus: vi.fn() } );
		entry.click();

		expect( mockRecordTracksEvent.mock.calls ).toEqual( [
			[ 'wpcom_help_center_icon_interaction', { ...click, is_help_center_visible: false } ],
			[ 'calypso_inlinehelp_show', { ...click, location: 'help-center' } ],
			[ 'calypso_helpcenter_embed_failed', { ...click, reason: 'blocked' } ],
			[ 'wpcom_help_center_icon_interaction', { ...click, is_help_center_visible: false } ],
			[ 'calypso_inlinehelp_show', { ...click, location: 'help-center' } ],
			[ 'calypso_helpcenter_embed_opened', click ],
		] );
	} );
} );
