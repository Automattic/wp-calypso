/**
 * @vitest-environment jsdom
 */

import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18N, I18NContext } from 'i18n-calypso';
import { StrictMode } from 'react';
import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import { fetchCurrentUser } from 'calypso/state/current-user/actions';
import { AcceptSiteTransfer } from '../accept-site-transfer';

const { acceptInvite, navigate, requestSite } = vi.hoisted( () => ( {
	acceptInvite: vi.fn(),
	navigate: vi.fn(),
	requestSite: vi.fn(),
} ) );

vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/loading-bar', () => ( { LoadingBar: () => null } ) );
vi.mock( 'calypso/my-sites/checkout/checkout-thank-you/redesign-v2/masterbar-styled', () => ( {
	default: () => null,
} ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/state/current-user/actions', () => ( { fetchCurrentUser: vi.fn() } ) );
vi.mock( 'calypso/state/invites/init', () => ( {} ) );
vi.mock( 'calypso/state/invites/actions', () => ( {
	acceptInvite:
		( ...args: unknown[] ) =>
		() =>
			acceptInvite( ...args ),
} ) );
vi.mock( 'calypso/state/sites/actions', () => ( {
	requestSite: ( siteId: string ) => () => requestSite( siteId ),
	receiveSite: ( site: unknown ) => ( { type: 'RECEIVE_SITE', site } ),
} ) );
vi.mock( 'calypso/lib/navigate', () => ( { navigate } ) );
vi.mock( 'calypso/state', () => ( {
	useSelector: ( selector: ( state: object ) => unknown ) =>
		selector( {
			currentUser: { id: 21 },
			sites: { items: { 8: { ID: 8, URL: 'https://example.com' } } },
		} ),
} ) );

const dispatch = ( action: unknown ) =>
	typeof action === 'function' ? action( dispatch ) : action;
const props = { siteId: '8', inviteKey: 'invite_signed', dispatch };
const site = { ID: 8, site_owner: 10, capabilities: { manage_options: true } };
const get = vi.mocked( wpcom.req.get );
const pendingInvite = {
	invite: {
		invite_slug: 'invite',
		blog_id: '8',
		meta: { role: 'administrator' },
	},
	blog_details: { title: 'Example site' },
	inviter: {},
};

beforeEach( () => {
	vi.resetAllMocks();
	get.mockResolvedValue( pendingInvite );
	acceptInvite.mockResolvedValue( {} );
	requestSite.mockResolvedValue( site );
} );

afterEach( () => {
	vi.useRealTimers();
} );

it( 'shares one acceptance across effect replays, rerenders and an in-flight remount', async () => {
	let finishAcceptance!: () => void;
	acceptInvite.mockReturnValue(
		new Promise< void >( ( resolve ) => ( finishAcceptance = resolve ) )
	);
	const { rerender, unmount } = render(
		<StrictMode>
			<AcceptSiteTransfer { ...props } />
		</StrictMode>
	);
	await waitFor( () => expect( acceptInvite ).toHaveBeenCalledTimes( 1 ) );
	expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Transferring site ownership' );

	rerender(
		<StrictMode>
			<AcceptSiteTransfer { ...props } redirectTo="/checkout/example.com" />
		</StrictMode>
	);
	unmount();
	render( <AcceptSiteTransfer { ...props } redirectTo="/checkout/example.com" /> );
	await act( async () => {} );
	expect( get ).toHaveBeenCalledTimes( 1 );
	expect( acceptInvite ).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining( { inviteKey: 'invite_signed' } ),
		null,
		{ showNotices: false, waitForUserRefresh: false }
	);
	expect( requestSite ).not.toHaveBeenCalled();
	expect( navigate ).not.toHaveBeenCalled();

	requestSite.mockResolvedValue( { ...site, site_owner: 21 } );
	await act( async () => finishAcceptance() );
	expect( navigate ).toHaveBeenCalledExactlyOnceWith( '/checkout/example.com' );
} );

it( 'does not resubmit acceptance when translations change while the request is pending', async () => {
	let finishAcceptance!: () => void;
	acceptInvite.mockReturnValue(
		new Promise< void >( ( resolve ) => ( finishAcceptance = resolve ) )
	);
	const i18n = new I18N();
	render(
		<I18NContext.Provider value={ i18n }>
			<AcceptSiteTransfer { ...props } />
		</I18NContext.Provider>
	);
	await waitFor( () => expect( acceptInvite ).toHaveBeenCalledTimes( 1 ) );

	await act( async () => i18n.addTranslations( {} ) );
	expect( acceptInvite ).toHaveBeenCalledTimes( 1 );
	await act( async () => finishAcceptance() );
} );

it( 'reports ownership as unconfirmed at the deadline and only retries the read', async () => {
	vi.useFakeTimers();
	const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
	render( <AcceptSiteTransfer { ...props } /> );

	await act( async () => vi.advanceTimersByTimeAsync( 0 ) );
	expect( requestSite ).toHaveBeenCalledExactlyOnceWith( props.siteId );
	expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Transferring site ownership' );
	expect( navigate ).not.toHaveBeenCalled();
	await act( async () => vi.advanceTimersByTimeAsync( 30_000 ) );

	expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'We couldn’t confirm the transfer yet' );
	expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'You can still manage this site' );
	expect( screen.getByRole( 'link', { name: 'Contact support' } ) ).toHaveAttribute(
		'href',
		'/help'
	);
	expect( navigate ).not.toHaveBeenCalled();

	requestSite.mockResolvedValue( { ...site, site_owner: 21 } );
	await act( async () => {
		await user.click( screen.getByRole( 'button', { name: 'Check ownership again' } ) );
	} );
	expect( navigate ).toHaveBeenCalledExactlyOnceWith( '/settings/site-transferred/example.com' );
	expect( acceptInvite ).toHaveBeenCalledTimes( 1 );
} );

