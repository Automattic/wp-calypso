/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import { useDispatch } from 'calypso/state';
import preferences from 'calypso/state/preferences/reducer';
import { setSelectedSiteId } from 'calypso/state/ui/actions';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import MigrateSubscribersModal from '../migrate-subscribers-modal';

vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( {
	default: vi.fn( () => false ),
} ) );

const CURRENT_USER_ID = 42;
const TARGET_JETPACK_SITE_ID = 259853795;
const SIMPLE_SITE_ID = 55205124;
const REDIRECT_SIMPLE_SITE_ID = 55205125;
const OTHER_USER_SITE_ID = 99999999;
const DELETED_SIMPLE_SITE_ID = 55205126;

const createSite = ( ID: number, name: string, slug: string, overrides: object = {} ) => ( {
	ID,
	name,
	slug,
	URL: `https://${ slug }`,
	visible: true,
	site_owner: CURRENT_USER_ID,
	options: { wpcom_admin_interface: 'calypso' },
	...overrides,
} );

const targetJetpackSite = createSite(
	TARGET_JETPACK_SITE_ID,
	'Target Jetpack Site',
	'targetjetpack.example.com',
	{ jetpack: true, options: { wpcom_admin_interface: 'wp-admin' } }
);
const secondOwnedJetpackSite = createSite(
	259853796,
	'Second Jetpack Site',
	'secondjetpack.example.com',
	{ jetpack: true }
);
const ownedSimpleNonClassicSite = createSite(
	SIMPLE_SITE_ID,
	'Old Simple Blog',
	'oldsimple.wordpress.com',
	// Its domain moved to the Jetpack site.
	{ URL: targetJetpackSite.URL, options: { unmapped_url: 'https://oldsimple.wordpress.com' } }
);
const ownedRedirectNamelessSite = createSite(
	REDIRECT_SIMPLE_SITE_ID,
	'   ',
	'unmapped.wordpress.com',
	{
		URL: 'https://redirected.example.com',
		options: {
			wpcom_admin_interface: 'calypso',
			is_redirect: true,
			unmapped_url: 'https://unmapped.wordpress.com',
		},
	}
);
const otherUserSimpleSite = createSite(
	OTHER_USER_SITE_ID,
	'Someone Else Blog',
	'someoneelse.wordpress.com',
	{ site_owner: 777 }
);
const deletedOwnedSimpleSite = createSite(
	DELETED_SIMPLE_SITE_ID,
	'Deleted Simple Blog',
	'deletedsimple.wordpress.com',
	{ is_deleted: true, options: undefined }
);

function createInitialState( sitesItems: Record< number, object > ) {
	return {
		currentUser: {
			id: CURRENT_USER_ID,
			user: {
				ID: CURRENT_USER_ID,
				site_count: 4,
				visible_site_count: 4,
				jetpack_site_count: 1,
				jetpack_visible_site_count: 1,
				primary_blog: TARGET_JETPACK_SITE_ID,
			},
			capabilities: {},
		},
		sites: {
			items: sitesItems,
			requestingAll: false,
			hasAllSitesList: true,
			domains: {
				items: {},
				requesting: {},
			},
			plans: {},
		},
		ui: {
			selectedSiteId: TARGET_JETPACK_SITE_ID,
		},
		preferences: {
			remoteValues: {},
		},
	};
}

function renderModal( {
	isVisible = true,
	sitesItems = { [ TARGET_JETPACK_SITE_ID ]: targetJetpackSite },
	migrateSubscribersCallback = vi.fn(),
}: {
	isVisible?: boolean;
	sitesItems?: Record< number, object >;
	migrateSubscribersCallback?: ( id: number ) => void;
} = {} ) {
	const queryClient = new QueryClient( {
		defaultOptions: {
			queries: {
				retry: false,
			},
		},
	} );

	let dispatch!: ReturnType< typeof useDispatch >;
	const ModalWithDispatch = () => {
		dispatch = useDispatch();
		return (
			<MigrateSubscribersModal
				isVisible={ isVisible }
				onClose={ vi.fn() }
				migrateSubscribersCallback={ migrateSubscribersCallback }
			/>
		);
	};

	renderWithProvider( <ModalWithDispatch />, {
		initialState: createInitialState( sitesItems ),
		reducers: { ui, preferences },
		queryClient,
	} );

	return { dispatch, migrateSubscribersCallback };
}

