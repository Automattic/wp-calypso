import config from '@automattic/calypso-config';
import { vi } from 'vitest';
import { shouldUseMagicCode } from '../utils/should-use-magic-code';

vi.mock( '@automattic/calypso-config', () => ( { default: { isEnabled: vi.fn() } } ) );

describe( 'shouldUseMagicCode', () => {
	beforeEach( () => vi.mocked( config.isEnabled ).mockReturnValue( true ) );

	it( 'uses a code for MCP when the feature is enabled', () => {
		expect( shouldUseMagicCode( { isMcpOAuth: true } ) ).toBe( true );
		expect( config.isEnabled ).toHaveBeenCalledWith( 'login/use-magic-code' );
	} );

	it( 'does not use a code for Woo JPC even on an MCP redirect', () => {
		expect( shouldUseMagicCode( { isMcpOAuth: true, isWooJPC: true } ) ).toBe( false );
	} );

	it( 'does not use a code for MCP when the feature is disabled', () => {
		vi.mocked( config.isEnabled ).mockReturnValue( false );
		expect( shouldUseMagicCode( { isMcpOAuth: true } ) ).toBe( false );
	} );

	it( 'does not use a code for a non-Jetpack, non-MCP login', () => {
		expect( shouldUseMagicCode( {} ) ).toBe( false );
	} );

	it( 'still uses a code for Jetpack', () => {
		expect( shouldUseMagicCode( { isJetpack: true } ) ).toBe( true );
	} );
} );