it( 'continues from the verified acceptance response while the account refresh is pending', async () => {
	const { acceptInvite: realAcceptInvite } = await vi.importActual<
		typeof import( 'calypso/state/invites/actions' )
	>( 'calypso/state/invites/actions' );
	acceptInvite.mockImplementation( ( ...args: Parameters< typeof realAcceptInvite > ) =>
		dispatch( realAcceptInvite( ...args ) )
	);
	vi.mocked( fetchCurrentUser ).mockReturnValue( () => new Promise< void >( () => {} ) );
	get.mockResolvedValueOnce( pendingInvite ).mockResolvedValueOnce( {
		site: { ...site, site_owner: 21 },
	} );
	requestSite.mockRejectedValue( new Error( 'Site request unavailable' ) );
	render( <AcceptSiteTransfer { ...props } /> );

	await waitFor( () =>
		expect( navigate ).toHaveBeenCalledExactlyOnceWith( '/settings/site-transferred/example.com' )
	);
	expect( fetchCurrentUser ).toHaveBeenCalledTimes( 1 );
	expect( requestSite ).not.toHaveBeenCalled();
} );

it( 'checks the requested site when acceptance returns another site', async () => {
	acceptInvite.mockResolvedValue( { site: { ...site, ID: 9, site_owner: 21 } } );
	render( <AcceptSiteTransfer { ...props } /> );

	await waitFor( () => expect( requestSite ).toHaveBeenCalledExactlyOnceWith( props.siteId ) );
	expect( navigate ).not.toHaveBeenCalled();
} );

it( 'lets the recipient retry a temporary lookup failure before accepting', async () => {
	get.mockRejectedValueOnce( new Error( 'Network unavailable' ) );
	acceptInvite.mockResolvedValue( { site: { ...site, site_owner: 21 } } );
	const user = userEvent.setup();
	render( <AcceptSiteTransfer { ...props } /> );

	expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
		'We couldn’t load the transfer invitation'
	);
	expect( acceptInvite ).not.toHaveBeenCalled();
	expect( requestSite ).not.toHaveBeenCalled();

	await user.click( screen.getByRole( 'button', { name: 'Try again' } ) );
	await waitFor( () =>
		expect( navigate ).toHaveBeenCalledExactlyOnceWith( '/settings/site-transferred/example.com' )
	);
	expect( get ).toHaveBeenCalledTimes( 2 );
	expect( acceptInvite ).toHaveBeenCalledTimes( 1 );
} );

it( 'only offers another ownership check if the acceptance request times out', async () => {
	acceptInvite.mockRejectedValue(
		Object.assign( new Error( 'Request timed out' ), { status: 408 } )
	);
	const user = userEvent.setup();
	render( <AcceptSiteTransfer { ...props } /> );

	expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
		'We couldn’t confirm the transfer yet'
	);
	expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
	requestSite.mockResolvedValue( { ...site, site_owner: 21 } );
	await user.click( screen.getByRole( 'button', { name: 'Check ownership again' } ) );
	await waitFor( () =>
		expect( navigate ).toHaveBeenCalledExactlyOnceWith( '/settings/site-transferred/example.com' )
	);
	expect( get ).toHaveBeenCalledTimes( 1 );
	expect( acceptInvite ).toHaveBeenCalledTimes( 1 );
} );

it.each( [ 'details', 'acceptance' ] )(
	'shows one recovery alert when invitation %s is rejected',
	async ( step ) => {
		const failure = Object.assign( new Error( 'Invitation expired' ), { status: 404 } );
		if ( step === 'details' ) {
			get.mockRejectedValue( failure );
		} else {
			acceptInvite.mockRejectedValue( failure );
		}
		requestSite.mockRejectedValue( new Error( 'Access denied' ) );
		render( <AcceptSiteTransfer { ...props } /> );

		expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
			'ask the current site owner for a new invitation'
		);
		expect( screen.queryByText( 'You can still manage this site.' ) ).not.toBeInTheDocument();
		expect( requestSite ).toHaveBeenCalledTimes( 1 );
		expect( navigate ).not.toHaveBeenCalled();
	}
);

it( 'continues if ownership is verified after an already-used invitation is rejected', async () => {
	get.mockRejectedValue( Object.assign( new Error( 'Invitation already used' ), { status: 400 } ) );
	requestSite.mockResolvedValue( { ...site, site_owner: 21 } );
	render( <AcceptSiteTransfer { ...props } /> );

	await waitFor( () =>
		expect( navigate ).toHaveBeenCalledExactlyOnceWith( '/settings/site-transferred/example.com' )
	);
	expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
} );
