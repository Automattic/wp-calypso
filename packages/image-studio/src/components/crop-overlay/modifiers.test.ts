import { applyImageEdit, createImageEditorState } from '@wordpress/image-editor';
import { getImageEditModifiers } from './modifiers';

const IMAGE = {
	src: 'https://example.com/photo.jpg',
	naturalWidth: 800,
	naturalHeight: 400,
};

describe( 'getImageEditModifiers', () => {
	it( 'returns an empty array when no image is loaded', () => {
		expect( getImageEditModifiers( createImageEditorState() ) ).toEqual( [] );
	} );

	it( 'returns an empty array for an untouched image', () => {
		expect( getImageEditModifiers( createImageEditorState( { image: IMAGE } ) ) ).toEqual( [] );
	} );

	it( 'maps flip, rotation and crop in order with crop as percentages', () => {
		const applied = applyImageEdit(
			createImageEditorState( { image: IMAGE } ),
			{
				flip: { horizontal: true, vertical: false },
				rotation: 90,
				crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.4 },
			},
			{ strict: true }
		);
		if ( 'rejected' in applied ) {
			throw new Error( `Expected edit to apply, got ${ applied.rejected }` );
		}

		const modifiers = getImageEditModifiers( applied.state );
		expect( modifiers ).toHaveLength( 3 );
		expect( modifiers[ 0 ] ).toEqual( {
			type: 'flip',
			args: { flip: { horizontal: true, vertical: false } },
		} );
		expect( modifiers[ 1 ] ).toEqual( {
			type: 'rotate',
			args: { angle: 90 },
		} );
		expect( modifiers[ 2 ] ).toEqual( {
			type: 'crop',
			args: {
				left: expect.closeTo( 10, 5 ),
				top: expect.closeTo( 20, 5 ),
				width: expect.closeTo( 50, 5 ),
				height: expect.closeTo( 40, 5 ),
			},
		} );
	} );

	describe( 'when both axes are flipped', () => {
		const applyEdit = ( edit: Parameters< typeof applyImageEdit >[ 1 ] ) => {
			const applied = applyImageEdit( createImageEditorState( { image: IMAGE } ), edit, {
				strict: true,
			} );
			if ( 'rejected' in applied ) {
				throw new Error( `Expected edit to apply, got ${ applied.rejected }` );
			}
			return applied.state;
		};

		it.each( [
			[ undefined, [ { type: 'rotate', args: { angle: 180 } } ] ],
			[ 180, [] ],
			[ 90, [ { type: 'rotate', args: { angle: 270 } } ] ],
		] as const )( 'with rotation %s returns %j', ( rotation, expected ) => {
			const state = applyEdit( { flip: { horizontal: true, vertical: true }, rotation } );
			expect( getImageEditModifiers( state ) ).toEqual( expected );
		} );

		it( 'keeps only the crop when a 180° rotation undoes the flip', () => {
			const state = applyEdit( {
				flip: { horizontal: true, vertical: true },
				rotation: 180,
				crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.4 },
			} );
			const modifiers = getImageEditModifiers( state );
			expect( modifiers ).toHaveLength( 1 );
			expect( modifiers[ 0 ] ).toEqual( {
				type: 'crop',
				args: {
					left: expect.closeTo( 10, 5 ),
					top: expect.closeTo( 20, 5 ),
					width: expect.closeTo( 50, 5 ),
					height: expect.closeTo( 40, 5 ),
				},
			} );
		} );
	} );
} );
