/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { Site } from '@automattic/data-stores';
import { useLaunchpad } from '@automattic/launchpad';
import { useDispatch } from '@wordpress/data';
import nock from 'nock';
import React from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { type Mock, vi } from 'vitest';
import { createReduxStore } from 'calypso/state/create-store';
import { getInitialState, getStateFromCache } from 'calypso/state/initial-state';
import initialReducer from 'calypso/state/reducer';
import { setStore } from 'calypso/state/redux-store';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import Launchpad from '../index';
import { buildSiteDetails, defaultSiteDetails, MOCK_USE_QUERY_RESULT } from './lib/fixtures';

vi.mock( '../launchpad-site-preview', () => ( {
	default: () => {
		return <div></div>;
	},
} ) );

vi.mock( 'calypso/data/domains/use-get-domains-query', () => ( {
	useGetDomainsQuery: () => ( {
		isLoading: true,
		data: [
			{
				domain: 'testnewsletter.wordpress.com',
				wpcom_domain: true,
			},
		],
	} ),
} ) );

vi.mock( 'calypso/state/sites/hooks/use-site-global-styles-status', () => ( {
	useSiteGlobalStylesStatus: () => ( {
		shouldLimitGlobalStyles: false,
		globalStylesInUse: false,
	} ),
} ) );

vi.mock( '@automattic/launchpad', async () => {
	const actual =
		await vi.importActual< typeof import( '@automattic/launchpad' ) >( '@automattic/launchpad' );
	return { ...actual, useLaunchpad: vi.fn( actual.useLaunchpad ) };
} );

declare global {
	interface Window {
		initialReduxState: object;
	}
}

const siteSlug = 'testnewsletter.wordpress.com';
const user = {
	ID: 1234,
	username: 'testUser',
	email: 'testEmail@gmail.com',
};

function renderLaunchpad(
	props = {},
	siteDetails = defaultSiteDetails,
	initialReduxState = {},
	route = '/setup/newsletter/launchpad?siteSlug=testnewsletter.wordpress.com'
): void {
	function TestLaunchpad( props ) {
		window.initialReduxState = initialReduxState;
		const initialState = getInitialState( initialReducer, user.ID );
		const reduxStore = createReduxStore( initialState, initialReducer );
		setStore( reduxStore, getStateFromCache( user.ID ) );

		const SITE_STORE = Site.register( {
			client_id: config( 'wpcom_signup_id' ),
			client_secret: config( 'wpcom_signup_id' ),
		} );

		const { receiveSite } = useDispatch( SITE_STORE );

		receiveSite( siteDetails.ID, siteDetails );

		return (
			<Provider store={ reduxStore }>
				<MemoryRouter initialEntries={ [ route ] }>
					<Launchpad { ...props } />
				</MemoryRouter>
			</Provider>
		);
	}

	renderWithProvider( <TestLaunchpad { ...props } /> );
}

describe( 'Launchpad', () => {
	const props = {
		/* eslint-disable @typescript-eslint/no-empty-function */
		navigation: {
			submit: () => {},
			goNext: () => {},
			goToStep: () => {},
		},
		/* eslint-enable @typescript-eslint/no-empty-function */
	};

	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ siteSlug }/launchpad` )
			.reply( 200, {
				checklist_statuses: {},
				launchpad_screen: 'full',
				site_intent: '',
			} );
		vi.clearAllMocks();
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		nock.cleanAll();
		vi.restoreAllMocks();
	} );

	describe( 'when loading the Launchpad view', () => {
		describe( 'and the site is launchpad enabled', () => {
			it( 'does not redirect', () => {
				( useLaunchpad as Mock ).mockReturnValue( {
					...MOCK_USE_QUERY_RESULT,
					data: { launchpad_screen: 'full' },
				} );
				const initialReduxState = { currentUser: { id: user.ID } };
				renderLaunchpad(
					props,
					defaultSiteDetails,
					initialReduxState,
					`/setup/newsletter/launchpad?siteSlug=${ siteSlug }`
				);
				expect( browserLocation.replace ).not.toHaveBeenCalled();
				expect( browserLocation.assign ).not.toHaveBeenCalled();
			} );

			it( 'does not redirect when site id is used', () => {
				( useLaunchpad as Mock ).mockReturnValue( {
					...MOCK_USE_QUERY_RESULT,
					data: { launchpad_screen: 'full' },
				} );
				const initialReduxState = { currentUser: { id: user.ID } };
				renderLaunchpad(
					props,
					defaultSiteDetails,
					initialReduxState,
					`/setup/newsletter/launchpad?siteId=${ defaultSiteDetails.ID }`
				);
				expect( browserLocation.replace ).not.toHaveBeenCalled();
				expect( browserLocation.assign ).not.toHaveBeenCalled();
			} );
		} );

		describe( 'and the site is not launchpad enabled', () => {
			it( 'redirects to Calypso My Home', () => {
				( useLaunchpad as Mock ).mockReturnValueOnce( {
					...MOCK_USE_QUERY_RESULT,
					data: { launchpad_screen: 'off' },
				} );
				const initialReduxState = { currentUser: { id: user.ID } };
				renderLaunchpad(
					props,
					buildSiteDetails( {
						options: {
							...defaultSiteDetails.options,
							launchpad_screen: 'off',
						},
					} ),
					initialReduxState,
					`/setup/newsletter/launchpad?siteSlug=${ siteSlug }`
				);
				expect( browserLocation.replace ).toHaveBeenCalledTimes( 1 );
				expect( browserLocation.replace ).toHaveBeenCalledWith(
					expect.stringMatching( `/home/${ siteSlug }` )
				);
			} );
		} );

		describe( 'user is logged out', () => {
			it( 'should redirect user to Calypso My Home', () => {
				renderLaunchpad(
					props,
					buildSiteDetails( {
						options: {
							...defaultSiteDetails.options,
							launchpad_screen: 'off',
						},
					} ),
					{},
					`/setup/newsletter/launchpad?siteSlug=${ siteSlug }`
				);
				expect( browserLocation.replace ).toHaveBeenCalledWith(
					expect.stringMatching( `/home/${ siteSlug }` )
				);
			} );
		} );

		describe( 'site slug does not exist', () => {
			it( 'should redirect user to Calypso My Home', () => {
				const initialReduxState = { currentUser: { id: user.ID } };
				renderLaunchpad(
					props,
					buildSiteDetails( {
						options: {
							...defaultSiteDetails.options,
							launchpad_screen: 'off',
						},
					} ),
					initialReduxState,
					'/setup/newsletter/launchpad'
				);
				expect( browserLocation.replace ).toHaveBeenCalledWith( '/home' );
			} );
		} );
	} );
} );