describe( 'MigrateSubscribersModal', () => {
	afterEach( () => {
		nock.cleanAll();
		vi.clearAllMocks();
	} );

	test( 'shows WordPress.com Simple non-Classic sites on Jetpack Cloud and migrates from them', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const user = userEvent.setup();

		const scope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( ( query ) => query.site_visibility === 'all' && query.include_a8c_owned === 'false' )
			.reply( 200, {
				sites: [
					deletedOwnedSimpleSite,
					targetJetpackSite,
					ownedSimpleNonClassicSite,
					ownedRedirectNamelessSite,
					otherUserSimpleSite,
				],
			} );

		const { migrateSubscribersCallback } = renderModal();

		expect( await screen.findByText( 'Old Simple Blog' ) ).toBeVisible();
		expect( scope.isDone() ).toBe( true );
		expect( screen.getByText( 'oldsimple.wordpress.com' ) ).toBeVisible();

		const submitButton = screen.getByRole( 'button', { name: 'Migrate subscribers' } );
		expect( submitButton ).toBeEnabled();

		await user.click( screen.getByText( 'Old Simple Blog' ) );

		expect( screen.getByLabelText( 'unmapped.wordpress.com' ) ).toBeVisible();
		expect( screen.getAllByText( 'unmapped.wordpress.com' ) ).toHaveLength( 2 );
		expect( screen.queryByLabelText( 'targetjetpack.example.com' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Someone Else Blog' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Deleted Simple Blog' ) ).not.toBeInTheDocument();

		await user.click( screen.getByLabelText( 'unmapped.wordpress.com' ) );
		await user.click( submitButton );

		expect(
			screen.getByText(
				( _, element ) =>
					element?.tagName === 'P' &&
					element.textContent ===
						'This will move all of the subscribers from unmapped.wordpress.com to Target Jetpack Site. Are you sure?'
			)
		).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Confirm subscriber move' } ) );

		expect( migrateSubscribersCallback ).toHaveBeenCalledTimes( 1 );
		expect( migrateSubscribersCallback ).toHaveBeenCalledWith( REDIRECT_SIMPLE_SITE_ID );
	} );

	test( 'shows placeholder and disables submit while loading sites on Jetpack Cloud', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const user = userEvent.setup();

		let resolveReply!: () => void;
		const replyReady = new Promise< void >( ( resolve ) => {
			resolveReply = resolve;
		} );

		const scope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( async () => {
				await replyReady;
				return [ 200, { sites: [ targetJetpackSite, ownedSimpleNonClassicSite ] } ];
			} );

		try {
			renderModal( {
				sitesItems: {
					[ TARGET_JETPACK_SITE_ID ]: targetJetpackSite,
					[ secondOwnedJetpackSite.ID ]: secondOwnedJetpackSite,
				},
			} );

			await user.click( screen.getByText( 'This is an example' ) );
			expect( screen.queryByText( 'Second Jetpack Site' ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) ).toBeDisabled();
		} finally {
			resolveReply();
		}

		expect( await screen.findByText( 'Old Simple Blog' ) ).toBeVisible();
		expect( scope.isDone() ).toBe( true );
		expect( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) ).toBeEnabled();
	} );

	test( 'uses Redux sites without calling /me/sites outside Jetpack Cloud', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( false );
		const user = userEvent.setup();

		const unexpectedScope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );

		const { migrateSubscribersCallback } = renderModal( {
			sitesItems: {
				[ TARGET_JETPACK_SITE_ID ]: targetJetpackSite,
				[ SIMPLE_SITE_ID ]: ownedSimpleNonClassicSite,
			},
		} );

		expect( screen.getByText( 'Old Simple Blog' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Confirm subscriber move' } ) );

		expect( migrateSubscribersCallback ).toHaveBeenCalledWith( SIMPLE_SITE_ID );
		expect( unexpectedScope.isDone() ).toBe( false );
	} );

	test( 'falls back to another eligible site when the selected source becomes the target site', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( false );
		const user = userEvent.setup();

		const { dispatch, migrateSubscribersCallback } = renderModal( {
			sitesItems: {
				[ TARGET_JETPACK_SITE_ID ]: targetJetpackSite,
				[ SIMPLE_SITE_ID ]: ownedSimpleNonClassicSite,
			},
		} );

		await user.click( screen.getByText( 'Old Simple Blog' ) );
		await user.click( screen.getAllByLabelText( 'oldsimple.wordpress.com' )[ 1 ] );
		act( () => void dispatch( setSelectedSiteId( SIMPLE_SITE_ID ) ) );

		await user.click( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Confirm subscriber move' } ) );

		expect( migrateSubscribersCallback ).toHaveBeenCalledWith( TARGET_JETPACK_SITE_ID );
	} );

	test( 'does not call /me/sites on Jetpack Cloud when modal is closed', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );

		const unexpectedScope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );

		renderModal( { isVisible: false } );
		await act( async () => {} );

		expect( screen.queryByText( 'Migrate from' ) ).not.toBeInTheDocument();
		expect( unexpectedScope.isDone() ).toBe( false );
	} );

	test( 'shows an error notice instead of falling back to Redux sites when /me/sites fails, and recovers on retry', async () => {
		vi.mocked( isJetpackCloud ).mockReturnValue( true );
		const user = userEvent.setup();

		const failScope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( ( query ) => query.site_visibility === 'all' && query.include_a8c_owned === 'false' )
			.reply( 500, { error: 'server_error', message: 'Failed to fetch sites' } );

		renderModal( {
			sitesItems: {
				[ TARGET_JETPACK_SITE_ID ]: targetJetpackSite,
				[ secondOwnedJetpackSite.ID ]: secondOwnedJetpackSite,
			},
		} );

		const dialog = screen.getByRole( 'dialog' );
		expect( await within( dialog ).findByText( 'We couldn’t load your sites.' ) ).toBeVisible();
		expect( failScope.isDone() ).toBe( true );
		expect( within( dialog ).queryByText( 'Migrate from' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Second Jetpack Site' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) ).toBeDisabled();

		const retryScope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( ( query ) => query.site_visibility === 'all' && query.include_a8c_owned === 'false' )
			.reply( 200, {
				sites: [ targetJetpackSite, ownedSimpleNonClassicSite ],
			} );

		await user.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		expect( await screen.findByText( 'Old Simple Blog' ) ).toBeVisible();
		expect( retryScope.isDone() ).toBe( true );
		expect(
			within( dialog ).queryByText( 'We couldn’t load your sites.' )
		).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Migrate subscribers' } ) ).toBeEnabled();
	} );
} );
