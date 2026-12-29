/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import {
	getBlackboxDevApiKeyOverride,
	resolveBlackboxApiKey,
	setBlackboxDevApiKeyOverride,
} from '../api-key';

describe( 'blackbox-helper/api-key', () => {
	let isHelperEnabled;

	beforeEach( () => {
		isHelperEnabled = true;
		window.sessionStorage.clear();
		vi.spyOn( browserLocation, 'reload' ).mockImplementation( () => {} );
		vi.spyOn( config, 'isEnabled' ).mockImplementation(
			( flag ) => flag === 'dev/blackbox-helper' && isHelperEnabled
		);
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	test( 'resolveBlackboxApiKey returns the selected test key where the helper is enabled', () => {
		setBlackboxDevApiKeyOverride( 'challenge' );

		expect( resolveBlackboxApiKey( 'prod-key' ) ).toBe( '3xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' );
	} );

	test( 'resolveBlackboxApiKey ignores the override where the helper is disabled', () => {
		isHelperEnabled = false;
		setBlackboxDevApiKeyOverride( 'challenge' );

		expect( resolveBlackboxApiKey( 'prod-key' ) ).toBe( 'prod-key' );
	} );

	test( 'resolveBlackboxApiKey falls back to config key when override is default', () => {
		expect( resolveBlackboxApiKey( 'prod-key' ) ).toBe( 'prod-key' );
	} );

	test( 'setBlackboxDevApiKeyOverride persists the override and reloads', () => {
		setBlackboxDevApiKeyOverride( 'allow' );

		expect( getBlackboxDevApiKeyOverride() ).toBe( 'allow' );
		expect( browserLocation.reload ).toHaveBeenCalled();
	} );

	test( 'setBlackboxDevApiKeyOverride clears the override when set back to default', () => {
		setBlackboxDevApiKeyOverride( 'block' );
		setBlackboxDevApiKeyOverride( 'default' );

		expect( getBlackboxDevApiKeyOverride() ).toBe( 'default' );
	} );

	test( 'setBlackboxDevApiKeyOverride ignores invalid values', () => {
		setBlackboxDevApiKeyOverride( 'not-valid' );

		expect( getBlackboxDevApiKeyOverride() ).toBe( 'default' );
		expect( browserLocation.reload ).not.toHaveBeenCalled();
	} );

	test( 'getBlackboxDevApiKeyOverride ignores invalid stored values', () => {
		window.sessionStorage.setItem( 'blackbox-dev-api-key-override', 'not-valid' );

		expect( getBlackboxDevApiKeyOverride() ).toBe( 'default' );
	} );
} );
