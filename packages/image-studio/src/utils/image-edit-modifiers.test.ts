import { canEditImageMimeType } from './image-edit-modifiers';

describe( 'canEditImageMimeType', () => {
	it.each( [ 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/heic' ] )(
		'allows %s',
		( mimeType ) => {
			expect( canEditImageMimeType( mimeType ) ).toBe( true );
		}
	);

	it.each( [ 'image/bmp', 'image/tiff' ] )( 'rejects %s', ( mimeType ) => {
		expect( canEditImageMimeType( mimeType ) ).toBe( false );
	} );

	it( 'leaves an unknown type to the server', () => {
		expect( canEditImageMimeType( undefined ) ).toBe( true );
	} );
} );
