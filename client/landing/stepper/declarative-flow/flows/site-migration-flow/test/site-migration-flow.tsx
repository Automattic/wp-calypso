/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import config from '@automattic/calypso-config';
import { PLAN_BUSINESS_MONTHLY, PLAN_PERSONAL } from '@automattic/calypso-products';
import { isCurrentUserLoggedIn } from '@automattic/data-stores/src/user/selectors';
import { useLocale } from '@automattic/i18n-utils';
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import { dispatch, select } from '@wordpress/data';
import nock from 'nock';
import { MemoryRouter, useLocation, useNavigate, useNavigationType } from 'react-router';
import { type Mock, type MockInstance, vi } from 'vitest';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { useFlowNavigation } from 'calypso/landing/stepper/declarative-flow/internals/hooks/use-flow-navigation';
import { useStepNavigationWithTracking } from 'calypso/landing/stepper/declarative-flow/internals/hooks/use-step-navigation-with-tracking';
import { useFlowState } from 'calypso/landing/stepper/declarative-flow/internals/state-manager/store';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { ProcessingResult } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/processing-step/constants';
import SiteMigrationIdentify from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-migration-identify';
import {
	mockStepProps,
	renderStep,
} from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/test/helpers';
import {
	getAssertionConditionResult,
	getFlowLocation,
	renderFlow,
	runFlowNavigation,
} from 'calypso/landing/stepper/declarative-flow/test/helpers';
import { useIsSiteAdmin } from 'calypso/landing/stepper/hooks/use-is-site-admin';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { useSiteCopy } from 'calypso/landing/stepper/hooks/use-site-copy';
import * as siteData from 'calypso/landing/stepper/hooks/use-site-data';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { goToCheckout, goToUnifiedCheckout } from 'calypso/landing/stepper/utils/checkout';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { leaveCheckout } from 'calypso/my-sites/checkout/calypso-checkout-leave';
import {
	getCurrentUserId,
	getCurrentUserJetpackVisibleSiteCount,
	getCurrentUserSiteCount,
	getCurrentUserVisibleSiteCount,
	isUserLoggedIn,
} from 'calypso/state/current-user/selectors';
import { errorNotice } from 'calypso/state/notices/actions';
import { getNotices } from 'calypso/state/notices/selectors';
import getSiteOption from 'calypso/state/sites/selectors/get-site-option';
import { renderHookWithProvider } from 'calypso/test-helpers/testing-library';
import { useRecordSignupComplete } from '../../../../hooks/use-record-signup-complete';
import siteMigrationFlow, { freshQuery, readFlowContext } from '../site-migration-flow';
import type { ReactNode } from 'react';
// we need to save the original object for later to not affect tests from other files
const originalLocation = window.location;

vi.mock( 'calypso/state/notices/actions', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'calypso/state/notices/actions' ) >() ),
	errorNotice: vi.fn( () => ( { type: 'NOTICE_CREATE_TEST' } ) ),
} ) );
vi.mock( 'calypso/state/notices/selectors', () => ( { getNotices: vi.fn( () => [] ) } ) );
vi.mock( '@tanstack/react-query', async () => ( {
	...( await vi.importActual< typeof import( '@tanstack/react-query' ) >(
		'@tanstack/react-query'
	) ),
	useQueryClient: vi.fn(
		( await vi.importActual< typeof import( '@tanstack/react-query' ) >( '@tanstack/react-query' ) )
			.useQueryClient
	),
} ) );
vi.mock( 'calypso/landing/stepper/utils/checkout' );
vi.mock( '@automattic/i18n-utils', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/i18n-utils' ) >(
		'@automattic/i18n-utils'
	) ),
	useLocale: vi.fn( () => 'en' ),
} ) );
vi.mock( 'calypso/lib/analytics/tracks', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/lib/analytics/tracks' ) >(
		'calypso/lib/analytics/tracks'
	) ),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( '@automattic/data-stores/src/user/selectors' );
vi.mock( 'calypso/state/current-user/selectors' );
vi.mock( 'calypso/landing/stepper/hooks/use-is-site-admin' );
vi.mock( 'calypso/landing/stepper/hooks/use-site', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/landing/stepper/hooks/use-site' ) >(
		'calypso/landing/stepper/hooks/use-site'
	) ),
	useSiteQuery: vi.fn(),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-site-copy' );
vi.mock( 'calypso/lib/guides/trigger-guides-for-step', () => ( {
	triggerGuidesForStep: vi.fn(),
} ) );

vi.mock( 'calypso/landing/stepper/declarative-flow/internals/state-manager/store', () => ( {
	useFlowState: vi.fn().mockReturnValue( {
		get: vi.fn(),
		set: vi.fn(),
		sessionId: '123',
		queryKey: [ 'stepper-state-item', 'site-migration', '123', 'v1' ],
	} ),
} ) );

vi.mock( 'calypso/state/sites/selectors/get-site-option' );
vi.mock( 'calypso/landing/stepper/hooks/use-record-signup-complete', () => ( {
	useRecordSignupComplete: vi.fn().mockReturnValue( vi.fn() ),
} ) );

const runNavigation = ( options: Parameters< typeof runFlowNavigation >[ 1 ] ) =>
	runFlowNavigation( siteMigrationFlow, options, 'forward' );

const renderNavigation = ( initialEntries: string[], initialIndex = 0 ) =>
	renderHookWithProvider(
		() => {
			const location = useLocation();
			const navigateHistory = useNavigate();
			window.location.search = location.search;
			const { navigate, params } = useFlowNavigation( siteMigrationFlow );
			const navigation = useStepNavigationWithTracking( {
				flow: siteMigrationFlow,
				currentStepRoute: params.step,
				navigate,
			} );
			return {
				navigation,
				location,
				navigationType: useNavigationType(),
				back: () => navigateHistory( -1 ),
			};
		},
		{
			wrapper: ( { children } ) => (
				<MemoryRouter
					basename="/setup"
					initialEntries={ initialEntries }
					initialIndex={ initialIndex }
				>
					{ children }
				</MemoryRouter>
			),
		}
	);

const storedMoveIntent = () =>
	JSON.parse( window.sessionStorage.getItem( 'migration-move-intent' ) ?? 'null' );

