import { createActions } from '../actions';
import { sites, siteTheme, launchStatus, siteSetupErrors } from '../reducer';
import {
	CurrentTheme,
	SiteLaunchError,
	SiteLaunchState,
	SiteLaunchStatus,
	SiteDetails,
	SiteError,
} from '../types';

describe( 'Site', () => {
	const siteDetailsResponse: SiteDetails = {
		ID: 12345,
		name: 'My test site',
		description: '',
		URL: 'http://mytestsite12345.wordpress.com',
	};

	const siteErrorResponse: SiteError = {
		error: 'unknown_blog',
		message: 'Unknown blog',
	};

	it( 'returns the correct default state', () => {
		const state = sites( undefined, { type: 'TEST_ACTION' } );
		expect( state ).toEqual( {} );
	} );

	it( 'returns site data keyed by id', () => {
		const state = sites( undefined, {
			type: 'RECEIVE_SITE',
			siteId: 12345,
			response: siteDetailsResponse,
		} );
		expect( state ).toEqual( {
			12345: siteDetailsResponse,
		} );
	} );

	it.each( [
		[ 'javascript:alert(1)//', undefined ],
		[ 'https:example.com/wp-admin/', 'https://example.com/wp-admin/' ],
		[ 'https://example.com/wp-admin/', 'https://example.com/wp-admin/' ],
	] )( 'turns a received admin_url %s into %j', ( adminUrl, expected ) => {
		const state = sites( undefined, {
			type: 'RECEIVE_SITE',
			siteId: 12345,
			response: { ...siteDetailsResponse, options: { admin_url: adminUrl } },
		} );

		expect( state[ 12345 ]?.options?.admin_url ).toBe( expected );
	} );

	it( 'clears data keyed by id, and no other data is affected', () => {
		const originalState = {
			12345: siteDetailsResponse,
			23456: siteDetailsResponse,
		};
		const updatedState = sites( originalState, {
			type: 'RECEIVE_SITE_FAILED',
			siteId: 23456,
			response: siteErrorResponse,
		} );

		expect( updatedState ).toEqual( {
			12345: siteDetailsResponse,
		} );
	} );

	describe( 'Launch Status', () => {
		type ClientCredentials = { client_id: string; client_secret: string };

		let siteId: number;
		let client_id: string;
		let client_secret: string;
		let mockedClientCredentials: ClientCredentials;
		let originalState: { [ key: number ]: SiteLaunchState };

		beforeEach( () => {
			siteId = 12345;
			client_id = 'magic_client_id';
			client_secret = 'magic_client_secret';
			mockedClientCredentials = { client_id, client_secret };
			originalState = {
				[ siteId ]: { status: SiteLaunchStatus.UNINITIALIZED, errorCode: undefined },
			};
		} );

		it( 'should default to the initial state when an unknown action is dispatched', () => {
			const state = launchStatus( undefined, { type: 'TEST_ACTION' } );
			expect( state ).toStrictEqual( {} );
		} );

		it( 'should set the status to SiteLaunchStatus.IN_PROGRESS when a LAUNCH_SITE_START action is dispatched', () => {
			const { launchSiteStart } = createActions( mockedClientCredentials );

			const action = launchSiteStart( siteId );
			const expected = {
				...originalState,
				[ siteId ]: { ...originalState[ siteId ], status: SiteLaunchStatus.IN_PROGRESS },
			};

			expect( launchStatus( originalState, action ) ).toEqual( expected );
		} );

		it( 'should set the status to SiteLaunchStatus.SUCCESS when a LAUNCH_SITE_SUCCESS action is dispatched', () => {
			const { launchSiteSuccess } = createActions( mockedClientCredentials );

			const action = launchSiteSuccess( siteId );
			const expected = {
				...originalState,
				[ siteId ]: { ...originalState[ siteId ], status: SiteLaunchStatus.SUCCESS },
			};

			expect( launchStatus( originalState, action ) ).toEqual( expected );
		} );

		it( 'should set the status to SiteLaunchStatus.FAILURE and set an errorCode when a LAUNCH_SITE_FAILURE action is dispatched', () => {
			const { launchSiteFailure } = createActions( mockedClientCredentials );
			const error = SiteLaunchError.INTERNAL;
			const action = launchSiteFailure( siteId, error );
			const expected = {
				...originalState,
				[ siteId ]: {
					...originalState[ siteId ],
					status: SiteLaunchStatus.FAILURE,
					errorCode: SiteLaunchError.INTERNAL,
				},
			};

			expect( launchStatus( originalState, action ) ).toEqual( expected );
		} );
	} );

	describe( 'Site Setup Errors', () => {
		type ClientCredentials = { client_id: string; client_secret: string };

		let client_id: string;
		let client_secret: string;
		let mockedClientCredentials: ClientCredentials;
		let originalState: { [ key: number ]: SiteLaunchState };

		beforeEach( () => {
			client_id = 'magic_client_id';
			client_secret = 'magic_client_secret';
			mockedClientCredentials = { client_id, client_secret };
			originalState = {};
		} );

		it( 'should default to the initial state when an unknown action is dispatched', () => {
			const state = siteSetupErrors( undefined, { type: 'TEST_ACTION' } );
			expect( state ).toStrictEqual( {} );
		} );

		it( 'should set a site setup error when a SET_SITE_SETUP_ERROR action is dispatched', () => {
			const { setSiteSetupError } = createActions( mockedClientCredentials );

			const error = 'test_error';
			const message = 'This is a test error';

			const action = setSiteSetupError( error, message );
			const expected = {
				error,
				message,
			};

			expect( siteSetupErrors( originalState, action ) ).toEqual( expected );
		} );

		it( 'should clear a site setup error when a CLEAR_SITE_SETUP_ERROR action is dispatched', () => {
			const { clearSiteSetupError } = createActions( mockedClientCredentials );

			const action = clearSiteSetupError();
			const expected = {};

			expect( siteSetupErrors( originalState, action ) ).toEqual( expected );
		} );
	} );
} );

describe( 'Site Theme', () => {
	const siteThemeResponse: CurrentTheme = {
		id: 'tazza',
	};

	it( 'returns site data keyed by id', () => {
		const state = siteTheme( undefined, {
			type: 'RECEIVE_SITE_THEME',
			siteId: 12345,
			theme: siteThemeResponse,
		} );
		expect( state ).toEqual( {
			12345: siteThemeResponse,
		} );
	} );
} );
