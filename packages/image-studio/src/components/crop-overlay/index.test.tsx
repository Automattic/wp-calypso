/* eslint-disable import/order */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { vi } from 'vitest';
import type { ImageEditorCanvasProps } from '@wordpress/image-editor';

vi.mock( '@wordpress/image-editor', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@wordpress/image-editor' ) >();
	return {
		...actual,
		ImageEditorCanvas: ( { src, controller }: ImageEditorCanvasProps ) => {
			const { setImage } = controller;
			useEffect( () => {
				setImage( { src, naturalWidth: 800, naturalHeight: 400 } );
			}, [ src, setImage ] );
			return <img src={ src } alt="" />;
		},
	};
} );

vi.mock( '../../utils/tracking', () => ( {
	trackImageStudioToolClick: vi.fn(),
} ) );

import { trackImageStudioToolClick } from '../../utils/tracking';
import { CropOverlay } from './index';

describe( 'CropOverlay', () => {
	const onApply = vi.fn();
	const onCancel = vi.fn();

	const renderOverlay = ( props = {} ) =>
		render(
			<CropOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ onApply }
				onCancel={ onCancel }
				{ ...props }
			/>
		);

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'disables Apply on load before any edit is made', async () => {
		const user = userEvent.setup();
		renderOverlay();

		const applyButton = screen.getByRole( 'button', { name: 'Apply' } );
		expect( applyButton ).toHaveAttribute( 'aria-disabled', 'true' );

		await user.click( applyButton );

		expect( onApply ).not.toHaveBeenCalled();
	} );

	it( 'disables Apply again after switching from Square back to Original', async () => {
		const user = userEvent.setup();
		renderOverlay();

		const applyButton = screen.getByRole( 'button', { name: 'Apply' } );

		await user.click( screen.getByRole( 'button', { name: 'Square' } ) );
		expect( applyButton ).not.toHaveAttribute( 'aria-disabled', 'true' );

		await user.click( screen.getByRole( 'button', { name: 'Original' } ) );
		expect( applyButton ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'disables Apply again after a full turn of Rotate right', async () => {
		const user = userEvent.setup();
		renderOverlay();

		const applyButton = screen.getByRole( 'button', { name: 'Apply' } );
		const rotateRight = screen.getByRole( 'button', { name: 'Rotate right' } );

		await user.click( rotateRight );
		await user.click( rotateRight );
		await user.click( rotateRight );
		expect( applyButton ).not.toHaveAttribute( 'aria-disabled', 'true' );

		await user.click( rotateRight );
		expect( applyButton ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'combines rotate, flip and crop into one ordered modifier list on Apply', async () => {
		const user = userEvent.setup();
		renderOverlay();

		await user.click( screen.getByRole( 'button', { name: 'Rotate right' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Flip horizontally' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Square' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Apply' } ) );

		expect( onApply ).toHaveBeenCalledTimes( 1 );
		const [ modifiers ] = onApply.mock.calls[ 0 ];
		expect( modifiers.map( ( m: { type: string } ) => m.type ) ).toEqual( [
			'flip',
			'rotate',
			'crop',
		] );
		expect( modifiers[ 0 ] ).toEqual( {
			type: 'flip',
			args: { flip: { horizontal: true, vertical: false } },
		} );
		expect( modifiers[ 1 ] ).toEqual( {
			type: 'rotate',
			args: { angle: 270 },
		} );
		expect( modifiers[ 2 ] ).toEqual( {
			type: 'crop',
			args: {
				left: expect.closeTo( 0, 5 ),
				top: expect.closeTo( 25, 5 ),
				width: expect.closeTo( 100, 5 ),
				height: expect.closeTo( 50, 5 ),
			},
		} );
	} );

	it.each( [
		[ 'Rotate left', 'rotate_left' ],
		[ 'Rotate right', 'rotate_right' ],
		[ 'Flip horizontally', 'flip_horizontal' ],
		[ 'Flip vertically', 'flip_vertical' ],
	] )( 'tracks %s clicks', async ( label, toolName ) => {
		const user = userEvent.setup();
		renderOverlay();

		await user.click( screen.getByRole( 'button', { name: label } ) );

		expect( trackImageStudioToolClick ).toHaveBeenCalledWith( toolName );
	} );

	it( 'does not apply or cancel while disabled', async () => {
		const user = userEvent.setup();
		const { rerender } = renderOverlay();

		await user.click( screen.getByRole( 'button', { name: 'Rotate right' } ) );
		rerender(
			<CropOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ onApply }
				onCancel={ onCancel }
				disabled
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Apply' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

		expect( onApply ).not.toHaveBeenCalled();
		expect( onCancel ).not.toHaveBeenCalled();
	} );

	it( 'cancels from the Cancel button', async () => {
		const user = userEvent.setup();
		renderOverlay();

		await user.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

		expect( onCancel ).toHaveBeenCalledTimes( 1 );
	} );
} );
