/**
 * @vitest-environment jsdom
 */
import { JOINED_SITE_FIELDS, JOINED_SITE_OPTIONS } from '@automattic/api-core';
import page from '@automattic/calypso-router';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import GiftClaim from '../main';
import type { WpcomGiftClaim } from '@automattic/api-core';

vi.mock( 'calypso/lib/analytics/page-view-tracker', () => ( { default: vi.fn( () => null ) } ) );
vi.mock( 'calypso/state/current-user/actions', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'calypso/state/current-user/actions' ) >() ),
	redirectToLogout: vi.fn( () => ( { type: 'TEST_REDIRECT_TO_LOGOUT' } ) ),
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

const api = 'https://public-api.wordpress.com';
const claimKey = 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6';
const claimPath = `/checkout/gift/claim/123/${ claimKey }`;

const gift: WpcomGiftClaim = {
	buyer_name: 'Grace',
	recipient_name: 'Ada',
	message: 'Happy birthday!',
	product_slug: 'value_bundle',
	product_name: 'WordPress.com Premium',
	is_claimed: false,
};

const makeSite = ( ID: number, slug: string, overrides: Record< string, unknown > = {} ) => ( {
	ID,
	slug,
	name: slug,
	site_owner: 1,
	capabilities: { manage_options: true },
	plan: { is_free: true },
	jetpack: false,
	is_wpcom_atomic: false,
	is_wpcom_staging_site: false,
	is_deleted: false,
	is_a4a_dev_site: false,
	options: {},
	...overrides,
} );

const pottery = makeSite( 11, 'lenaspottery.wordpress.com' );
const garden = makeSite( 12, 'adasgarden.wordpress.com' );

const mockGift = ( status: number, body: Partial< WpcomGiftClaim > | { code: string } ) =>
	nock( api ).get( '/wpcom/v2/gifts/123/claim' ).query( { key: claimKey } ).reply( status, body );

const mockSites = ( sites: object[] = [ pottery, garden ] ) =>
	nock( api )
		.get( '/rest/v1.2/me/sites' )
		.query( {
			fields: JOINED_SITE_FIELDS,
			options: JOINED_SITE_OPTIONS,
			site_activity: 'active',
			site_visibility: 'visible',
			include_a8c_owned: 'false',
			include_domain_only: 'false',
		} )
		.reply( 200, { sites } );

const mockClaim = ( status: number, body: object, targetBlogId = 11 ) =>
	nock( api )
		.post( '/wpcom/v2/gifts/123/claim', { key: claimKey, target_blog_id: targetBlogId } )
		.reply( status, body );

const mockCreateSite = ( blogid: string, slug: string ) => {
	const requests: Record< string, unknown >[] = [];
	const scope = nock( api )
		.post( '/rest/v1.1/sites/new', ( body ) => ( requests.push( body ), true ) )
		.reply( 200, {
			success: true,
			blog_details: { blogid, url: `https://${ slug }/`, site_slug: slug },
		} );
	return { scope, requests };
};

const renderPage = ( isLoggedIn = false ) =>
	renderWithProvider( <GiftClaim blogId={ 123 } claimKey={ claimKey } />, {
		initialState: {
			currentUser: isLoggedIn ? { id: 1, user: { ID: 1, email: 'ada@example.com' } } : {},
		},
	} );

async function renderChooseSite( sites: object[] = [ pottery, garden ] ) {
	mockGift( 200, gift );
	mockSites( sites );
	renderPage( true );
	await screen.findByRole( 'heading', { name: 'Where should your gift go?' } );
}