describe( 'Site Migration Flow', () => {
	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: { ...originalLocation, assign: vi.fn(), replace: vi.fn() },
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', originalLocation );
	} );

	beforeEach( async () => {
		vi.mocked( useQueryClient ).mockImplementation(
			(
				await vi.importActual< typeof import( '@tanstack/react-query' ) >( '@tanstack/react-query' )
			).useQueryClient
		);
		vi.mocked( getNotices ).mockReturnValue( [] );
		window.sessionStorage.clear();
		// These cases cover the flag-off path for non-WordPress sources. The hand-off to the
		// static-site import flow has its own cases below and enables the flag itself.
		config.disable( 'migration/non-wordpress-source' );
		( window.location.assign as Mock ).mockClear();
		( window.location.replace as Mock ).mockClear();
		( isCurrentUserLoggedIn as Mock ).mockReturnValue( true );
		vi.mocked( isUserLoggedIn ).mockReturnValue( true );
		vi.mocked( useLocale ).mockReturnValue( 'en' );
		( useIsSiteAdmin as Mock ).mockReturnValue( {
			isAdmin: true,
		} );
		( getSiteOption as Mock ).mockReturnValue( 'https://example.wpcomstaging.com/wp-admin/' );
		vi.mocked( getCurrentUserSiteCount ).mockReturnValue( 0 );
		vi.mocked( useSiteQuery ).mockReturnValue( {
			data: null,
			isLoading: false,
			isError: false,
			refetch: vi.fn(),
		} );
		vi.mocked( useSiteCopy ).mockReturnValue( {
			shouldShowSiteCopyItem: false,
			isFetching: false,
			startSiteCopy: vi.fn(),
		} );
		vi.mocked( useFlowState().get ).mockReturnValue( undefined );

		const apiBaseUrl = 'https://public-api.wordpress.com';
		const testSettingsEndpoint = '/rest/v1.4/sites/example.wordpress.com/settings';
		nock( apiBaseUrl ).get( testSettingsEndpoint ).reply( 200, {} );
		nock( apiBaseUrl ).post( testSettingsEndpoint ).reply( 200, {} );
		nock( apiBaseUrl ).post( '/wpcom/v2/guides/trigger' ).reply( 200, {} );
	} );

	describe( 'browser-history Back navigation', () => {
		afterEach( () => {
			window.location.search = '';
		} );

		it.each( [ 'squarespace' ] )(
			'keeps the failed address through platform selection, Back and creation for %s',
			( platform ) => {
				vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
				const { result } = renderNavigation( [
					'/setup/site-migration/site-migration-identify?source=sites-dashboard&ref=new-site-popover&sessionId=escape&host=bluehost&isWpcom=true',
				] );
				const escape = {
					action: 'skip_platform_identification',
					from: 'https://unreachable.example.com',
				};
				act( () => result.current.navigation.submit( escape ) );
				expect( result.current.location.pathname ).toBe( '/site-migration/importList' );
				act( () => result.current.navigation.goBack() );
				expect( result.current.location.pathname ).toBe(
					'/site-migration/site-migration-identify'
				);
				expect( new URLSearchParams( result.current.location.search ).get( 'from' ) ).toBe(
					escape.from
				);
				act( () => result.current.navigation.submit( escape ) );
				act( () => result.current.navigation.submit( { platform } ) );
				expect( result.current.location.pathname ).toBe( '/site-migration/create-site' );
				const query = new URLSearchParams( result.current.location.search );
				expect( query.get( 'from' ) ).toBe( escape.from );
				expect( query.get( 'sessionId' ) ).toBe( 'escape' );
				for ( const key of [ 'host', 'isWpcom' ] ) {
					expect( query.get( key ) ).toBe( '' );
				}
				act( () => result.current.navigation.goBack() );
				expect( result.current.location.pathname ).toBe( '/site-migration/importList' );
				act( () => result.current.navigation.submit( { platform } ) );
				act( () => result.current.navigation.submit( {} ) );
				act( () =>
					result.current.navigation.submit( {
						siteCreated: true,
						siteId: 123,
						siteSlug: 'destination.wordpress.com',
					} )
				);
				const destination = new URL(
					window.location.replace.mock.lastCall?.[ 0 ] ||
						`${ result.current.location.pathname }${ result.current.location.search }`,
					'https://example.com'
				);
				expect( destination.pathname ).toBe(
					platform === 'wordpress'
						? '/site-migration/site-migration-how-to-migrate'
						: '/setup/site-setup/importerSquarespace'
				);
				expect( destination.searchParams.get( 'from' ) ).toBe( escape.from );
				expect( window.location.assign ).not.toHaveBeenCalled();
				expect( goToCheckout ).not.toHaveBeenCalled();
			}
		);

		it.each( [ '', 'https://new.example.com' ] )(
			'returns to automatic detection after clearing the WordPress choice with address "%s"',
			( from ) => {
				vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
				const { result } = renderNavigation( [
					'/setup/site-migration/site-migration-identify?manualPlatform=wordpress&from=https://old.example.com&siteId=123',
				] );

				const openList = () =>
					act( () =>
						result.current.navigation.submit( { action: 'skip_platform_identification', from } )
					);

				openList();
				expect( result.current.location.pathname ).toBe( '/site-migration/importList' );
				act( () => result.current.navigation.goBack() );
				expect(
					new URLSearchParams( result.current.location.search ).get( 'manualPlatform' )
				).toBe( 'wordpress' );
				expect( new URLSearchParams( result.current.location.search ).get( 'from' ) ).toBe( from );

				openList();
				act( () => result.current.navigation.submit( { action: 'use_automatic_detection' } ) );

				expect( result.current.location.pathname ).toBe(
					'/site-migration/site-migration-identify'
				);
				const query = new URLSearchParams( result.current.location.search );
				expect( query.get( 'manualPlatform' ) ).toBe( '' );
				expect( query.get( 'start' ) ).toBe( '' );
				expect( query.get( 'action' ) ).toBe( '' );
				expect( query.get( 'from' ) ).toBe( from );
				expect( query.get( 'siteId' ) ).toBe( '123' );
			}
		);

		it.each( [ false, true ] )(
			'takes WordPress picked from the platform list on to the Reprint site checks (destination: %s)',
			( hasDestination ) => {
				vi.spyOn( config, 'isEnabled' ).mockImplementation(
					( flag ) => flag === 'migration/non-wordpress-source'
				);
				const destination = hasDestination
					? { siteId: '123', siteSlug: 'destination.wordpress.com' }
					: {};
				const source = 'https://source.example.com';
				const { result } = renderNavigation( [
					`/setup/site-migration/site-migration-identify?${ new URLSearchParams( {
						sessionId: 'manual-wordpress',
						...destination,
					} ) }`,
				] );

				act( () =>
					result.current.navigation.submit( {
						action: 'skip_platform_identification',
						from: source,
					} )
				);
				expect( result.current.location.pathname ).toBe( '/site-migration/importList' );

				act( () => result.current.navigation.submit( { platform: 'wordpress' } ) );
				expect( result.current.location.pathname ).toBe(
					'/site-migration/site-migration-identify'
				);
				expect(
					new URLSearchParams( result.current.location.search ).get( 'manualPlatform' )
				).toBe( 'wordpress' );

				act( () =>
					result.current.navigation.submit( {
						action: 'continue',
						platform: 'wordpress',
						from: source,
						host: 'bluehost',
					} )
				);
				expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
				const query = new URLSearchParams( result.current.location.search );
				expect( query.get( 'from' ) ).toBe( source );
				expect( query.get( 'platform' ) ).toBe( 'wordpress' );
				expect( query.get( 'sessionId' ) ).toBe( 'manual-wordpress' );
				expect( query.get( 'siteId' ) ).toBe( hasDestination ? '123' : null );
				expect( window.location.assign ).not.toHaveBeenCalled();
			}
		);

		it( 'uses the entered WordPress.com site as the destination and asks for a new source', () => {
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
			vi.mocked( useSiteQuery ).mockReturnValue( {
				data: {
					ID: 456,
					slug: 'destination.example.com',
					jetpack: false,
					capabilities: { manage_options: true },
				},
				isLoading: false,
			} );
			const destinationSite = vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
				siteId: 123,
				siteSlug: 'previous.wordpress.com',
			} );
			const context = new URLSearchParams( {
				from: 'https://destination.example.com/path',
				platform: 'wordpress',
				manualPlatform: 'wordpress',
				host: 'automattic',
				isWpcom: 'true',
				action: 'migrate',
				how: 'difm',
				start: 'true',
				siteId: '123',
				siteSlug: 'previous.wordpress.com',
				ref: 'move-lp',
				sessionId: 'destination-correction',
				flags: 'migration/non-wordpress-source',
			} );
			const { result, rerender } = renderNavigation( [
				`/setup/site-migration/site-migration-check?${ context }`,
			] );
			act( () =>
				result.current.navigation.submit( {
					action: 'use-as-destination',
					from: context.get( 'from' ),
					platform: 'wordpress',
				} )
			);
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-identify' );
			const query = new URLSearchParams( result.current.location.search );
			expect( query.get( 'siteSlug' ) ).toBe( 'destination.example.com' );
			expect( query.get( 'siteId' ) ).toBe( '456' );
			expect( query.get( 'platform' ) ).toBe( '' );
			for ( const key of [ 'from', 'manualPlatform', 'host', 'isWpcom', 'action', 'start' ] ) {
				expect( query.get( key ) ).toBe( '' );
			}
			for ( const key of [ 'ref', 'sessionId', 'flags' ] ) {
				expect( query.get( key ) ).toBe( context.get( key ) );
			}
			destinationSite.mockReturnValue( {
				siteId: 456,
				siteSlug: 'destination.example.com',
				site: { ID: 456, URL: 'https://destination.example.com' },
			} );
			rerender();
			act( () =>
				result.current.navigation.submit( {
					action: 'continue',
					from: 'https://source.example.com',
					platform: 'wordpress',
					host: 'bluehost',
				} )
			);
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			const resultQuery = new URLSearchParams( result.current.location.search );
			expect( resultQuery.get( 'from' ) ).toBe( 'https://source.example.com' );
			expect( resultQuery.get( 'siteSlug' ) ).toBe( 'destination.example.com' );
			expect( resultQuery.get( 'isWpcom' ) ).toBe( 'false' );
			expect( window.location.assign ).not.toHaveBeenCalled();
			expect( goToCheckout ).not.toHaveBeenCalled();
			act( () => result.current.navigation.goBack() );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-identify' );
			expect( new URLSearchParams( result.current.location.search ).get( 'from' ) ).toBe( '' );
		} );

		it.each( [ 0, 2 ] )(
			'opens platforms before the destination and supports Back with %s sites',
			( siteCount ) => {
				vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
				vi.mocked( getCurrentUserSiteCount ).mockReturnValue( siteCount );
				const context = new URLSearchParams( {
					from: 'https://old.example.com',
					platform: 'wordpress',
					host: 'bluehost',
					isWpcom: 'false',
					action: 'migrate',
					how: 'difm',
					source: 'sites-dashboard',
					ref: 'new-site-popover',
					sessionId: 'platform-escape',
					flags: 'migration/non-wordpress-source',
				} );
				const { result } = renderNavigation( [
					`/setup/site-migration/site-migration-identify?${ context }`,
				] );
				act( () => result.current.navigation.submit( { action: 'skip_platform_identification' } ) );
				expect( result.current.location.pathname ).toBe( '/site-migration/importList' );
				const query = new URLSearchParams( result.current.location.search );
				expect( query.get( 'platform' ) ).toBe( '' );
				for ( const key of [ 'from', 'host', 'isWpcom', 'action' ] ) {
					expect( query.get( key ) ).toBe( '' );
				}
				for ( const key of [ 'source', 'ref', 'sessionId', 'flags' ] ) {
					expect( query.get( key ) ).toBe( context.get( key ) );
				}
				act( () => result.current.navigation.submit( { platform: 'squarespace', url: 'unused' } ) );
				expect( result.current.location.pathname ).toBe(
					siteCount ? '/site-migration/sitePicker' : '/site-migration/create-site'
				);
				const destinationQuery = new URLSearchParams( result.current.location.search );
				expect( destinationQuery.get( 'platform' ) ).toBe( 'squarespace' );
				for ( const key of [ 'source', 'ref', 'sessionId', 'flags' ] ) {
					expect( destinationQuery.get( key ) ).toBe( context.get( key ) );
				}
				act( () => result.current.navigation.goBack() );
				expect( result.current.location.pathname ).toBe( '/site-migration/importList' );
				act( () => result.current.navigation.goBack() );
				expect( result.current.location.pathname ).toBe(
					'/site-migration/site-migration-identify'
				);
				expect( window.location.assign ).not.toHaveBeenCalled();
			}
		);

		it( 'clears the destination through real Stepper navigation and restores it with Back', () => {
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
			const context = new URLSearchParams( {
				from: 'https://wordpress.org/',
				platform: 'wordpress',
				host: 'automattic',
				isWpcom: 'false',
				siteId: '123',
				siteSlug: 'destination.wordpress.com',
				source: 'sites-dashboard',
				ref: 'new-site-popover',
				sessionId: 'different-site',
				flags: 'migration/non-wordpress-source',
			} );
			const { result } = renderNavigation( [
				`/setup/site-migration/site-migration-check?${ context }`,
			] );
			act( () =>
				result.current.navigation.submit( {
					action: 'select-existing-site',
					from: context.get( 'from' ),
					platform: 'wordpress',
					host: 'automattic',
				} )
			);
			expect( result.current.location.pathname ).toBe( '/site-migration/sitePicker' );
			const pickerQuery = new URLSearchParams( result.current.location.search );
			expect( pickerQuery.get( 'siteId' ) ).toBe( '' );
			expect( pickerQuery.get( 'siteSlug' ) ).toBe( '' );
			for ( const key of [ 'from', 'platform', 'host', 'source', 'ref', 'sessionId', 'flags' ] ) {
				expect( pickerQuery.get( key ) ).toBe( context.get( key ) );
			}
			act( () => result.current.navigation.goBack() );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			expect( new URLSearchParams( result.current.location.search ).get( 'siteId' ) ).toBe( '123' );
			expect( new URLSearchParams( result.current.location.search ).get( 'siteSlug' ) ).toBe(
				'destination.wordpress.com'
			);
			expect( window.location.assign ).not.toHaveBeenCalled();
		} );

		it( 'returns through result, address and the entry page without keeping the picker', () => {
			vi.mocked( getCurrentUserSiteCount ).mockReturnValue( 2 );
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
			const browserBack = vi.spyOn( window.history, 'back' ).mockImplementation( () => {} );
			const search =
				'?source=sites-dashboard&ref=new-site-popover&sessionId=abc&flags=migration%2Fnon-wordpress-source';
			const addressPath = '/site-migration/site-migration-identify';
			const { result } = renderNavigation(
				[ '/setup/previous-page', `/setup${ addressPath }${ search }` ],
				1
			);
			const source = {
				from: 'https://wordpress.org/',
				platform: 'wordpress',
				host: 'automattic',
				isWpcom: false,
			};
			act( () => result.current.navigation.submit( { action: 'continue', ...source } ) );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_site_migration_hosting_detected',
				expect.objectContaining( { hosting_provider: 'automattic' } )
			);
			act( () =>
				result.current.navigation.submit( { action: 'select-existing-site', ...source } )
			);
			expect( result.current.location.pathname ).toBe( '/site-migration/sitePicker' );
			act( () =>
				result.current.navigation.submit( {
					action: 'select-site',
					site: { ID: 123, slug: 'destination.wordpress.com', plan: { features: { active: [] } } },
				} )
			);
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			expect( Object.fromEntries( new URLSearchParams( result.current.location.search ) ) ).toEqual(
				expect.objectContaining( {
					...source,
					isWpcom: 'false',
					siteSlug: 'destination.wordpress.com',
				} )
			);
			act( () => result.current.navigation.goBack() );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			expect( new URLSearchParams( result.current.location.search ).get( 'siteSlug' ) ).toBeFalsy();
			act( () => result.current.navigation.goBack() );
			expect( result.current.location.pathname ).toBe( addressPath );
			expect( result.current.location.search ).toBe( search );
			act( () => result.current.navigation.goBack() );
			expect( result.current.location.pathname ).toBe( '/previous-page' );
			expect( browserBack ).not.toHaveBeenCalled();
		} );

		it( 'leaves the picker out of history after choosing to create a site', () => {
			vi.mocked( getCurrentUserSiteCount ).mockReturnValue( 2 );
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
			const source = {
				from: 'https://wordpress.org/',
				platform: 'wordpress',
				host: 'automattic',
				isWpcom: false,
			};
			const { result } = renderNavigation(
				[
					'/setup/previous-page',
					`/setup/site-migration/site-migration-check?${ new URLSearchParams( {
						from: source.from,
						platform: source.platform,
						siteId: '123',
						siteSlug: 'destination.wordpress.com',
					} ) }`,
				],
				1
			);
			act( () =>
				result.current.navigation.submit( { action: 'select-existing-site', ...source } )
			);
			expect( result.current.location.pathname ).toBe( '/site-migration/sitePicker' );
			act( () => result.current.navigation.submit( { action: 'create-site' } ) );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			expect( new URLSearchParams( result.current.location.search ).get( 'siteSlug' ) ).toBeFalsy();
			act( () => result.current.navigation.goBack() );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			expect( new URLSearchParams( result.current.location.search ).get( 'siteSlug' ) ).toBe(
				'destination.wordpress.com'
			);
		} );

		it( 'returns a direct picker entry to the site checks when there is no history', () => {
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 1 );
			const search = '?from=https%3A%2F%2Fwordpress.org%2F&platform=wordpress&siteId=&siteSlug=';
			window.location.search = search;
			const { result } = renderNavigation( [ `/setup/site-migration/sitePicker${ search }` ] );
			act( () => result.current.navigation.goBack?.() );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-check' );
			expect( result.current.navigationType ).toBe( 'REPLACE' );
		} );

		it( 'keeps a static source the picker took toward an importer off the confirmation', () => {
			vi.spyOn( config, 'isEnabled' ).mockImplementation(
				( flag ) => flag === 'migration/non-wordpress-source'
			);
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 1 );
			const search = '?from=https%3A%2F%2Fexample.com%2F&platform=wix';
			window.location.search = search;
			const { result } = renderNavigation( [ `/setup/site-migration/sitePicker${ search }` ] );
			act( () => result.current.navigation.goBack?.() );
			expect( result.current.location.pathname ).not.toBe( '/site-migration/site-migration-check' );
		} );

		it( 'sends Back on a directly opened confirmation to address entry, not the page before', () => {
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 2 );
			const search = '?from=https%3A%2F%2Fwordpress.org%2F&platform=wordpress&start=true';
			window.location.search = search;
			const { result } = renderNavigation( [
				`/setup/site-migration/site-migration-check${ search }`,
			] );
			act( () => result.current.navigation.goBack?.() );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-identify' );
			expect( result.current.navigationType ).toBe( 'REPLACE' );
		} );

		it( 'goes back through history from a confirmation identify led to', () => {
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 3 );
			const search = '?from=https%3A%2F%2Fwordpress.org%2F&platform=wordpress&start=true';
			window.location.search = search;
			const { result } = renderNavigation(
				[
					`/setup/site-migration/site-migration-identify${ search }`,
					`/setup/site-migration/site-migration-check${ search }`,
				],
				1
			);
			act( () => result.current.navigation.goBack?.() );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-identify' );
			expect( result.current.navigationType ).toBe( 'POP' );
		} );

		it( 'replaces a direct result entry with address entry when there is no history', () => {
			vi.spyOn( window.history, 'length', 'get' ).mockReturnValue( 1 );
			const search = '?from=https%3A%2F%2Fwordpress.org%2F&platform=wordpress&sessionId=abc';
			window.location.search = search;
			const { result } = renderNavigation( [
				`/setup/site-migration/site-migration-check${ search }`,
			] );
			act( () => result.current.navigation.submit( { action: 'back' } ) );
			expect( result.current.location.pathname ).toBe( '/site-migration/site-migration-identify' );
			expect( new URLSearchParams( result.current.location.search ).get( 'sessionId' ) ).toBe(
				'abc'
			);
			expect( result.current.navigationType ).toBe( 'REPLACE' );
		} );
	} );

	afterEach( () => {
		// Restore the original implementation after each test
		vi.restoreAllMocks();
	} );

	describe( 'initialize', () => {
		afterEach( () => {
			Object.assign( window.location, { pathname: '/', search: '', hash: '' } );
		} );

		it.each( [ false, true ] )(
			'keeps the site checks and plans public until there’s a destination (static-site import: %s)',
			( staticSiteImport ) => {
				vi.spyOn( config, 'isEnabled' ).mockImplementation(
					( flag ) => staticSiteImport && flag === 'migration/non-wordpress-source'
				);
				const publicSlugs = () =>
					siteMigrationFlow
						.initialize()
						.filter( ( step ) => ! step.requiresLoggedInUser )
						.map( ( step ) => step.slug );

				expect( publicSlugs() ).toEqual( [
					STEPS.SITE_MIGRATION_IDENTIFY.slug,
					STEPS.SITE_MIGRATION_CHECK.slug,
					STEPS.UNIFIED_PLANS.slug,
				] );
				window.location.search = '?siteId=123&siteSlug=example.wordpress.com';
				expect( publicSlugs() ).toEqual( [ STEPS.SITE_MIGRATION_IDENTIFY.slug ] );
			}
		);

		describe( 'landing page site picker entry', () => {
			const landingPageSearch =
				'?from=https%3A%2F%2Fexample.com&ref=move-lp&start=true&platform=wordpress';
			let replaceState: MockInstance;

			beforeEach( () => {
				replaceState = vi.spyOn( window.history, 'replaceState' ).mockImplementation( () => {} );
			} );

			it( 'rewrites WordPress sources to identify in place, keeping the query', () => {
				Object.assign( window.location, {
					pathname: '/setup/site-migration/sitePicker',
					search: landingPageSearch,
				} );

				expect( siteMigrationFlow.initialize() ).not.toBe( false );
				expect( replaceState ).toHaveBeenCalledWith(
					null,
					'',
					`/setup/site-migration/site-migration-identify${ landingPageSearch }`
				);
				expect( window.location.replace ).not.toHaveBeenCalled();
			} );

			it.each( [
				[ 'it is not a landing page entry', landingPageSearch.replace( '&start=true', '' ) ],
				[ 'the source is not WordPress', landingPageSearch.replace( 'wordpress', 'blogger' ) ],
				[ 'the flow is already under way', `${ landingPageSearch }&sessionId=abc` ],
			] )( 'keeps the site picker when %s', ( _, search ) => {
				Object.assign( window.location, { pathname: '/setup/site-migration/sitePicker', search } );

				expect( siteMigrationFlow.initialize() ).not.toBe( false );
				expect( replaceState ).not.toHaveBeenCalled();
			} );
		} );

		it.each( [ '', '/', '/pt-br', '/pt-br/' ] )(
			'starts a removed instructions URL with suffix "%s" over at identify, preserving context',
			( suffix ) => {
				const replaceState = vi
					.spyOn( window.history, 'replaceState' )
					.mockImplementation( () => {} );
				const search = '?siteSlug=example.wordpress.com&siteId=123&ref=hosting-migration-overview';
				Object.assign( window.location, {
					pathname: `/setup/site-migration/site-migration-instructions${ suffix }`,
					search,
					hash: '#migration',
				} );

				expect( siteMigrationFlow.initialize() ).not.toBe( false );
				expect( replaceState ).toHaveBeenCalledWith(
					null,
					'',
					`/setup/site-migration/site-migration-identify${ suffix }${ search }#migration`
				);
				expect( window.location.replace ).not.toHaveBeenCalled();
			}
		);

		it.each(
			[
				'site-migration-how-to-migrate',
				'site-migration-upgrade-plan',
				'site-migration-import-or-migrate',
			].flatMap( ( step ) =>
				[ '', '/', '/pt-br', '/pt-br/' ].map( ( suffix ) => [ step, suffix ] )
			)
		)(
			'sends the removed %s step with suffix "%s" to identify, checking its source on arrival',
			( step, suffix ) => {
				const replaceState = vi
					.spyOn( window.history, 'replaceState' )
					.mockImplementation( () => {} );
				Object.assign( window.location, {
					pathname: `/setup/site-migration/${ step }${ suffix }`,
					search:
						'?siteSlug=example.wordpress.com&siteId=123&from=https%3A%2F%2Fsource.com&how=difm&action=migrate&ref=move-lp',
					hash: '#migration',
				} );

				expect( siteMigrationFlow.initialize() ).not.toBe( false );
				expect( replaceState ).toHaveBeenCalledWith(
					null,
					'',
					`/setup/site-migration/site-migration-identify${ suffix }?siteSlug=example.wordpress.com&siteId=123&from=https%3A%2F%2Fsource.com&ref=move-lp&start=true#migration`
				);
				expect( window.location.replace ).not.toHaveBeenCalled();
			}
		);

		it( 'sends a removed step without a source to the address form', () => {
			const replaceState = vi
				.spyOn( window.history, 'replaceState' )
				.mockImplementation( () => {} );
			Object.assign( window.location, {
				pathname: '/setup/site-migration/site-migration-upgrade-plan',
				search: '?siteSlug=example.wordpress.com&siteId=123&how=myself&action=import',
				hash: '',
			} );

			siteMigrationFlow.initialize();
			expect( replaceState ).toHaveBeenCalledWith(
				null,
				'',
				'/setup/site-migration/site-migration-identify?siteSlug=example.wordpress.com&siteId=123&action=import'
			);
		} );
	} );

	describe( 'isSignupFlow', () => {
		afterEach( () => {
			window.location.search = '';
		} );

		it( 'returns false when there is siteSlug on query params', () => {
			window.location.search = '?siteSlug=123';
			expect( siteMigrationFlow.isSignupFlow ).toBe( false );
		} );

		it( 'returns false when there is siteId on query params', () => {
			window.location.search = '?siteId=123';
			expect( siteMigrationFlow.isSignupFlow ).toBe( false );
		} );

		it( 'returns true when there is no siteSlug or siteId on query params', () => {
			window.location.search = '';
			expect( siteMigrationFlow.isSignupFlow ).toBe( true );
		} );
	} );

	describe( 'useAssertConditions', () => {
		it( 'redirects the user to the start page when the user is not a site admin', () => {
			const { runUseAssertionCondition } = renderFlow( siteMigrationFlow );
			( useIsSiteAdmin as Mock ).mockReturnValue( { isAdmin: false } );

			runUseAssertionCondition( {
				currentStep: STEPS.SITE_MIGRATION_IDENTIFY.slug,
			} );

			expect( window.location.assign ).toHaveBeenCalledWith( '/start' );
		} );

		it( 'renders the step successfully', () => {
			const { runUseAssertionCondition } = renderFlow( siteMigrationFlow );

			runUseAssertionCondition( {
				currentStep: STEPS.SITE_MIGRATION_IDENTIFY.slug,
			} );

			expect( getAssertionConditionResult() ).toEqual( { state: 'success' } );
		} );
	} );

	describe( 'navigation', () => {
		beforeEach( () => {
			nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/guides/trigger', {
					flow: 'site-migration',
					step: 'site-migration-identify',
				} )
				.reply( 200, { success: true } );
		} );

		describe( 'manual platform selection', () => {
			beforeEach( () => {
				vi.spyOn( config, 'isEnabled' ).mockReturnValue( false );
			} );

			it.each(
				[ '', 'https://example.com' ].flatMap( ( from ) =>
					[ false, true ].flatMap( ( hasDestination ) =>
						[ false, true ].map( ( staticSiteImport ) => ( {
							from,
							hasDestination,
							staticSiteImport,
						} ) )
					)
				)
			)(
				'returns WordPress selection to the address form (source: "$from", destination: $hasDestination, static import: $staticSiteImport)',
				( { from, hasDestination, staticSiteImport } ) => {
					vi.mocked( config.isEnabled ).mockImplementation(
						( flag ) => staticSiteImport && flag === 'migration/non-wordpress-source'
					);
					vi.mocked( getCurrentUserSiteCount ).mockReturnValue( 2 );
					const retained = {
						...( hasDestination ? { siteId: '123', siteSlug: 'destination.wordpress.com' } : {} ),
						from,
						sessionId: 'manual-selection',
						source: 'sites-dashboard',
						ref: 'new-site-popover',
						flags: 'migration/non-wordpress-source',
					};
					const stale = {
						platform: 'squarespace',
						host: 'bluehost',
						isWpcom: 'true',
						action: 'import',
						start: 'true',
					};
					const { result } = renderNavigation( [
						`/setup/site-migration/importList?${ new URLSearchParams( { ...retained, ...stale } ) }`,
					] );
					act( () =>
						result.current.navigation.submit( {
							platform: 'wordpress',
							url: 'https://unused.example.com',
						} )
					);
					expect( result.current.location.pathname ).toBe(
						'/site-migration/site-migration-identify'
					);
					const query = new URLSearchParams( result.current.location.search );
					for ( const [ key, value ] of Object.entries( retained ) ) {
						expect( query.get( key ) ).toBe( value );
					}
					expect( query.get( 'platform' ) ).toBe( '' );
					expect( query.get( 'manualPlatform' ) ).toBe( 'wordpress' );
					for ( const key of Object.keys( stale ).filter( ( key ) => key !== 'platform' ) ) {
						expect( query.get( key ) ).toBe( '' );
					}
					// A fresh render also covers reloading the form before Continue.
					const { result: props } = renderHookWithProvider(
						() => siteMigrationFlow.useStepsProps(),
						{
							wrapper: ( { children } ) => (
								<MemoryRouter initialEntries={ [ `/?${ query }` ] }>{ children }</MemoryRouter>
							),
						}
					);
					expect( props.current[ STEPS.SITE_MIGRATION_IDENTIFY.slug ].checkOnArrival ).toBe(
						false
					);
					expect( window.location.assign ).not.toHaveBeenCalled();
					expect( window.location.replace ).not.toHaveBeenCalled();
					expect( goToCheckout ).not.toHaveBeenCalled();
				}
			);

			it.each(
				[ 'wordpress', 'wix', 'squarespace', 'unknown' ].flatMap( ( platform ) =>
					[ false, true ].map( ( staticSiteImport ) => ( { platform, staticSiteImport } ) )
				)
			)(
				'uses detected $platform after Continue (static import: $staticSiteImport)',
				( { platform, staticSiteImport } ) => {
					vi.mocked( config.isEnabled ).mockImplementation(
						( flag ) => staticSiteImport && flag === 'migration/non-wordpress-source'
					);
					vi.mocked( getCurrentUserSiteCount ).mockReturnValue( 2 );
					const { result } = renderNavigation( [
						'/setup/site-migration/site-migration-identify',
					] );
					act( () =>
						result.current.navigation.submit( {
							action: 'continue',
							from: 'https://example.com',
							platform,
							staticSiteImportable: platform !== 'wordpress',
						} )
					);
					const destination = new URL(
						window.location.assign.mock.lastCall?.[ 0 ] ||
							`${ result.current.location.pathname }${ result.current.location.search }`,
						'https://example.com'
					);
					let expectedPath = '/site-migration/sitePicker';
					if ( staticSiteImport || platform === 'wordpress' ) {
						expectedPath = '/site-migration/site-migration-check';
					}
					expect( destination.pathname ).toBe( expectedPath );
					expect( destination.searchParams.get( 'platform' ) ).toBe( platform );
					expect( destination.searchParams.get( 'from' ) ).toBe( 'https://example.com' );
				}
			);

			it.each( [
				[ 'squarespace', '/setup/site-setup/importerSquarespace' ],
				[ 'ghost', 'https://destination.wordpress.com/wp-admin/admin.php' ],
			] )( 'opens the selected %s importer for a known destination', ( platform, path ) => {
				runNavigation( {
					from: STEPS.IMPORT_LIST,
					query: {
						from: '',
						platform: 'unknown',
						siteId: 123,
						siteSlug: 'destination.wordpress.com',
					},
					dependencies: { platform, url: 'https://untrusted.example.com' },
				} );
				expect( window.location.assign ).toMatchURL( { path } );
			} );

			it( 'keeps the selected platform through site creation and opens its importer', () => {
				const { result } = renderNavigation( [
					'/setup/site-migration/create-site?from=&platform=squarespace',
				] );
				act( () => result.current.navigation.submit( {} ) );
				expect( result.current.location.pathname ).toBe( '/site-migration/processing' );
				expect( new URLSearchParams( result.current.location.search ).get( 'platform' ) ).toBe(
					'squarespace'
				);
				act( () =>
					result.current.navigation.submit( {
						siteCreated: true,
						siteId: 123,
						siteSlug: 'destination.wordpress.com',
					} )
				);
				expect( window.location.replace ).toMatchURL( {
					path: '/setup/site-setup/importerSquarespace',
				} );
			} );

			it( 'checks a handed-over address once, then shows the form on return', () => {
				const state = vi.mocked( useFlowState )();
				let checked: boolean | undefined;
				vi.mocked( state.get ).mockImplementation( ( key ) =>
					key === 'migrationArrivalChecked' ? checked : undefined
				);
				const wrapper = ( { children }: { children: ReactNode } ) => (
					<MemoryRouter initialEntries={ [ '/?from=https://example.com&start=true' ] }>
						{ children }
					</MemoryRouter>
				);
				try {
					const { result: props, rerender } = renderHookWithProvider(
						() => siteMigrationFlow.useStepsProps(),
						{ wrapper }
					);
					expect( props.current[ STEPS.SITE_MIGRATION_IDENTIFY.slug ] ).toEqual( {
						destinationSiteUrls: [],
						renderV2: true,
						checkOnArrival: true,
					} );

					const setQueryData = vi.spyOn( QueryClient.prototype, 'setQueryData' );
					runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						dependencies: { action: 'skip_platform_identification' },
					} );
					const arrivalWrite = setQueryData.mock.calls.find(
						( [ key ] ) => key === state.queryKey
					);
					expect( arrivalWrite ).toBeDefined();
					const updater = arrivalWrite?.[ 1 ] as ( previous: object ) => object;
					expect( updater( { flow: { entryPoint: 'move-lp' } } ) ).toEqual( {
						flow: { entryPoint: 'move-lp' },
						migrationArrivalChecked: true,
					} );

					checked = true;
					rerender();
					expect( props.current[ STEPS.SITE_MIGRATION_IDENTIFY.slug ] ).toEqual( {
						destinationSiteUrls: [],
						renderV2: true,
						checkOnArrival: false,
					} );
				} finally {
					vi.mocked( state.get ).mockReset();
				}
			} );
		} );

		describe( 'SITE_CREATION_STEP', () => {
			it( 'redirects to PROCESSING', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_CREATION_STEP,
					query: {
						from: 'https://site-to-be-migrated.com',
						platform: 'wordpress',
						action: 'import',
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.PROCESSING,
					query: {
						from: 'https://site-to-be-migrated.com',
						platform: 'wordpress',
						action: 'import',
					},
				} );
			} );
		} );

		describe( 'PROCESSING', () => {
			it.each( [
				[ ProcessingResult.SUCCESS, 'site_not_created' ],
				[ ProcessingResult.NO_ACTION, 'processing_no_action' ],
				[ ProcessingResult.FAILURE, 'processing_failed' ],
			] )(
				'names the cause when processing ends with %s and no site',
				( processingResult, errorReason ) => {
					const destination = runNavigation( {
						from: STEPS.PROCESSING,
						dependencies: { siteCreated: false, processingResult },
					} );

					expect( destination ).toMatchDestination( { step: STEPS.ERROR, query: null } );
					expect( getFlowLocation().state ).toEqual( {
						message: 'Site not created',
						errorReason,
					} );
				}
			);

			it( 'checks a WordPress source on the new site, ignoring legacy assisted links', () => {
				const destination = runNavigation( {
					from: STEPS.PROCESSING,
					dependencies: {
						siteCreated: true,
						siteId: 123,
						siteSlug: 'example.wordpress.com',
					},
					query: {
						from: 'https://site-to-be-migrated.com',
						platform: 'wordpress',
						how: 'difm',
						action: 'migrate',
						importIssue: 'refused',
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_CHECK,
					query: {
						siteId: 123,
						siteSlug: 'example.wordpress.com',
						from: 'https://site-to-be-migrated.com',
						// A new destination drops an earlier import's problem.
						importIssue: '',
					},
				} );
			} );

			it( 'redirects to the import flow if there is no from query parameter', () => {
				runNavigation( {
					from: STEPS.PROCESSING,
					dependencies: {
						siteCreated: true,
						siteId: 123,
						siteSlug: 'example.wordpress.com',
					},
				} );

				expect( window.location.replace ).toMatchURL( {
					path: '/setup/site-setup/importList',
					query: {
						siteId: 123,
						siteSlug: 'example.wordpress.com',
						origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
						backToFlow: '/site-migration/site-migration-identify',
					},
				} );
			} );

			it( 'redirects to the proper importer when the platform is importable', () => {
				runNavigation( {
					from: STEPS.PROCESSING,
					dependencies: {
						siteCreated: true,
						siteId: 123,
						siteSlug: 'example.wordpress.com',
					},
					query: {
						platform: 'medium',
						from: 'https://example-to-be-migrated.com',
						sessionId: '123',
						siteId: 123,
					},
				} );

				expect( window.location.replace ).toMatchURL( {
					path: '/setup/site-setup/importerMedium',
					query: {
						from: 'https://example-to-be-migrated.com',
						siteSlug: 'example.wordpress.com',
						sessionId: '123',
					},
				} );
			} );

			it( 'records signup complete when the site is created', () => {
				const recordSignupComplete = vi.fn();
				vi.mocked( useRecordSignupComplete ).mockReturnValue( recordSignupComplete );

				runNavigation( {
					from: STEPS.PROCESSING,
					dependencies: { siteId: 123, siteCreated: true },
				} );

				expect( recordSignupComplete ).toHaveBeenCalledWith( { siteId: 123 } );
			} );
		} );

		describe( 'Reprint address routes', () => {
			it( 'passes the destination’s selected, current and default addresses to source validation', () => {
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					siteId: 456,
					siteSlug: 'selected.example.com',
					site: {
						URL: 'https://current.example.com',
						options: { unmapped_url: 'https://default.wpcomstaging.com' },
					},
				} );
				const { result } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: MemoryRouter,
				} );
				expect( result.current[ STEPS.SITE_MIGRATION_IDENTIFY.slug ].destinationSiteUrls ).toEqual(
					[
						'selected.example.com',
						'https://current.example.com',
						'https://default.wpcomstaging.com',
					]
				);
			} );

			it( 'offers no Skip while preview sites are off', () => {
				vi.spyOn( config, 'isEnabled' ).mockReturnValue( false );
				const { result } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: MemoryRouter,
				} );
				expect( result.current[ STEPS.UNIFIED_PLANS.slug ].skippable ).toBe( false );
			} );

			it( 'stops offering the preview once one couldn’t be created, even after the notice goes', () => {
				vi.mocked( getNotices ).mockReturnValue( [
					{ noticeId: 'site-migration-preview-unavailable' },
				] as ReturnType< typeof getNotices > );
				const { result, rerender } = renderHookWithProvider(
					() => siteMigrationFlow.useStepsProps(),
					{ wrapper: MemoryRouter }
				);
				expect( result.current[ STEPS.UNIFIED_PLANS.slug ].skippable ).toBe( false );

				vi.mocked( getNotices ).mockReturnValue( [] );
				rerender();
				expect( result.current[ STEPS.UNIFIED_PLANS.slug ].skippable ).toBe( false );
			} );

			it.each( [
				[ 'no destination', undefined ],
				[ 'a free destination', { is_free: true } ],
				[ 'a paid destination', { is_free: false } ],
			] )( 'offers to skip plans for a preview site, with %s', ( _, plan ) => {
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					siteId: plan ? 456 : 0,
					siteSlug: plan ? 'selected.example.com' : '',
					site: plan ? { URL: 'https://selected.example.com', plan } : undefined,
				} );
				const { result } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: MemoryRouter,
				} );
				expect( result.current[ STEPS.UNIFIED_PLANS.slug ] ).toEqual(
					expect.objectContaining( { skippable: true, skipLabel: 'Preview my site for free' } )
				);
			} );

			const renderPlansProps = ( query: string ) =>
				renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: ( { children } ) => (
						<MemoryRouter
							initialEntries={ [
								`/setup/site-migration/plans?from=https://example.com${ query }`,
							] }
						>
							{ children }
						</MemoryRouter>
					),
				} ).result.current[ STEPS.UNIFIED_PLANS.slug ];

			it( 'offers the preview as a link before checkout', () => {
				expect( renderPlansProps( '' ).skipPromo ).toBeUndefined();
			} );

			it( 'offers the preview as a banner once back from checkout', () => {
				expect( renderPlansProps( '&checkoutExit=1' ).skipPromo ).toBe(
					'Not ready to choose a plan? Preview your site for free'
				);
			} );

			it.each( [
				[ 'a WordPress.com source', '&isWpcom=true', true ],
				[ 'a self-hosted source', '', false ],
			] )( 'tells the site checks whether it has %s', ( _, isWpcom, expected ) => {
				const { result } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: ( { children } ) => (
						<MemoryRouter
							initialEntries={ [
								`/setup/site-migration/site-migration-check?from=https://example.com&platform=wordpress${ isWpcom }`,
							] }
						>
							{ children }
						</MemoryRouter>
					),
				} );
				expect( result.current[ STEPS.SITE_MIGRATION_CHECK.slug ].isWPcomSource ).toBe( expected );
			} );

			it.each( [
				[ 'Simple', {}, false, true ],
				[ 'Atomic', { jetpack: true, options: { is_wpcom_atomic: true } }, false, true ],
				[ 'Atomic flag', { jetpack: true, is_wpcom_atomic: true }, false, true ],
				[ 'loading', null, true, false ],
				[ 'failed lookup', null, false, false ],
				[ 'deleted', { is_deleted: true }, false, false ],
				[ 'staging', { is_wpcom_staging_site: true }, false, false ],
				[ 'no management access', { capabilities: { manage_options: false } }, false, false ],
				[ 'unknown access', { capabilities: undefined }, false, false ],
				[ 'external Jetpack', { jetpack: true }, false, false ],
			] )(
				'validates destination eligibility before offering or accepting the option: %s',
				( _name, overrides, isLoading, canUseAsDestination ) => {
					vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( { siteId: 0, siteSlug: '' } );
					const site =
						overrides === null
							? null
							: {
									ID: 456,
									slug: 'destination.example.com',
									jetpack: false,
									capabilities: { manage_options: true },
									...overrides,
								};
					vi.mocked( useSiteQuery ).mockReturnValue( { data: site, isLoading } );
					const navigate = vi.fn();
					const { result } = renderHookWithProvider(
						() => ( {
							props: siteMigrationFlow.useStepsProps()[ STEPS.SITE_MIGRATION_CHECK.slug ],
							navigation: siteMigrationFlow.useStepNavigation(
								STEPS.SITE_MIGRATION_CHECK.slug,
								navigate
							),
						} ),
						{
							wrapper: ( { children } ) => (
								<MemoryRouter
									initialEntries={ [
										'/setup/site-migration/site-migration-check?from=https://destination.example.com&platform=wordpress&isWpcom=true',
									] }
								>
									{ children }
								</MemoryRouter>
							),
						}
					);
					expect( result.current.props.canUseAsDestination ).toBe( canUseAsDestination );
					act( () =>
						result.current.navigation.submit( {
							slug: STEPS.SITE_MIGRATION_CHECK.slug,
							providedDependencies: {
								action: 'use-as-destination',
								from: 'https://destination.example.com',
								platform: 'wordpress',
							},
						} )
					);
					expect( navigate ).toHaveBeenCalledTimes( canUseAsDestination ? 1 : 0 );
				}
			);

			it( 'initializes the source plan and marketplace purchases before opening the copy flow', async () => {
				const source = {
					ID: 456,
					site_owner: 789,
					URL: 'https://source.wordpress.com',
					plan: { product_slug: 'business-bundle' },
					options: { is_wpcom_atomic: true },
				};
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					siteId: 123,
					siteSlug: 'destination.wordpress.com',
					site: { plan: { product_slug: 'value_bundle' } },
				} );
				vi.mocked( useSiteQuery ).mockReturnValue( { data: source, isLoading: false } );
				vi.mocked( getCurrentUserId ).mockReturnValue( source.site_owner );
				vi.mocked( useSiteCopy ).mockImplementation(
					(
						await vi.importActual< typeof import( 'calypso/landing/stepper/hooks/use-site-copy' ) >(
							'calypso/landing/stepper/hooks/use-site-copy'
						)
					).useSiteCopy
				);
				dispatch( SITE_STORE ).receiveSite( source.ID, source );
				dispatch( SITE_STORE ).finishResolution( 'getSite', [ source.ID ] );
				nock( 'https://public-api.wordpress.com' )
					.persist()
					.get( '/rest/v1.1/sites/456/features' )
					.reply( 200, { active: [ 'copy-site' ] } );
				nock( 'https://public-api.wordpress.com' )
					.get( '/rest/v1.2/upgrades' )
					.reply( 200, [
						{ blog_id: 456, product_type: 'marketplace_plugin', product_slug: 'source-plugin' },
						{ blog_id: 456, product_type: 'marketplace_theme', product_slug: 'source-theme' },
						{ blog_id: 123, product_type: 'marketplace_plugin', product_slug: 'other-site-plugin' },
						{ blog_id: 456, product_type: 'plan', product_slug: 'business-bundle' },
					] );
				let cartAtRedirect;
				vi.mocked( window.location.assign ).mockImplementationOnce( () => {
					cartAtRedirect = {
						plan: select( ONBOARD_STORE ).getPlanCartItem(),
						products: select( ONBOARD_STORE ).getProductCartItems(),
					};
				} );
				const { result } = renderHookWithProvider(
					() => {
						siteMigrationFlow.useSideEffect();
						return {
							props: siteMigrationFlow.useStepsProps(),
							navigation: siteMigrationFlow.useStepNavigation(
								STEPS.SITE_MIGRATION_CHECK.slug,
								vi.fn()
							),
						};
					},
					{
						wrapper: ( { children } ) => (
							<MemoryRouter
								initialEntries={ [
									'/setup/site-migration/site-migration-check?from=https://source.wordpress.com&platform=wordpress&isWpcom=true&siteSlug=destination.wordpress.com&siteId=123',
								] }
							>
								{ children }
							</MemoryRouter>
						),
					}
				);
				await waitFor( () =>
					expect(
						result.current.props[ STEPS.SITE_MIGRATION_CHECK.slug ].copySiteEligibility
					).toBe( 'eligible' )
				);
				act( () =>
					result.current.navigation.submit( {
						slug: STEPS.SITE_MIGRATION_CHECK.slug,
						providedDependencies: { action: 'copy-site', from: source.URL, platform: 'wordpress' },
					} )
				);
				expect( cartAtRedirect ).toEqual( {
					plan: { product_slug: 'business-bundle' },
					products: [ { product_slug: 'source-plugin' }, { product_slug: 'source-theme' } ],
				} );
				expect( window.location.assign ).toMatchURL( {
					path: '/setup/copy-site',
					query: { sourceSlug: 'source.wordpress.com' },
				} );
			} );

			it.each( [
				[ true, false, false, 'eligible' ],
				[ false, false, false, 'ineligible' ],
				[ true, true, false, 'loading' ],
				[ true, false, true, 'loading' ],
				[ false, true, false, 'loading' ],
				[ false, false, true, 'loading' ],
			] )(
				'checks copy eligibility on the source: eligible=%s, loading=%s, fetching=%s',
				( eligible, isLoading, isFetching, expected ) => {
					const source = { ID: 456, site_owner: 789 };
					vi.mocked( useSiteQuery ).mockReturnValue( { data: source, isLoading } );
					vi.mocked( useSiteCopy ).mockReturnValue( {
						shouldShowSiteCopyItem: eligible,
						isFetching,
					} );
					const { result } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
						wrapper: ( { children } ) => (
							<MemoryRouter
								initialEntries={ [
									'/setup/site-migration/site-migration-check?from=https://cotrim.dev/path&platform=wordpress&isWpcom=true&siteSlug=destination.wordpress.com',
								] }
							>
								{ children }
							</MemoryRouter>
						),
					} );
					expect( useSiteQuery ).toHaveBeenLastCalledWith( 'cotrim.dev', { enabled: true } );
					expect( useSiteCopy ).toHaveBeenLastCalledWith( source, { enabled: true } );
					expect( result.current[ STEPS.SITE_MIGRATION_CHECK.slug ].copySiteEligibility ).toBe(
						expected
					);
				}
			);

			it.each( [
				[ 'copy-site', '/setup/copy-site', { sourceSlug: 'cotrim.dev' } ],
				[ 'transfer-domain', '/setup/domain-transfer/intro', { new: 'cotrim.dev' } ],
				[ 'get-access', 'https://wordpress.com/support/account-recovery/', {} ],
			] )( 'opens the existing destination for %s', ( action, path, query ) => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_CHECK,
					query: {
						from: 'https://cotrim.dev/path',
						platform: 'wordpress',
						isWpcom: 'true',
						siteSlug: 'destination.wordpress.com',
						siteId: 123,
					},
					dependencies: { action, from: 'https://cotrim.dev/path', platform: 'wordpress' },
				} );
				expect( window.location.assign ).toMatchURL( { path, query } );
				expect( goToCheckout ).not.toHaveBeenCalled();
			} );

			it.each( [ 'squarespace' ] )(
				'opens the existing %s path after manual selection for a supplied destination',
				( platform ) => {
					const result = runNavigation( {
						from: STEPS.IMPORT_LIST,
						dependencies: { platform },
						query: {
							from: 'https://unreachable.example.com',
							action: 'import',
							siteId: 123,
							siteSlug: 'destination.wordpress.com',
						},
					} );
					const destination = new URL(
						window.location.assign.mock.lastCall?.[ 0 ] || `/${ result.step }?${ result.query }`,
						'https://example.com'
					);
					expect( destination.pathname ).toBe(
						platform === 'wordpress'
							? '/site-migration-how-to-migrate'
							: '/setup/site-setup/importerSquarespace'
					);
					expect( destination.searchParams.get( 'siteSlug' ) ).toBe( 'destination.wordpress.com' );
					expect( destination.searchParams.get( 'from' ) ).toBe(
						'https://unreachable.example.com'
					);
					expect( goToCheckout ).not.toHaveBeenCalled();
				}
			);
			it.each( [ 'wordpress', 'unknown', 'squarespace' ] )(
				'routes a detected %s source',
				( platform ) => {
					vi.mocked( getCurrentUserSiteCount ).mockReturnValue( 2 );
					const source = {
						from: 'https://example.com',
						platform,
						isWpcom: platform === 'wordpress',
					};
					const destination = runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						dependencies: { action: 'continue', ...source },
					} );
					expect( destination ).toMatchDestination( {
						step: platform === 'wordpress' ? STEPS.SITE_MIGRATION_CHECK : STEPS.PICK_SITE,
						query: platform === 'wordpress' ? { ...source, isWpcom: 'true' } : undefined,
					} );
				}
			);

			it( 'clears stale hosting and WordPress.com detection when checking an edited source', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_IDENTIFY,
					dependencies: {
						action: 'continue',
						from: 'https://new.example.com',
						platform: 'wordpress',
					},
					query: { from: 'https://old.example.com', host: 'bluehost', isWpcom: 'true' },
				} );
				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_CHECK,
					query: {
						from: 'https://new.example.com',
						platform: 'wordpress',
						host: '',
						isWpcom: 'false',
					},
				} );
			} );

			it( 'rejects continuing a WordPress.com source from the result', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_CHECK,
					dependencies: { action: 'continue', from: 'https://example.com', platform: 'wordpress' },
					query: { from: 'https://example.com', platform: 'wordpress', isWpcom: 'true' },
				} );
				expect( destination ).toMatchDestination( { step: STEPS.SITE_MIGRATION_IDENTIFY } );
			} );
		} );

		//TODO: Move it to the top be the first test group to follow the order of the flow
		describe( 'SITE_MIGRATION_IDENTIFY', () => {
			beforeEach( () => {
				vi.clearAllMocks();
			} );

			it( 'runs a legacy assisted (how=difm) link like any other from the site checks', () => {
				const source = { from: 'https://example-to-be-migrated.com', platform: 'wordpress' };
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_CHECK,
					query: { ...source, how: 'difm' },
					dependencies: { action: 'continue', ...source },
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.UNIFIED_PLANS,
					query: { from: source.from },
				} );
			} );

			it.each( [ 'wordpress', 'wix' ] )(
				'drops an import problem for another address (%s)',
				( platform ) => {
					vi.spyOn( config, 'isEnabled' ).mockImplementation(
						( flag ) => flag === 'migration/non-wordpress-source'
					);
					const from = 'https://other-source.example.com';
					const destination = runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						query: { importIssue: 'refused' },
						dependencies: { action: 'continue', from, platform, staticSiteImportable: true },
					} );
					expect( destination ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_CHECK,
						query: { from, platform, importIssue: '', preview: '' },
					} );
				}
			);

			describe( 'signed out', () => {
				it( 'defers the destination to PICK_SITE, as the account’s sites are unknown', () => {
					vi.mocked( isUserLoggedIn ).mockReturnValue( false );
					vi.mocked( getCurrentUserSiteCount ).mockReturnValue( null );
					const source = {
						from: 'https://example-to-be-migrated.com',
						platform: 'squarespace',
						host: 'bluehost',
					};

					const destination = runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						dependencies: { action: 'continue', ...source },
					} );

					expect( destination ).toMatchDestination( {
						step: STEPS.PICK_SITE,
						query: source,
					} );
				} );
			} );

			it( 'redirects to site-setup>IMPORT_LIST when there is a destination site (siteSlug/siteId) and platform is not wordpress', async () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_IDENTIFY,
					dependencies: {
						platform: 'non-wordpress-site',
						from: 'https://example-to-be-migrated.com',
					},
					query: {
						siteId: 123,
						siteSlug: 'example.wordpress.com',
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/setup/site-setup/importList',
					query: {
						siteId: 123,
						siteSlug: 'example.wordpress.com',
						from: 'https://example-to-be-migrated.com',
					},
				} );
			} );

			it( 'redirects to the importer when the platform is importable', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_IDENTIFY,
					dependencies: {
						platform: 'squarespace',
						from: 'https://site-to-be-migrated.com',
					},
					query: {
						siteId: 123,
						siteSlug: 'example.wordpress.com',
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/setup/site-setup/importerSquarespace',
					query: { from: 'https://site-to-be-migrated.com' },
				} );
			} );

			describe( 'with static-site import enabled', () => {
				beforeEach( () => {
					vi.spyOn( config, 'isEnabled' ).mockImplementation(
						( flag ) => flag === 'migration/non-wordpress-source'
					);
				} );

				it.each( [ 'wix', 'squarespace', 'medium', 'substack' ] )(
					'confirms an importable %s source first',
					async ( platform ) => {
						const destination = runNavigation( {
							from: STEPS.SITE_MIGRATION_IDENTIFY,
							dependencies: {
								action: 'continue',
								platform,
								from: 'https://site-to-be-migrated.com',
								staticSiteImportable: true,
							},
						} );

						await waitFor( () => {
							expect( destination ).toMatchDestination( {
								step: STEPS.SITE_MIGRATION_CHECK,
								query: { from: 'https://site-to-be-migrated.com', platform },
							} );
						} );
						expect( window.location.assign ).not.toHaveBeenCalled();
					}
				);

				const staticSource = { from: 'https://site-to-be-migrated.com', platform: 'wix' };

				it( 'takes a confirmed static source without a destination to plans', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						dependencies: { action: 'continue', ...staticSource },
						query: staticSource,
					} );

					expect( result ).toMatchDestination( {
						step: STEPS.UNIFIED_PLANS,
						query: { from: staticSource.from, importIssue: '' },
					} );
					expect( window.location.assign ).not.toHaveBeenCalled();
					expect( storedMoveIntent() ).toBeNull();
				} );

				it.each( [
					[ 'skips plans for a destination on any paid plan', false, STEPS.SITE_MIGRATION_PREPARE ],
					[ 'asks a free destination for a plan first', true, STEPS.UNIFIED_PLANS ],
				] )( '%s', ( _, isFree, step ) => {
					const destination = { siteId: 123, siteSlug: 'example.wordpress.com' };
					vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
						...destination,
						site: { plan: { is_free: isFree, features: { active: [] } } },
					} );
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						dependencies: { action: 'continue', ...staticSource },
						query: { ...staticSource, ...destination },
					} );

					expect( result ).toMatchDestination( { step, query: { from: staticSource.from } } );
					expect( storedMoveIntent() ).toEqual(
						isFree ? null : { flow: 'site-migration', from: staticSource.from, destination: 123 }
					);
				} );

				it( 'offers the standard plans, without Free or Enterprise', () => {
					const { result } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
						wrapper: ( { children } ) => (
							<MemoryRouter
								initialEntries={ [
									`/setup/site-migration/plans?from=${ staticSource.from }&platform=wix`,
								] }
							>
								{ children }
							</MemoryRouter>
						),
					} );
					const plans = result.current[ STEPS.UNIFIED_PLANS.slug ];
					expect( plans ).toEqual(
						expect.objectContaining( {
							intent: 'plans-default-wpcom',
							hideFreePlan: true,
							hideEnterprisePlan: true,
						} )
					);
					expect( plans ).not.toHaveProperty( 'highlightLabelOverrides' );
				} );

				it( 'tries a preview’s import again on a new preview', () => {
					vi.spyOn( config, 'isEnabled' ).mockReturnValue( true );
					const query = { ...staticSource, siteId: '', importIssue: 'unavailable', preview: '1' };
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						dependencies: { action: 'continue', ...staticSource },
						query,
					} );

					expect( result ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_PREPARE,
						query: {
							from: staticSource.from,
							siteId: '',
							siteSlug: '',
							preview: '1',
							importIssue: '',
						},
					} );
					expect( storedMoveIntent() ).toEqual( {
						flow: 'site-migration',
						from: staticSource.from,
						destination: 'preview',
					} );
				} );

				it( 'keeps a signed-out visitor’s language through checkout', () => {
					vi.mocked( useLocale ).mockReturnValue( 'es' );
					runNavigation( {
						from: STEPS.UNIFIED_PLANS,
						query: staticSource,
						dependencies: { cartItems: [ { product_slug: PLAN_PERSONAL } ] },
					} );
					const checkout = vi.mocked( goToUnifiedCheckout ).mock.calls[ 0 ][ 0 ];
					expect( new URL( checkout.destination, 'https://example.com' ).pathname ).toBe(
						'/setup/site-migration/site-migration-prepare/es'
					);
					expect( new URL( checkout.cancelDestination, 'https://example.com' ).pathname ).toBe(
						'/setup/site-migration/plans/es'
					);
				} );

				it( 'buys a plan for a static source, then imports it in the prepare step', () => {
					runNavigation( {
						from: STEPS.UNIFIED_PLANS,
						query: staticSource,
						dependencies: { cartItems: [ { product_slug: PLAN_PERSONAL } ] },
					} );
					const checkout = vi.mocked( goToUnifiedCheckout ).mock.calls[ 0 ][ 0 ];
					const returnUrl = new URL( checkout.destination, 'https://example.com' );
					expect( returnUrl.pathname ).toBe( '/setup/site-migration/site-migration-prepare' );
					expect( returnUrl.searchParams.get( 'platform' ) ).toBe( 'wix' );
					expect( storedMoveIntent() ).toEqual( {
						flow: 'site-migration',
						from: staticSource.from,
						destination: 'new',
					} );
				} );

				it( 'routes a source a link handed over to the confirmation', async () => {
					const destination = runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						dependencies: {
							action: 'continue',
							identifiedBy: 'link',
							platform: 'wix',
							from: 'https://site-to-be-migrated.com/',
							staticSiteImportable: true,
						},
						query: { from: 'https://site-to-be-migrated.com/' },
					} );

					await waitFor( () => {
						expect( destination ).toMatchDestination( {
							step: STEPS.SITE_MIGRATION_CHECK,
							query: { from: 'https://site-to-be-migrated.com/', platform: 'wix' },
						} );
					} );
				} );

				it.each( [
					[
						'a WordPress source',
						{ platform: 'wordpress' },
						{ platform: 'wordpress', isWpcom: 'false' },
					],
					[
						'a WordPress.com source',
						{ platform: 'wordpress', isWpcom: true },
						{ isWpcom: 'true' },
					],
				] )( 'routes %s a link handed over to the confirmation', async ( _, found, query ) => {
					const destination = runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						dependencies: {
							action: 'continue',
							identifiedBy: 'link',
							from: 'https://site-to-be-migrated.com/',
							host: 'bluehost',
							...found,
						},
						query: { from: 'https://site-to-be-migrated.com/' },
					} );

					await waitFor( () => {
						expect( destination ).toMatchDestination( {
							step: STEPS.SITE_MIGRATION_CHECK,
							query: { from: 'https://site-to-be-migrated.com/', host: 'bluehost', ...query },
						} );
					} );
				} );

				it( 'keeps the address step behind a handed-over source, so Back returns to it', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						dependencies: {
							action: 'continue',
							identifiedBy: 'link',
							platform: 'medium',
							from: 'https://site-to-be-migrated.com',
						},
						query: {
							from: 'https://site-to-be-migrated.com',
							siteId: 123,
							siteSlug: 'example.wordpress.com',
						},
					} );

					expect( window.location.assign ).toMatchURL( {
						path: '/setup/site-setup/importerMedium',
						query: { from: 'https://site-to-be-migrated.com' },
					} );
					expect( window.location.replace ).not.toHaveBeenCalled();
				} );

				it( 'sends an address without a platform to the address step to look up', async () => {
					const state = vi.mocked( useFlowState )();
					const setQueryData = vi.spyOn( QueryClient.prototype, 'setQueryData' );
					const destination = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						dependencies: { action: 'identify', from: 'https://site-to-be-migrated.com/' },
						query: { from: 'https://site-to-be-migrated.com/' },
					} );

					await waitFor( () => {
						expect( destination ).toMatchDestination( {
							step: STEPS.SITE_MIGRATION_IDENTIFY,
							query: { from: 'https://site-to-be-migrated.com/', start: 'true' },
						} );
					} );
					// Identify checks the address again on arrival, even after an earlier arrival check.
					const arrivalWrite = setQueryData.mock.calls.find(
						( [ key ] ) => key === state.queryKey
					);
					const updater = arrivalWrite?.[ 1 ] as ( previous: object ) => object;
					expect( updater( { migrationArrivalChecked: true } ) ).toEqual( {
						migrationArrivalChecked: false,
					} );
				} );

				it.each( [
					[ 'wix', 'importerWix' ],
					[ 'medium', 'importerMedium' ],
				] )(
					'keeps %s sources the analyzer cannot import on their importer',
					( platform, importerStep ) => {
						runNavigation( {
							from: STEPS.SITE_MIGRATION_IDENTIFY,
							dependencies: {
								action: 'continue',
								platform,
								from: 'https://site-to-be-migrated.com',
							},
							query: { siteId: 123, siteSlug: 'example.wordpress.com' },
						} );

						expect( window.location.assign ).toMatchURL( {
							path: `/setup/site-setup/${ importerStep }`,
							query: { from: 'https://site-to-be-migrated.com' },
						} );
					}
				);

				it( 'keeps WordPress sources in this flow', async () => {
					const destination = runNavigation( {
						from: STEPS.SITE_MIGRATION_IDENTIFY,
						dependencies: {
							action: 'continue',
							platform: 'wordpress',
							from: 'https://site-to-be-migrated.com',
						},
					} );

					await waitFor( () => {
						expect( destination ).toMatchDestination( {
							step: STEPS.SITE_MIGRATION_CHECK,
							query: { from: 'https://site-to-be-migrated.com' },
						} );
					} );
				} );
			} );
		} );

		describe( 'plans and existing destination navigation', () => {
			const context = {
				from: 'https://source.example.com',
				platform: 'wordpress',
				host: 'bluehost',
				ref: 'new-site-popover',
				source: 'sites-dashboard',
				flags: 'migration/non-wordpress-source',
			};
			let queryClient: QueryClient;
			beforeEach( () => {
				vi.spyOn( config, 'isEnabled' ).mockReturnValue( false );
				queryClient = new QueryClient();
				vi.mocked( useQueryClient ).mockReturnValue( queryClient );
				vi.mocked( useFlowState().get ).mockImplementation(
					( key ) => queryClient.getQueryData( useFlowState().queryKey )?.[ key ]
				);

				vi.mocked( goToCheckout ).mockClear();
			} );

			it.each( [
				[ {}, true ],
				[ { platform: 'squarespace' }, false ],
				[ { from: '' }, false ],
				[ { isWpcom: 'true' }, false ],
				[ { action: 'import' }, false ],
				[ { how: 'difm' }, true ],
			] )( 'skips picker confirmation only for WordPress DIY: %j', ( overrides, expected ) => {
				const query = new URLSearchParams( { ...context, ...overrides } );
				const { result } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: ( { children } ) => (
						<MemoryRouter initialEntries={ [ `/setup/site-migration/sitePicker?${ query }` ] }>
							{ children }
						</MemoryRouter>
					),
				} );
				expect( result.current.sitePicker.skipConfirmation ).toBe( expected );
			} );

			it.each( [ null, { features: { active: [] }, product_name_short: 'Free' } ] )(
				'waits for plan data or opens plans for an ineligible supplied destination: %j',
				( plan ) => {
					vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
						siteId: 123,
						siteSlug: 'example.wordpress.com',
						site: plan ? { plan } : null,
					} );
					const { result: props } = renderHookWithProvider(
						() => siteMigrationFlow.useStepsProps(),
						{
							wrapper: MemoryRouter,
						}
					);
					expect( props.current[ STEPS.SITE_MIGRATION_CHECK.slug ] ).toEqual( {
						isWPcomSource: false,
						copySiteEligibility: 'ineligible',
						canUseAsDestination: false,
						destinationSiteSlug: 'example.wordpress.com',
						destinationSiteUrls: [ 'example.wordpress.com' ],
						needsUpgrade: !! plan,
						isLoadingDestination: ! plan,
						destinationFailed: false,
						onRetryDestination: expect.any( Function ),
						canPickDestination: expect.any( Boolean ),
					} );
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						query: { ...context, siteId: 123, siteSlug: 'example.wordpress.com' },
						dependencies: { ...context, action: 'continue' },
					} );
					expect( result ).toMatchDestination( {
						step: plan ? STEPS.UNIFIED_PLANS : STEPS.SITE_MIGRATION_CHECK,
					} );
					expect( window.location.assign ).not.toHaveBeenCalled();
					expect( goToCheckout ).not.toHaveBeenCalled();
				}
			);

			it( 'sends a new site to unified checkout, which returns to the prepare step', () => {
				vi.mocked( isUserLoggedIn ).mockReturnValue( false );
				runNavigation( {
					from: STEPS.UNIFIED_PLANS,
					query: { ...context, siteId: '', siteSlug: '' },
					dependencies: {
						stepName: 'plans',
						cartItems: [ { product_slug: PLAN_BUSINESS_MONTHLY } ],
					},
				} );
				expect( goToCheckout ).not.toHaveBeenCalled();
				expect( goToUnifiedCheckout ).toHaveBeenCalledTimes( 1 );
				const checkout = vi.mocked( goToUnifiedCheckout ).mock.calls[ 0 ][ 0 ];
				expect( checkout ).toEqual(
					expect.objectContaining( {
						flowName: 'site-migration',
						plan: PLAN_BUSINESS_MONTHLY,
						userIsLoggedIn: false,
						siteIntent: 'site-migration',
					} )
				);
				expect( checkout.destination ).toMatch( /&siteId=:siteId$/ );
				const returnUrl = new URL( checkout.destination, 'https://example.com' );
				expect( returnUrl.pathname ).toBe( '/setup/site-migration/site-migration-prepare' );
				expect( returnUrl.searchParams.get( 'from' ) ).toBe( context.from );
				expect( storedMoveIntent() ).toEqual( {
					flow: 'site-migration',
					from: context.from,
					destination: 'new',
				} );
				expect( returnUrl.searchParams.getAll( 'siteId' ) ).toEqual( [ ':siteId' ] );
				const cancelUrl = new URL( checkout.cancelDestination, 'https://example.com' );
				expect( cancelUrl.pathname ).toBe( '/setup/site-migration/plans' );
				// Empty rather than absent, so plans can't pick up an earlier destination.
				expect( cancelUrl.searchParams.get( 'siteId' ) ).toBe( '' );
				expect( cancelUrl.searchParams.get( 'siteSlug' ) ).toBe( '' );
			} );

			it( 'skips plans for a preview the prepare step builds, dropping a picked destination', () => {
				const result = runNavigation( {
					from: STEPS.UNIFIED_PLANS,
					query: { ...context, siteId: '123', siteSlug: 'example.wordpress.com' },
					dependencies: { stepName: 'plans', cartItems: null, action: 'skip_plan' },
				} );
				expect( result ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_PREPARE,
					query: { from: context.from, siteId: '', siteSlug: '', preview: '1' },
				} );
				expect( storedMoveIntent() ).toEqual( {
					flow: 'site-migration',
					from: context.from,
					destination: 'preview',
				} );
				expect( goToCheckout ).not.toHaveBeenCalled();
				expect( goToUnifiedCheckout ).not.toHaveBeenCalled();
			} );

			describe( 'leaving the prepare step', () => {
				const newSite = { siteId: 456, siteSlug: 'new-site.wordpress.com' };

				it( 'opens the migration page, leaving the prepare step out of history', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { ...context, siteId: String( newSite.siteId ) },
						dependencies: { action: 'continue', siteSlug: newSite.siteSlug },
					} );
					expect( window.location.replace ).toMatchURL( {
						path: dashboardLink( `/sites/${ newSite.siteSlug }/migration-overview` ),
					} );
					expect( window.location.assign ).not.toHaveBeenCalled();
				} );

				it( 'opens the site’s Overview for an import', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: {
							from: context.from,
							platform: 'wix',
							siteId: String( newSite.siteId ),
							ref: 'move-lp',
							flags: 'migration/preview-sites',
						},
						dependencies: {
							action: 'continue',
							siteSlug: newSite.siteSlug,
							importSessionId: 'abc123',
							launch: true,
						},
					} );
					expect( window.location.replace ).toMatchURL( {
						path: dashboardLink( `/sites/${ newSite.siteSlug }` ),
						query: {
							importSessionId: 'abc123',
							from: context.from,
							platform: 'wix',
							launch: 'true',
							ref: 'move-lp',
							flags: 'migration/preview-sites',
						},
					} );
				} );

				it( 'explains on the confirmation an import that couldn’t start', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { from: context.from, platform: 'wix', siteId: String( newSite.siteId ) },
						dependencies: { action: 'import-issue', issue: 'refused', ...newSite },
					} );
					expect( result ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from, ...newSite, importIssue: 'refused' },
					} );
				} );

				it( 'explains on the confirmation an import already moving elsewhere', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { from: context.from, platform: 'wix', siteId: String( newSite.siteId ) },
						dependencies: { action: 'import-issue', issue: 'moving', ...newSite },
					} );
					expect( result ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from, ...newSite, importIssue: 'moving' },
					} );
					expect( window.location.replace ).not.toHaveBeenCalled();
				} );

				it( 'leaves the import’s error out of history when trying again', () => {
					vi.spyOn( config, 'isEnabled' ).mockImplementation(
						( flag ) => flag === 'migration/preview-sites'
					);
					const { result } = renderNavigation(
						[
							'/setup/previous-page',
							`/setup/site-migration/site-migration-check?${ new URLSearchParams( {
								from: context.from,
								platform: 'wix',
								preview: '1',
								importIssue: 'moving',
							} ) }`,
						],
						1
					);
					act( () =>
						result.current.navigation.submit( {
							action: 'continue',
							from: context.from,
							platform: 'wix',
						} )
					);
					expect( result.current.location.pathname ).toBe(
						'/site-migration/site-migration-prepare'
					);
					act( () => result.current.back() );
					expect( result.current.location.pathname ).toBe( '/previous-page' );
				} );

				it.each( [
					[ 'wix', 'importerWix' ],
					[ 'unknown', 'importList' ],
				] )(
					'hands a %s import that couldn’t start to the importers, out of history',
					( platform, importerStep ) => {
						runNavigation( {
							from: STEPS.SITE_MIGRATION_PREPARE,
							query: { from: context.from, platform, siteId: String( newSite.siteId ) },
							dependencies: { action: 'import-issue', issue: 'unavailable', ...newSite },
						} );
						expect( window.location.replace ).toMatchURL( {
							path: `/setup/site-setup/${ importerStep }`,
							query: { siteSlug: newSite.siteSlug, from: context.from },
						} );
					}
				);

				it( 'offers to try a preview’s import again when it couldn’t start', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { from: context.from, platform: 'wix', siteId: '', preview: '1' },
						dependencies: { action: 'import-issue', issue: 'unavailable' },
					} );
					expect( result ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from, importIssue: 'unavailable' },
					} );
				} );

				it( 'confirms a source the import found WordPress behind as a migration, keeping the preview', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { from: context.from, platform: 'wix', siteId: '', preview: '1' },
						dependencies: { action: 'import-issue', issue: 'wordpress' },
					} );
					expect( result ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from, platform: 'wordpress', importIssue: '' },
					} );
				} );

				it( 'sends a move this tab didn’t commit to back to the confirmation', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { ...context, siteId: String( newSite.siteId ) },
						dependencies: { action: 'confirm', ...newSite },
					} );
					expect( result ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from, ...newSite },
					} );
					expect( window.location.replace ).not.toHaveBeenCalled();
				} );

				it( 'confirms a preview again without the intent', () => {
					const confirm = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { from: context.from, siteId: '', siteSlug: '', preview: '1' },
						dependencies: { action: 'confirm' },
					} );
					expect( confirm ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from },
					} );
				} );

				it( 'builds the preview once its confirmation is accepted', () => {
					vi.spyOn( config, 'isEnabled' ).mockImplementation(
						( flag ) => flag === 'migration/preview-sites'
					);
					const prepare = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from, platform: 'wordpress', siteId: '', preview: '1' },
						dependencies: { action: 'continue', from: context.from, platform: 'wordpress' },
					} );
					expect( prepare ).toMatchDestination( {
						step: STEPS.SITE_MIGRATION_PREPARE,
						query: { from: context.from, siteId: '', siteSlug: '', preview: '1' },
					} );
					expect( storedMoveIntent() ).toEqual( {
						flow: 'site-migration',
						from: context.from,
						destination: 'preview',
					} );
				} );

				it( 'shows plans for a preview’s confirmation while preview sites are off', () => {
					vi.spyOn( config, 'isEnabled' ).mockReturnValue( false );
					const plans = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						query: { from: context.from, platform: 'wordpress', siteId: '', preview: '1' },
						dependencies: { action: 'continue', from: context.from, platform: 'wordpress' },
					} );
					expect( plans ).toMatchDestination( {
						step: STEPS.UNIFIED_PLANS,
						query: { from: context.from },
					} );
					expect( storedMoveIntent() ).toBeNull();
				} );

				it( 'returns to plans with a notice when the preview is refused', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: { ...context, siteId: '' },
						dependencies: { action: 'preview-unavailable' },
					} );
					expect( result ).toMatchDestination( {
						step: STEPS.UNIFIED_PLANS,
						query: { preview: '' },
					} );
					expect( errorNotice ).toHaveBeenCalledWith( expect.any( String ), {
						id: 'site-migration-preview-unavailable',
						displayOnNextPage: true,
					} );
				} );

				it( 'reports a site it can’t load', () => {
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_PREPARE,
						query: context,
						dependencies: { action: 'site-unavailable' },
					} );
					expect( result ).toMatchDestination( { step: STEPS.ERROR } );
				} );
			} );

			it( 'rejects plans continuation without a source address', () => {
				const result = runNavigation( {
					from: STEPS.UNIFIED_PLANS,
					query: { ...context, from: '' },
					dependencies: { cartItems: [ { product_slug: PLAN_BUSINESS_MONTHLY } ] },
				} );
				expect( result ).toMatchDestination( { step: STEPS.SITE_MIGRATION_IDENTIFY } );
			} );

			it( 'returns to the site checks when creating a site from the picker', () => {
				const result = runNavigation( {
					from: STEPS.PICK_SITE,
					query: context,
					dependencies: { action: 'create-site' },
				} );
				expect( result ).toMatchDestination( { step: STEPS.SITE_MIGRATION_CHECK } );
				expect( goToCheckout ).not.toHaveBeenCalled();
			} );

			it( 'reports a destination that can’t be loaded instead of waiting on it', () => {
				const refetch = vi.fn();
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					siteId: 123,
					siteSlug: 'example.wordpress.com',
					site: null,
				} as unknown as ReturnType< typeof siteData.useSiteData > );
				vi.mocked( useSiteQuery ).mockReturnValue( {
					data: null,
					isLoading: false,
					isError: true,
					refetch,
				} );
				const { result: props } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: MemoryRouter,
				} );
				expect( props.current[ STEPS.SITE_MIGRATION_CHECK.slug ] ).toEqual(
					expect.objectContaining( {
						isLoadingDestination: false,
						destinationFailed: true,
						onRetryDestination: refetch,
					} )
				);
			} );

			it.each( [
				[ 'no sites', 0, 0, false ],
				[ 'only self-hosted Jetpack sites', 2, 2, false ],
				[ 'a WordPress.com or Atomic site', 3, 2, true ],
				[ 'counts not loaded', null, null, true ],
			] )(
				'offers picking another destination only with a site the picker lists (%s)',
				( _, visibleSiteCount, jetpackVisibleSiteCount, canPickDestination ) => {
					vi.mocked( getCurrentUserVisibleSiteCount ).mockReturnValue( visibleSiteCount );
					vi.mocked( getCurrentUserJetpackVisibleSiteCount ).mockReturnValue(
						jetpackVisibleSiteCount
					);
					const { result: props } = renderHookWithProvider(
						() => siteMigrationFlow.useStepsProps(),
						{ wrapper: MemoryRouter }
					);
					expect( props.current[ STEPS.SITE_MIGRATION_CHECK.slug ] ).toEqual(
						expect.objectContaining( { canPickDestination } )
					);
				}
			);

			it( 'leaves out picking a destination for a signed-out visitor', () => {
				vi.mocked( isUserLoggedIn ).mockReturnValue( false );
				vi.mocked( getCurrentUserVisibleSiteCount ).mockReturnValue( null );
				const { result: props } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: MemoryRouter,
				} );
				expect( props.current[ STEPS.SITE_MIGRATION_CHECK.slug ] ).toEqual(
					expect.objectContaining( { canPickDestination: false } )
				);
			} );

			it( 'keeps the destination’s Change link while a destination is shown, whatever the site count', () => {
				vi.mocked( getCurrentUserVisibleSiteCount ).mockReturnValue( 0 );
				vi.mocked( getCurrentUserJetpackVisibleSiteCount ).mockReturnValue( 0 );
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					siteId: 123,
					siteSlug: 'example.wordpress.com',
					site: null,
				} as unknown as ReturnType< typeof siteData.useSiteData > );
				const { result: props } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: MemoryRouter,
				} );
				expect( props.current[ STEPS.SITE_MIGRATION_CHECK.slug ] ).toEqual(
					expect.objectContaining( { canPickDestination: true } )
				);
			} );

			it( 'confirms an eligible destination and sends it to the prepare step', () => {
				vi.mocked( useFlowState().get ).mockReturnValue( { entryPoint: 'move-lp' } );
				const destination = { siteId: 123, siteSlug: 'example.wordpress.com' };
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					...destination,
					site: {
						plan: { product_name_short: 'Personal', features: { active: [ 'install-plugins' ] } },
					},
				} );
				const { result: props } = renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
					wrapper: MemoryRouter,
				} );
				expect( props.current[ STEPS.SITE_MIGRATION_CHECK.slug ] ).toEqual( {
					isWPcomSource: false,
					copySiteEligibility: 'ineligible',
					canUseAsDestination: false,
					destinationSiteSlug: destination.siteSlug,
					destinationSiteUrls: [ destination.siteSlug ],
					needsUpgrade: false,
					isLoadingDestination: false,
					destinationFailed: false,
					onRetryDestination: expect.any( Function ),
					canPickDestination: expect.any( Boolean ),
				} );
				const result = runNavigation( {
					from: STEPS.SITE_MIGRATION_CHECK,
					query: { ...context, ...destination },
					dependencies: { ...context, action: 'continue' },
				} );
				expect( result ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_PREPARE,
					query: { from: context.from, siteId: 123, siteSlug: destination.siteSlug },
				} );
				expect( storedMoveIntent() ).toEqual( {
					flow: 'site-migration',
					from: context.from,
					destination: 123,
				} );
				expect( window.location.assign ).not.toHaveBeenCalled();
				expect( goToCheckout ).not.toHaveBeenCalled();
			} );

			it( 'doesn’t commit to a destination that is also the source', () => {
				const destination = { siteId: 123, siteSlug: 'example.wordpress.com' };
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					...destination,
					site: {
						URL: 'https://www.source.example.com',
						plan: { product_name_short: 'Personal', features: { active: [ 'install-plugins' ] } },
					},
				} );
				const result = runNavigation( {
					from: STEPS.SITE_MIGRATION_CHECK,
					query: { ...context, ...destination },
					dependencies: { ...context, action: 'continue' },
				} );
				expect( result.step ).not.toBe( STEPS.SITE_MIGRATION_PREPARE.slug );
				expect( storedMoveIntent() ).toBeNull();
				expect( goToCheckout ).not.toHaveBeenCalled();
			} );

			it.each( [
				[ 'clears the source', 'https://www.source.example.com', true ],
				[ 'keeps the existing return', 'https://destination.example.com', false ],
			] )( '%s when returning to the address form', ( _name, destinationUrl, clearsSource ) => {
				const destination = { siteId: 123, siteSlug: 'example.wordpress.com' };
				vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
					...destination,
					site: { URL: destinationUrl },
				} );
				const result = runNavigation( {
					from: STEPS.SITE_MIGRATION_CHECK,
					query: { ...context, ...destination },
					dependencies: { action: 'back' },
				} );
				expect( result.step ).toBe( STEPS.SITE_MIGRATION_IDENTIFY.slug );
				expect( result.query.get( 'from' ) ).toBe( clearsSource ? '' : null );
			} );

			it( 'sends an existing destination to checkout, which returns to the prepare step, and retains it when cancelling', async () => {
				const destination = { siteId: 123, siteSlug: 'example.wordpress.com' };
				runNavigation( {
					from: STEPS.UNIFIED_PLANS,
					query: { ...context, ...destination },
					dependencies: { cartItems: [ { product_slug: PLAN_BUSINESS_MONTHLY } ] },
				} );
				expect( goToCheckout ).toHaveBeenCalledTimes( 1 );
				expect( storedMoveIntent() ).toEqual( {
					flow: 'site-migration',
					from: context.from,
					destination: 123,
				} );
				const checkout = vi.mocked( goToCheckout ).mock.calls[ 0 ][ 0 ];
				expect( checkout.historyBack ).toBeUndefined();
				expect( checkout ).toEqual(
					expect.objectContaining( {
						flowName: 'site-migration',
						stepName: 'plans',
						siteSlug: destination.siteSlug,
						plan: PLAN_BUSINESS_MONTHLY,
					} )
				);
				const returnUrl = new URL( checkout.destination, 'https://example.com' );
				expect( returnUrl.pathname ).toBe( '/setup/site-migration/site-migration-prepare' );
				for ( const [ key, value ] of Object.entries( { ...context, ...destination } ) ) {
					expect( returnUrl.searchParams.get( key ) ).toBe( String( value ) );
				}
				const cancelUrl = new URL( checkout.cancelDestination, 'https://example.com' );
				expect( cancelUrl.pathname ).toBe( '/setup/site-migration/plans' );
				for ( const [ key, value ] of Object.entries( { ...context, ...destination } ) ) {
					expect( cancelUrl.searchParams.get( key ) ).toBe( String( value ) );
				}
				(
					await vi.importActual< typeof import( 'calypso/landing/stepper/utils/checkout' ) >(
						'calypso/landing/stepper/utils/checkout'
					)
				).goToCheckout( checkout );
				const checkoutUrl = new URL(
					window.location.replace.mock.lastCall[ 0 ],
					'https://example.com'
				);
				expect( checkoutUrl.searchParams.get( 'redirect_to' ) ).toBe( checkout.destination );
				Object.assign( window.location, { href: checkoutUrl.href, search: checkoutUrl.search } );
				leaveCheckout( { siteSlug: destination.siteSlug } );
				expect( window.location.href ).toBe( cancelUrl.href );
				window.location.search = '';
				expect( window.location.assign ).not.toHaveBeenCalled();
			} );

			it( 'runs legacy assisted migration links through the site checks', () => {
				const result = runNavigation( {
					from: STEPS.PICK_SITE,
					query: { ...context, how: 'difm', action: 'migrate' },
					dependencies: { action: 'select-site', site: { ID: 123, slug: 'example.wordpress.com' } },
				} );
				expect( result ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_CHECK,
					query: { siteId: 123, siteSlug: 'example.wordpress.com', from: context.from },
				} );
				expect( window.location.assign ).not.toHaveBeenCalled();
			} );

			it( 'drops an import problem for another destination', () => {
				const result = runNavigation( {
					from: STEPS.PICK_SITE,
					query: { ...context, importIssue: 'refused' },
					dependencies: { action: 'select-site', site: { ID: 123, slug: 'example.wordpress.com' } },
				} );
				expect( result ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_CHECK,
					query: {
						siteId: 123,
						siteSlug: 'example.wordpress.com',
						importIssue: '',
						preview: '',
					},
				} );
			} );

			describe( 'saved source address', () => {
				const savedAddress = 'source.wordpress.com';
				const destination = { siteId: 123, siteSlug: 'example.wordpress.com' };
				const renderIdentify = ( query: URLSearchParams ) =>
					renderStep( <SiteMigrationIdentify { ...mockStepProps() } />, {
						initialEntry: `/site-migration/site-migration-identify?${ query }`,
						queryClient: queryClient,
					} );

				beforeEach( () => {
					queryClient.setQueryData( useFlowState().queryKey, {
						migrationSourceUrl: savedAddress,
					} );
				} );

				it( 'starts empty after using the entered WordPress.com site as the destination', () => {
					vi.mocked( useSiteQuery ).mockReturnValue( {
						data: {
							ID: 456,
							slug: savedAddress,
							jetpack: false,
							capabilities: { manage_options: true },
						},
						isLoading: false,
					} );
					const result = runNavigation( {
						from: STEPS.SITE_MIGRATION_CHECK,
						query: { ...context, from: `https://${ savedAddress }`, isWpcom: 'true' },
						dependencies: {
							action: 'use-as-destination',
							from: `https://${ savedAddress }`,
							platform: 'wordpress',
						},
					} );
					expect( result.step ).toBe( STEPS.SITE_MIGRATION_IDENTIFY.slug );
					expect( result.query.get( 'siteSlug' ) ).toBe( savedAddress );

					renderIdentify( result.query );

					expect( screen.getByLabelText( /Site address/ ) ).toHaveValue( '' );
				} );

				it.each( [
					[ 'starts empty', `https://${ savedAddress }`, '' ],
					[ 'keeps the saved address', 'https://destination.example.com', savedAddress ],
				] )(
					'%s after Back from a result for the destination site %s',
					( _name, destinationUrl, expectedValue ) => {
						vi.spyOn( siteData, 'useSiteData' ).mockReturnValue( {
							...destination,
							site: { URL: destinationUrl },
						} );
						const result = runNavigation( {
							from: STEPS.SITE_MIGRATION_CHECK,
							query: { ...context, ...destination, from: `https://${ savedAddress }` },
							dependencies: { action: 'back' },
						} );
						expect( result.step ).toBe( STEPS.SITE_MIGRATION_IDENTIFY.slug );

						renderIdentify( result.query );

						expect( screen.getByLabelText( /Site address/ ) ).toHaveValue( expectedValue );
					}
				);
			} );
		} );

		describe( 'PICK_SITE', () => {
			it( 'replaces itself with CREATE_SITE when it forwards an account without sites', () => {
				vi.mocked( getCurrentUserSiteCount ).mockReturnValue( 0 );
				const search = new URLSearchParams( {
					from: 'https://example-to-be-migrated.com',
					platform: 'squarespace',
					host: 'bluehost',
				} );
				const { result } = renderNavigation( [ `/setup/site-migration/sitePicker?${ search }` ] );

				act( () => result.current.navigation.submit( { action: 'create-site' } ) );

				expect( result.current.location.pathname ).toBe( '/site-migration/create-site' );
				expect( result.current.navigationType ).toBe( 'REPLACE' );
				const query = new URLSearchParams( result.current.location.search );
				for ( const [ key, value ] of search ) {
					expect( query.get( key ) ).toBe( value );
				}
			} );

			describe( 'query updates', () => {
				afterEach( () => {
					window.location.search = '';
				} );
				it( 'clears empty filters, retains new values and preserves migration context', () => {
					const context = {
						from: 'https://source.com/',
						platform: 'wordpress',
						host: 'bluehost',
						source: 'sites-dashboard',
						ref: 'new-site-popover',
						sessionId: 'abc',
					};
					const search = new URLSearchParams( {
						...context,
						search: 'old-search',
						status: 'private',
						page: '3',
					} );
					const { result } = renderNavigation( [ `/setup/site-migration/sitePicker?${ search }` ] );
					act( () =>
						result.current.navigation.submit( {
							action: 'update-query',
							queryParams: { search: '', status: 'public', page: undefined },
						} )
					);
					expect( result.current.location.pathname ).toBe( '/site-migration/sitePicker' );
					expect(
						Object.fromEntries( new URLSearchParams( result.current.location.search ) )
					).toEqual( {
						...context,
						search: '',
						status: 'public',
						page: '',
					} );
					expect( result.current.navigationType ).toBe( 'REPLACE' );
				} );
			} );

			it( 'asks for the source when a site is selected without one', () => {
				const destination = runNavigation( {
					from: STEPS.PICK_SITE,
					dependencies: {
						action: 'select-site',
						site: {
							ID: 123,
							slug: 'example.wordpress.com',
						},
					},
					query: {
						platform: 'wordpress',
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_IDENTIFY,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );
			} );

			it( 'preserves migration origin when a site is selected without identifying a platform', () => {
				runNavigation( {
					from: STEPS.PICK_SITE,
					dependencies: {
						action: 'select-site',
						site: {
							ID: 123,
							slug: 'example.wordpress.com',
						},
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/setup/site-setup/importList',
					query: {
						backToFlow: '/site-migration/sitePicker',
						origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
						sessionId: 123,
						siteId: 123,
						siteSlug: 'example.wordpress.com',
					},
				} );
			} );

			it( 'redirects to SITE_CREATION_STEP the user decides to create a new site', () => {
				const destination = runNavigation( {
					from: STEPS.PICK_SITE,
					dependencies: {
						action: 'create-site',
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_CREATION_STEP,
				} );
			} );
			it.each( [ 'squarespace', 'wordpress' ] )(
				'opens the %s importer for a selected destination',
				( platform ) => {
					runNavigation( {
						from: STEPS.PICK_SITE,
						dependencies: {
							action: 'select-site',
							site: { ID: 123, slug: 'example.wordpress.com' },
						},
						query: {
							platform,
							action: platform === 'wordpress' ? 'import' : '',
							from: 'https://site-to-be-migrated.com',
							siteId: 123,
							siteSlug: 'example.wordpress.com',
						},
					} );

					expect( window.location.assign ).toMatchURL( {
						path:
							platform === 'wordpress'
								? '/setup/site-setup/importerWordpress'
								: '/setup/site-setup/importerSquarespace',
						query: {
							from: 'https://site-to-be-migrated.com',
							siteSlug: 'example.wordpress.com',
							sessionId: '123',
						},
					} );
				}
			);
		} );

		describe( 'SITE_MIGRATION_CREDENTIALS', () => {
			beforeEach( () => {
				vi.clearAllMocks();
			} );

			it( 'redirects to site overview when the user skips', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_CREDENTIALS,
					dependencies: {
						action: 'skip',
						from: 'https://site-to-be-migrated.com',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/overview/example.wordpress.com',
					query: {
						ref: 'site-migration',
					},
				} );
			} );

			it( 'redirects to site overview when submitting credentials', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_CREDENTIALS,
					dependencies: {},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/overview/example.wordpress.com',
					query: {
						ref: 'site-migration',
					},
				} );
			} );

			it( 'redirects to SITE_MIGRATION_FALLBACK_CREDENTIALS when the user is already on WPCOM', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_CREDENTIALS,
					dependencies: {
						action: 'already-wpcom',
						from: 'https://site-to-be-migrated.com',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_ALREADY_WPCOM,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'https://site-to-be-migrated.com',
					},
				} );
			} );

			it( 'redirects to SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT step when the site platform is not WordPress', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_CREDENTIALS,
					dependencies: {
						action: 'site-is-not-using-wordpress',
						platform: 'squarespace',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'https://site-to-be-migrated.com',
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT,
					query: {
						siteSlug: 'example.wordpress.com',
						platform: 'squarespace',
					},
				} );
			} );

			it( 'redirects to SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION when the user uses application passwords', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_CREDENTIALS,
					dependencies: {
						action: 'application-passwords-approval',
						from: 'https://site-to-be-migrated.com',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'https://site-to-be-migrated.com',
					},
				} );
			} );

			it( 'redirects to SITE_MIGRATION_FALLBACK_CREDENTIALS when credentials are required', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_CREDENTIALS,
					dependencies: {
						action: 'credentials-required',
						from: 'https://site-to-be-migrated.com',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'https://site-to-be-migrated.com',
					},
				} );
			} );
		} );

		describe( 'SITE_MIGRATION_FALLBACK_CREDENTIALS', () => {
			it( 'redirects to site overview when the user skips', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS,
					dependencies: {
						action: 'skip',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'https://site-to-be-migrated.com',
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/overview/example.wordpress.com',
					query: {
						ref: 'site-migration',
					},
				} );
			} );

			it( 'redirects to site overview when submitting credentials', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'https://site-to-be-migrated.com',
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/overview/example.wordpress.com',
					query: {
						ref: 'site-migration',
					},
				} );
			} );
		} );

		describe( 'SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT', () => {
			it( 'redirects to the importer flow using the detected platform', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT,
					dependencies: {
						action: 'import',
						platform: 'squarespace',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						from: 'oldsite.com',
						siteId: 123,
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/setup/site-setup/importerSquarespace',
					query: {
						siteSlug: 'example.wordpress.com',
						from: 'oldsite.com',
						backToFlow: `site-migration/${ STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT.slug }`,
						siteId: 123,
						ref: 'site-migration',
					},
				} );
			} );

			it( 'redirects to the MIGRATION_SUPPORT_INSTRUCTIONS step when the user skips the import', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'oldsite.com',
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_SUPPORT_INSTRUCTIONS,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'oldsite.com',
					},
				} );
			} );
		} );

		describe( 'SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION', () => {
			it( 'redirects to site overview when the user skips', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
					dependencies: {
						action: 'skip',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'https://site-to-be-migrated.com',
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/overview/example.wordpress.com',
					query: {
						ref: 'site-migration',
					},
				} );
			} );

			it( 'redirects to the SITE_MIGRATION_FALLBACK_CREDENTIALS when the fallback credential is required', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
					dependencies: {
						action: 'fallback-credentials',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'http://oldsite.com',
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'http://oldsite.com',
					},
				} );
			} );

			it( 'redirects to the overview when the user ask for help', () => {
				runNavigation( {
					from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
					dependencies: {
						action: 'skip',
					},
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
						from: 'http://oldsite.com',
					},
				} );

				expect( window.location.assign ).toMatchURL( {
					path: '/overview/example.wordpress.com',
					query: {
						ref: 'site-migration',
					},
				} );
			} );

			// Security regression tests for DOTOBRD-680 (query-controlled authorizationUrl XSS).
			// Do not weaken these to make a change pass: authorizationUrl must only ever reach
			// window.location.assign() when it is an http(s) URL on the source (from) site.
			describe( 'authorization action', () => {
				const assignCalledWithScheme = ( scheme: string ) =>
					( window.location.assign as Mock ).mock.calls.some( ( [ url ] ) =>
						String( url ).trim().toLowerCase().startsWith( scheme )
					);

				it( 'navigates to a valid same-source https authorization URL', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
						dependencies: {
							action: 'authorization',
							authorizationUrl:
								'https://site-to-be-migrated.com/wp-admin/authorize-application.php?app_name=WordPress.com',
						},
						query: {
							siteSlug: 'example.wordpress.com',
							siteId: 123,
							from: 'https://site-to-be-migrated.com',
						},
					} );

					expect( window.location.assign ).toMatchURL( {
						path: 'https://site-to-be-migrated.com/wp-admin/authorize-application.php',
						query: {
							app_name: 'WordPress.com',
							ref: 'site-migration',
						},
					} );
				} );

				it( 'does not navigate to a javascript: authorization URL (XSS)', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
						dependencies: {
							action: 'authorization',
							authorizationUrl: 'javascript:alert(document.domain)//',
						},
						query: {
							siteSlug: 'example.wordpress.com',
							siteId: 123,
							from: 'https://site-to-be-migrated.com',
						},
					} );

					expect( assignCalledWithScheme( 'javascript:' ) ).toBe( false );
					expect( window.location.assign ).toMatchURL( {
						path: '/overview/example.wordpress.com',
						query: {
							ref: 'site-migration',
						},
					} );
				} );

				it( 'does not navigate to a data: authorization URL', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
						dependencies: {
							action: 'authorization',
							authorizationUrl: 'data:text/html,<script>alert(document.domain)</script>//',
						},
						query: {
							siteSlug: 'example.wordpress.com',
							siteId: 123,
							from: 'https://site-to-be-migrated.com',
						},
					} );

					expect( assignCalledWithScheme( 'data:' ) ).toBe( false );
					expect( window.location.assign ).toMatchURL( {
						path: '/overview/example.wordpress.com',
						query: {
							ref: 'site-migration',
						},
					} );
				} );

				it( 'does not navigate to an off-source https authorization URL', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
						dependencies: {
							action: 'authorization',
							authorizationUrl: 'https://evil.example/wp-admin/authorize-application.php',
						},
						query: {
							siteSlug: 'example.wordpress.com',
							siteId: 123,
							from: 'https://site-to-be-migrated.com',
						},
					} );

					expect( window.location.assign ).toMatchURL( {
						path: '/overview/example.wordpress.com',
						query: {
							ref: 'site-migration',
						},
					} );
				} );

				it( 'does not navigate to a scheme-relative authorization URL', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
						dependencies: {
							action: 'authorization',
							authorizationUrl: '//evil.example/wp-admin/authorize-application.php',
						},
						query: {
							siteSlug: 'example.wordpress.com',
							siteId: 123,
							from: 'https://site-to-be-migrated.com',
						},
					} );

					expect( window.location.assign ).toMatchURL( {
						path: '/overview/example.wordpress.com',
						query: {
							ref: 'site-migration',
						},
					} );
				} );

				it( 'does not navigate to a file: authorization URL', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
						dependencies: {
							action: 'authorization',
							authorizationUrl: 'file:///etc/passwd//',
						},
						query: {
							siteSlug: 'example.wordpress.com',
							siteId: 123,
							from: 'https://site-to-be-migrated.com',
						},
					} );

					expect( assignCalledWithScheme( 'file:' ) ).toBe( false );
					expect( window.location.assign ).toMatchURL( {
						path: '/overview/example.wordpress.com',
						query: {
							ref: 'site-migration',
						},
					} );
				} );

				it( 'does not navigate when the source (from) is missing', () => {
					runNavigation( {
						from: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
						dependencies: {
							action: 'authorization',
							authorizationUrl:
								'https://site-to-be-migrated.com/wp-admin/authorize-application.php?app_name=WordPress.com',
						},
						query: {
							siteSlug: 'example.wordpress.com',
							siteId: 123,
						},
					} );

					expect( window.location.assign ).toMatchURL( {
						path: '/overview/example.wordpress.com',
						query: {
							ref: 'site-migration',
						},
					} );
				} );
			} );
		} );

		describe( 'SITE_MIGRATION_ALREADY_WPCOM', () => {
			it( 'redirects to SITE_MIGRATION_SUPPORT_INSTRUCTIONS', () => {
				const destination = runNavigation( {
					from: STEPS.SITE_MIGRATION_ALREADY_WPCOM,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.SITE_MIGRATION_SUPPORT_INSTRUCTIONS,
					query: {
						siteSlug: 'example.wordpress.com',
						siteId: 123,
					},
				} );
			} );
		} );
	} );
} );

