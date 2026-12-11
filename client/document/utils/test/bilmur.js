import config from '@automattic/calypso-config';
import { vi } from 'vitest';
import { getCalypsoApp, isBilmurSpaEnabled } from '../bilmur';

vi.mock( '@automattic/calypso-config', () => {
	const mock = vi.fn();
	mock.isEnabled = vi.fn();
	return { ...mock, default: mock };
} );

describe( 'isBilmurSpaEnabled', () => {
	it( 'is enabled for the expected entrypoints only', () => {
		config.isEnabled.mockImplementation( ( feature ) => feature === 'bilmur-spa' );

		expect( isBilmurSpaEnabled( 'entry-main' ) ).toBe( true );
		expect( isBilmurSpaEnabled( 'entry-dashboard-dotcom' ) ).toBe( true );
		expect( isBilmurSpaEnabled( 'entry-dashboard-a4a' ) ).toBe( true );
		expect( isBilmurSpaEnabled( 'entry-stepper' ) ).toBe( true );
		expect( isBilmurSpaEnabled( 'entry-login' ) ).toBe( true );
		expect( isBilmurSpaEnabled( 'entry-subscriptions' ) ).toBe( true );
		expect( isBilmurSpaEnabled( 'entry-domains-landing' ) ).toBe( false );
	} );

	it( 'is disabled without the feature', () => {
		config.isEnabled.mockReturnValue( false );

		expect( isBilmurSpaEnabled( 'entry-main' ) ).toBe( false );
	} );
} );

describe( 'getCalypsoApp', () => {
	it( 'names the main entry point after the app that its environment serves', () => {
		config.mockReturnValue( 'production' );
		expect( getCalypsoApp( 'entry-main' ) ).toBe( 'main' );

		config.mockReturnValue( 'jetpack-cloud-production' );
		expect( getCalypsoApp( 'entry-main' ) ).toBe( 'jetpack-cloud' );

		config.mockReturnValue( 'a8c-for-agencies-stage' );
		expect( getCalypsoApp( 'entry-main' ) ).toBe( 'a8c-for-agencies' );
	} );

	it( 'names every other entry point after itself, whatever the environment', () => {
		config.mockReturnValue( 'a8c-for-agencies-production' );

		expect( getCalypsoApp( 'entry-dashboard-dotcom' ) ).toBe( 'dashboard-dotcom' );
		expect( getCalypsoApp( 'entry-stepper' ) ).toBe( 'stepper' );
	} );
} );
