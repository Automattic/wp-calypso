import config from '@automattic/calypso-config';
import { vi } from 'vitest';
import { getDraftDescription } from '../draft-description';

vi.mock( '@automattic/calypso-config', () => ( {
	default: { isEnabled: vi.fn() },
} ) );

describe( 'getDraftDescription', () => {
	it( 'keeps the library content when the local demo is off', () => {
		vi.mocked( config.isEnabled ).mockReturnValue( false );
		expect( getDraftDescription( 'design-studio', 'en', '<p>Library copy</p>' ) ).toBe(
			'<p>Library copy</p>'
		);
	} );

	it( 'restores the recovered Design studio copy only for the English local demo', () => {
		vi.mocked( config.isEnabled ).mockReturnValue( true );
		expect( getDraftDescription( 'design-studio', 'en', '' ) ).toContain( "What's on it" );
		expect( getDraftDescription( 'design-studio', 'fr', '<p>French copy</p>' ) ).toBe(
			'<p>French copy</p>'
		);
		expect( getDraftDescription( 'coffee-shop', 'en', '<p>Coffee copy</p>' ) ).toBe(
			'<p>Coffee copy</p>'
		);
	} );
} );