const read = ( query: Record< string, string > ) => readFlowContext( new URLSearchParams( query ) );

describe( 'readFlowContext', () => {
	it( 'defaults an empty query', () => {
		expect( read( {} ) ).toEqual( {
			from: null,
			platform: 'unknown',
			action: null,
			host: undefined,
			sourceHostname: '',
			isWPSource: false,
			isWPcomSource: false,
			isManualImport: false,
			isSelfHostedMigration: false,
			isStaticSource: false,
		} );
	} );

	it( 'reads the source and its host', () => {
		expect(
			read( { from: 'https://example.com', platform: 'wordpress', host: 'bluehost' } )
		).toMatchObject( {
			from: 'https://example.com',
			platform: 'wordpress',
			host: 'bluehost',
			sourceHostname: 'example.com',
		} );
	} );

	it( 'treats an empty platform or host as missing', () => {
		expect( read( { platform: '', host: '' } ) ).toMatchObject( {
			platform: 'unknown',
			host: undefined,
		} );
	} );

	it( 'only reads a hostname from a web address', () => {
		expect( read( { from: 'ftp://example.com' } ).sourceHostname ).toBe( '' );
	} );

	describe( 'isStaticSource', () => {
		it.each( [
			[
				'true for a site on another platform',
				{ from: 'https://example.com', platform: 'wix' },
				true,
			],
			[
				'a source no lookup could name',
				{ from: 'https://example.com', platform: 'unknown' },
				true,
			],
			[
				'false for a WordPress site',
				{ from: 'https://example.com', platform: 'wordpress' },
				false,
			],
			[ 'false for a source not looked up yet', { from: 'https://example.com' }, false ],
			[ 'false for a platform without a source', { platform: 'wix' }, false ],
		] )( 'is %s', ( _, query, expected ) => {
			vi.spyOn( config, 'isEnabled' ).mockImplementation(
				( flag ) => flag === 'migration/non-wordpress-source'
			);
			expect( read( query ).isStaticSource ).toBe( expected );
		} );
	} );

	describe( 'isWPSource', () => {
		it.each( [
			[ 'a self-hosted site', { from: 'https://example.com', platform: 'wordpress' } ],
			[
				'a WordPress.com site',
				{ from: 'https://example.wordpress.com', platform: 'wordpress', isWpcom: 'true' },
			],
		] )( 'is true for %s', ( _, query ) => {
			expect( read( query ).isWPSource ).toBe( true );
		} );

		it.each( [
			[ 'without a source', { platform: 'wordpress' } ],
			[ 'for another platform', { from: 'https://example.com', platform: 'wix' } ],
		] )( 'is false %s', ( _, query ) => {
			expect( read( query ).isWPSource ).toBe( false );
		} );
	} );

	describe( 'isWPcomSource', () => {
		it( 'is true for a WordPress.com site', () => {
			expect(
				read( { from: 'https://example.wordpress.com', platform: 'wordpress', isWpcom: 'true' } )
					.isWPcomSource
			).toBe( true );
		} );

		it.each( [
			[ 'for a self-hosted site', { from: 'https://example.com', platform: 'wordpress' } ],
			[ 'without a source', { platform: 'wordpress', isWpcom: 'true' } ],
			[
				'for another platform',
				{ from: 'https://example.wordpress.com', platform: 'wix', isWpcom: 'true' },
			],
		] )( 'is false %s', ( _, query ) => {
			expect( read( query ).isWPcomSource ).toBe( false );
		} );
	} );

	describe( 'isSelfHostedMigration', () => {
		it( 'is true for a self-hosted WordPress site', () => {
			expect(
				read( { from: 'https://example.com', platform: 'wordpress' } ).isSelfHostedMigration
			).toBe( true );
		} );

		it.each( [
			[
				'for a WordPress.com site',
				{ from: 'https://example.wordpress.com', platform: 'wordpress', isWpcom: 'true' },
			],
			[ 'for an import', { from: 'https://example.com', platform: 'wordpress', action: 'import' } ],
			[ 'for another platform', { from: 'https://example.com', platform: 'wix' } ],
		] )( 'is false %s', ( _, query ) => {
			expect( read( query ).isSelfHostedMigration ).toBe( false );
		} );
	} );

	describe( 'isManualImport', () => {
		it.each( [
			[ 'for an import', { from: 'https://example.com', platform: 'wordpress', action: 'import' } ],
			[ 'for a platform picked without a source', { platform: 'wix' } ],
		] )( 'is true %s', ( _, query ) => {
			expect( read( query ).isManualImport ).toBe( true );
		} );

		it.each( [
			[ 'for another platform with a source', { from: 'https://example.com', platform: 'wix' } ],
			[ 'for WordPress without a source', { platform: 'wordpress' } ],
			[ 'for an unknown platform', { platform: 'unknown' } ],
		] )( 'is false %s', ( _, query ) => {
			expect( read( query ).isManualImport ).toBe( false );
		} );
	} );
} );

describe( 'freshQuery', () => {
	it( 'blanks the flow’s own params', () => {
		expect( freshQuery() ).toEqual( {
			from: '',
			platform: '',
			manualPlatform: '',
			host: '',
			isWpcom: '',
			action: '',
			start: '',
			preview: '',
			importIssue: '',
			checkoutExit: '',
		} );
	} );

	it( 'keeps the params it is given', () => {
		expect( freshQuery( { from: 'https://example.com', manualPlatform: 'wordpress' } ) ).toEqual( {
			from: 'https://example.com',
			platform: '',
			manualPlatform: 'wordpress',
			host: '',
			isWpcom: '',
			action: '',
			start: '',
			preview: '',
			importIssue: '',
			checkoutExit: '',
		} );
	} );
} );
