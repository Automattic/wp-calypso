/* eslint-disable import/order */
import { fireEvent, render, screen } from '@testing-library/react';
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

	it( 'does not apply while disabled', async () => {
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

		expect( onApply ).not.toHaveBeenCalled();
	} );

	it( 'cancels from the Cancel button', async () => {
		const user = userEvent.setup();
		renderOverlay();

		await user.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

		expect( onCancel ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'cancels on Escape before the unsaved-changes close handler sees it', () => {
		const closeHandler = vi.fn();
		document.addEventListener( 'keydown', closeHandler, true );
		renderOverlay();

		fireEvent.keyDown( document.body, { key: 'Escape' } );
		document.removeEventListener( 'keydown', closeHandler, true );

		expect( onCancel ).toHaveBeenCalledTimes( 1 );
		expect( closeHandler ).not.toHaveBeenCalled();
	} );

	it( 'leaves Escape to a dialog opened over Image Studio', () => {
		const dialogHandler = vi.fn();
		renderOverlay();
		const dialog = document.createElement( 'div' );
		dialog.className = 'components-modal__screen-overlay';
		const dialogButton = document.createElement( 'button' );
		dialog.appendChild( dialogButton );
		document.body.appendChild( dialog );
		dialog.addEventListener( 'keydown', dialogHandler );

		fireEvent.keyDown( dialogButton, { key: 'Escape' } );
		dialog.remove();

		expect( onCancel ).not.toHaveBeenCalled();
		expect( dialogHandler ).toHaveBeenCalled();
	} );

	it( 'leaves Escape to a popover', () => {
		renderOverlay();
		const popover = document.createElement( 'div' );
		popover.className = 'components-popover';
		const popoverButton = document.createElement( 'button' );
		popover.appendChild( popoverButton );
		document.body.appendChild( popover );

		fireEvent.keyDown( popoverButton, { key: 'Escape' } );
		popover.remove();

		expect( onCancel ).not.toHaveBeenCalled();
	} );
} );
