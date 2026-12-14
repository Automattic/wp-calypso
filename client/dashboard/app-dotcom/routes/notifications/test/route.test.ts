/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { APP_CONTEXT_DEFAULT_CONFIG, type AppConfig } from '../../../../app/context';
import { getRouter } from '../../../../app/router';
import { notificationsRoute } from '../route';

const dashboardConfig = ( notifications: boolean ): AppConfig => ( {
	...APP_CONTEXT_DEFAULT_CONFIG,
	supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, notifications },
} );

const matchedRouteId = ( appConfig: AppConfig, pathname: string ) =>
	getRouter( appConfig ).getMatchedRoutes( pathname )[ 0 ].at( -1 )?.id;

describe( 'notifications routes', () => {
	afterEach( () => {
		config.disable( 'notifications/full-view' );
	} );

	test.each( [ true, false ] )(
		'serve the inbox, with no address for a note, whether "Open full view" is on or not (%s)',
		( isOpenFullViewEnabled ) => {
			if ( isOpenFullViewEnabled ) {
				config.enable( 'notifications/full-view' );
			}

			expect( matchedRouteId( dashboardConfig( true ), '/notifications' ) ).toBe(
				'/notifications'
			);
			expect( matchedRouteId( dashboardConfig( true ), '/notifications/123' ) ).toBe( '/$' );
		}
	);

	test( 'leave the inbox address unmatched in a dashboard without notifications', () => {
		expect( matchedRouteId( dashboardConfig( false ), '/notifications' ) ).toBe( '/$' );
	} );

	test( 'keep the tab named in the address and nothing else', () => {
		const validateSearch = notificationsRoute.options.validateSearch as (
			search: Record< string, unknown >
		) => unknown;

		expect( validateSearch( { filter: 'comments', page: 2 } ) ).toEqual( { filter: 'comments' } );
		expect( validateSearch( { filter: [ 'comments' ] } ) ).toEqual( { filter: undefined } );
	} );
} );
