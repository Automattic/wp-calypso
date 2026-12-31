import { queryClient } from '../query-client';
import { siteLaunchMutation } from '../site-launch';
import { siteSettingsQuery } from '../site-settings';

describe( 'siteLaunchMutation', () => {
	afterEach( () => queryClient.clear() );

	it( "invalidates the launched site's settings, but not another site's", () => {
		queryClient.setQueryData( siteSettingsQuery( 1 ).queryKey, {} );
		queryClient.setQueryData( siteSettingsQuery( 2 ).queryKey, {} );

		siteLaunchMutation( 1 ).onSuccess?.( undefined as never, undefined, undefined, {} as never );

		expect( queryClient.getQueryState( siteSettingsQuery( 1 ).queryKey )?.isInvalidated ).toBe(
			true
		);
		expect( queryClient.getQueryState( siteSettingsQuery( 2 ).queryKey )?.isInvalidated ).toBe(
			false
		);
	} );
} );