describe( 'GiftClaim', () => {
	const originalLocation = window.location;
	const assign = vi.fn();

	beforeEach( () => {
		Object.defineProperty( window, 'location', {
			configurable: true,
			value: { ...originalLocation, href: `https://wordpress.com${ claimPath }`, assign },
		} );
	} );

	afterEach( () => {
		Object.defineProperty( window, 'location', { configurable: true, value: originalLocation } );
		nock.cleanAll();
		vi.restoreAllMocks();
	} );

	it.each( [ 'ada+gift@example.com', undefined ] )(
		'redirects logged-out unclaimed gifts to /start/account (email: %s)',
		async ( email ) => {
			const replace = vi
				.spyOn( page, 'replace' )
				.mockReturnValue( {} as ReturnType< typeof page.replace > );
			mockGift( 200, { ...gift, recipient_email: email } );
			renderPage();

			await waitFor( () => expect( replace ).toHaveBeenCalledTimes( 1 ) );
			const signUp = new URL( String( replace.mock.calls[ 0 ][ 0 ] ), 'https://wordpress.com' );
			expect( signUp.pathname ).toBe( '/start/account' );
			expect( signUp.searchParams.get( 'redirect_to' ) ).toBe( claimPath );
			expect( signUp.searchParams.get( 'ref' ) ).toBe( 'gift-claim' );
			expect( signUp.searchParams.get( 'email_address' ) ).toBe( email ?? null );
		}
	);

	it( 'renders claimed and invalid gift states without redirecting', async () => {
		const replace = vi
			.spyOn( page, 'replace' )
			.mockReturnValue( {} as ReturnType< typeof page.replace > );
		mockGift( 200, { ...gift, is_claimed: true } );
		const loggedOut = renderPage();

		expect(
			await screen.findByRole( 'heading', { name: 'This gift has already been claimed' } )
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Log in' } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( encodeURIComponent( claimPath ) )
		);
		expect( replace ).not.toHaveBeenCalled();
		loggedOut.unmount();

		mockGift( 200, { ...gift, is_claimed: true } );
		const loggedIn = renderPage( true );
		expect( await screen.findByRole( 'link', { name: 'Go to your sites' } ) ).toHaveAttribute(
			'href',
			'/sites'
		);
		loggedIn.unmount();

		mockGift( 404, { code: 'gift_not_found' } );
		const notFound = renderPage();
		expect(
			await screen.findByRole( 'heading', { name: 'We couldn’t find this gift.' } )
		).toBeVisible();
		expect( replace ).not.toHaveBeenCalled();
		notFound.unmount();

		renderWithProvider( <GiftClaim /> );
		expect( screen.getByRole( 'heading', { name: 'We couldn’t find this gift.' } ) ).toBeVisible();
	} );

	it( 'lists only eligible free simple sites sorted by slug and applies the gift to one', async () => {
		const user = userEvent.setup();
		await renderChooseSite( [
			pottery,
			makeSite( 13, 'not-owned.wordpress.com', { capabilities: { manage_options: false } } ),
			makeSite( 22, 'shared-admin.wordpress.com', { site_owner: 2 } ),
			makeSite( 14, 'paid.wordpress.com', { plan: { is_free: false } } ),
			makeSite( 15, 'atomic.wpcomstaging.com', { is_wpcom_atomic: true } ),
			makeSite( 16, 'jetpack.example.com', { jetpack: true } ),
			makeSite( 17, 'staging.wpcomstaging.com', { is_wpcom_staging_site: true } ),
			makeSite( 18, 'deleted.wordpress.com', { is_deleted: true } ),
			makeSite( 19, 'a4a.wordpress.com', { is_a4a_dev_site: true } ),
			makeSite( 20, 'domain.example.com', { options: { is_domain_only: true } } ),
			makeSite( 21, 'p2.wordpress.com', { options: { is_wpforteams_site: true } } ),
			garden,
		] );

		expect( screen.getAllByRole( 'radio' ).map( ( r ) => r.getAttribute( 'value' ) ) ).toEqual( [
			'new',
			'12',
			'11',
		] );
		expect( JSON.stringify( vi.mocked( PageViewTracker ).mock.calls ) ).not.toContain( claimKey );

		const claim = mockClaim( 200, { blog_id: 11 } );
		await user.click( screen.getByRole( 'radio', { name: 'lenaspottery.wordpress.com' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Apply gift' } ) );
		await waitFor( () =>
			expect( assign ).toHaveBeenCalledWith( '/home/lenaspottery.wordpress.com' )
		);
		expect( claim.isDone() ).toBe( true );
	} );

	it( 'creates a new site, reuses it on claim retry, and creates another if renamed', async () => {
		const user = userEvent.setup();
		await renderChooseSite( [] );
		const firstCreate = mockCreateSite( '21', 'adasbakery.wordpress.com' );
		mockClaim( 500, { code: 'gift_claim_failed' }, 21 );

		const nameInput = screen.getByRole( 'textbox', { name: 'Give your new site a name' } );
		await user.type( nameInput, '  Ada’s Bakery ' );
		await user.click( screen.getByRole( 'button', { name: 'Apply gift' } ) );

		await screen.findAllByText( 'We couldn’t apply your gift. Please try again.' );
		expect( firstCreate.requests[ 0 ] ).toMatchObject( {
			blog_name: 'Ada’s Bakery',
			options: { site_creation_flow: 'gift-claim' },
		} );

		const unusedCreate = mockCreateSite( '99', 'unused.wordpress.com' );
		const retryClaim = mockClaim( 500, { code: 'gift_claim_failed' }, 21 );
		await user.click( screen.getByRole( 'button', { name: 'Apply gift' } ) );
		await waitFor( () => {
			expect( retryClaim.isDone() ).toBe( true );
			expect( screen.getByRole( 'button', { name: 'Apply gift' } ) ).toBeEnabled();
		} );
		expect( unusedCreate.scope.isDone() ).toBe( false );
		nock.cleanAll();

		await user.clear( nameInput );
		await user.type( nameInput, 'Ada’s Studio' );
		const secondCreate = mockCreateSite( '22', 'adasstudio.wordpress.com' );
		mockClaim( 200, { blog_id: 22 }, 22 );
		await user.click( screen.getByRole( 'button', { name: 'Apply gift' } ) );

		await waitFor( () =>
			expect( assign ).toHaveBeenCalledWith( '/home/adasstudio.wordpress.com' )
		);
		expect( secondCreate.scope.isDone() ).toBe( true );
	} );

	it( 'handles switch-account logout and refreshes when the gift was already claimed', async () => {
		const user = userEvent.setup();
		await renderChooseSite();

		await user.click( screen.getByRole( 'button', { name: 'Switch account' } ) );
		expect( vi.mocked( redirectToLogout ).mock.calls[ 0 ][ 0 ] ).toContain(
			encodeURIComponent( `https://wordpress.com${ claimPath }` )
		);

		mockClaim( 409, { code: 'gift_already_claimed' } );
		mockGift( 200, { ...gift, is_claimed: true } );
		await user.click( screen.getByRole( 'radio', { name: 'lenaspottery.wordpress.com' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Apply gift' } ) );
		expect(
			await screen.findByRole( 'heading', { name: 'This gift has already been claimed' } )
		).toBeVisible();
	} );
} );
