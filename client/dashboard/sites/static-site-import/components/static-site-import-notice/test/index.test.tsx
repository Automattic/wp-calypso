/**
 * @vitest-environment jsdom
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch, select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { StaticSiteImportNotice } from '..';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import type { StaticSiteImportSearch } from '../../../types';
import type { Site, StaticSiteImportSession } from '@automattic/api-core';

const site = {
	ID: 42,
	slug: 'busybears.wordpress.com',
	URL: 'https://busybears.wordpress.com',
	options: { admin_url: 'https://busybears.wordpress.com/wp-admin/' },
} as unknown as Site;

const search = {
	importSessionId: 'abc123',
	from: 'busybearscleaning.com',
	platform: 'wix',
};

function setSearch( values: StaticSiteImportSearch ) {
	const query = new URLSearchParams();
	for ( const [ key, value ] of Object.entries( values ) ) {
		if ( value !== undefined ) {
			query.set( key, value );
		}
	}
	window.history.replaceState( {}, '', `/?${ query }` );
}

beforeEach( () => setSearch( search ) );

afterEach( () => {
	for ( const notice of select( noticesStore ).getNotices() ) {
		dispatch( noticesStore ).removeNotice( notice.id );
	}
} );

const session = ( state: string, extra = {} ) => ( {
	session_id: 'abc123',
	status: 'new',
	state,
	source_digest: 'digest',
	preview_summary: { pages: 12 },
	site_url: '',
	connectable_domain: 'busybearscleaning.com',
	...extra,
} );

describe( 'StaticSiteImportNotice', () => {
	test( 'offers to get a domain when the old address is missing', () => {
		setSearch( { ...search, from: undefined } );
		render( <StaticSiteImportNotice site={ site } siteImport={ { status: 'finished' } } /> );

		expect( screen.getByText( 'Your site is ready' ) ).toBeVisible();
		const getDomain = screen.getByRole( 'link', { name: 'Get a domain' } );
		// Domain search: /setup/domain, or /domains/add/<site> in the backported dashboard.
		expect( getDomain ).toHaveAttribute(
			'href',
			expect.stringMatching( /\/setup\/domain|\/domains\/add\/busybears\.wordpress\.com/ )
		);
		expect( getDomain ).not.toHaveAttribute( 'href', expect.stringContaining( 'use-my-domain' ) );
		expect( getDomain ).not.toHaveAttribute( 'href', expect.stringContaining( 'initialQuery' ) );
	} );

	test( 'offers to get a domain when the server names none the customer can connect', () => {
		setSearch( { ...search, from: 'https://ellenbauer37.wixsite.com/my-site-2' } );
		render(
			<StaticSiteImportNotice
				site={ site }
				siteImport={ {
					status: 'finished',
					session: session( 'finished', { connectable_domain: '' } ) as StaticSiteImportSession,
				} }
			/>
		);

		expect( screen.queryByRole( 'link', { name: /^Connect / } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Get a domain' } ) ).not.toHaveAttribute(
			'href',
			expect.stringContaining( 'initialQuery' )
		);
	} );

	test( 'shows no ready notice while it looks up whether the site is a preview', () => {
		render(
			<StaticSiteImportNotice
				site={ site }
				siteImport={ { status: 'finished', isLookingUpPreview: true } }
			/>
		);

		expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Your preview is ready' ) ).not.toBeInTheDocument();
	} );
} );

describe( 'StaticSiteImportNotice site state', () => {
	const finished = { status: 'finished' as const };

	test.each( [
		[
			'says a Coming Soon Atomic site is private and logs the owner in on the way',
			{ is_coming_soon: true, is_wpcom_atomic: true },
			'It stays private until you launch it.',
			'https://busybears.wpcomstaging.com/wp-login.php?redirect_to=%2F',
		],
		[
			'says a private site is private',
			{ is_private: true },
			'It stays private until you launch it.',
			'https://busybears.wordpress.com',
		],
		[
			'says a launched site is live and links it directly',
			{ is_coming_soon: false },
			'Its visitors see your old site until you connect your domain.',
			'https://busybears.wordpress.com',
		],
	] )( '%s', ( _, props, copy, href ) => {
		const target = { ...site, ...props } as unknown as Site;

		render( <StaticSiteImportNotice site={ target } siteImport={ finished } /> );

		expect( screen.getByText( copy, { exact: false } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /View site/ } ) ).toHaveAttribute( 'href', href );
	} );
} );

describe( 'StaticSiteImportNotice help with the move', () => {
	test( 'hands the move to our migrations team when the moved site isn’t right', async () => {
		const ticket = nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/help/migration-ticket/new', {
				blog_url: 'busybears.wordpress.com',
				from_url: 'busybearscleaning.com',
				locale: 'en',
				context: 'site_is_not_wordpress',
				import_session_id: 'abc123',
			} )
			.reply( 200, { success: true } );
		const { recordTracksEvent } = render(
			<>
				<StaticSiteImportNotice site={ site } siteImport={ { status: 'finished' } } />
				<Snackbars />
			</>
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Something not right? Let our team fix it' } )
		);
		const confirmation = 'Our team has your move. We’ll email you to finish moving your site.';
		await waitFor( () =>
			expect(
				screen.getByText( confirmation, { selector: '.components-snackbar__content' } )
			).toBeVisible()
		);
		// Only the snackbar says it, not the notice too.
		expect(
			within(
				screen.getByText( 'Your site is ready' ).closest( '.dashboard-notice' ) as HTMLElement
			).queryByText( confirmation )
		).not.toBeInTheDocument();
		expect( ticket.isDone() ).toBe( true );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_static_site_import_ready_notice_click',
			{ site_id: 42, source_platform: 'wix', action: 'request_handoff' }
		);
	} );

	test( 'stops offering help once wpcom refused the handoff', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/help/migration-ticket/new' )
			.reply( 429, { code: 'too_many_requests', message: 'Server message' } );
		render( <StaticSiteImportNotice site={ site } siteImport={ { status: 'finished' } } /> );

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Something not right? Let our team fix it' } )
		);

		expect(
			await screen.findByText( /You’ve already sent us several migration requests today/ )
		).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Something not right? Let our team fix it' } )
		).not.toBeInTheDocument();
	} );

	test( 'shows the note wpcom wrote about what the move found', () => {
		const finished = {
			status: 'finished' as const,
			session: session( 'finished', {
				review_note: 'We found a store on busybearscleaning.com.',
			} ) as StaticSiteImportSession,
		};
		render( <StaticSiteImportNotice site={ site } siteImport={ finished } /> );

		expect( screen.getByText( 'We found a store on busybearscleaning.com.' ) ).toBeVisible();
	} );

	test( 'leaves a failed move to the failure card', () => {
		const { container } = render(
			<StaticSiteImportNotice site={ site } siteImport={ { status: 'failed' } } />
		);

		expect( container ).toBeEmptyDOMElement();
	} );
} );
