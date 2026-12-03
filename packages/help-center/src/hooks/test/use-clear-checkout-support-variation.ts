import { register } from '@automattic/data-stores/help-center';
import { renderHook } from '@testing-library/react';
import { dispatch, select } from '@wordpress/data';
import { vi } from 'vitest';
import { useClearCheckoutSupportVariation } from '../use-clear-checkout-support-variation';
import type { HelpCenterSelect } from '@automattic/data-stores';

// This package's tests stub @automattic/data-stores, so use the real Help Center store.
vi.mock( '../../stores', async () => ( {
	HELP_CENTER_STORE: ( await import( '@automattic/data-stores/help-center' ) ).register(),
} ) );

const STORE_KEY = register();

describe( 'useClearCheckoutSupportVariation', () => {
	// Leaving checkout with a human-only chat open kept premium support, so free users reached a
	// human from any page.
	it.each( [
		[ 'home', undefined ],
		[ 'checkout', 'human_only' ],
	] )( 'in the %s section, leaves the variation as %s', ( sectionName, expected ) => {
		dispatch( STORE_KEY ).setCheckoutSupportVariation( 'human_only' );

		renderHook( () => useClearCheckoutSupportVariation( sectionName ) );

		expect( ( select( STORE_KEY ) as HelpCenterSelect ).getCheckoutSupportVariation() ).toBe(
			expected
		);
	} );
} );
