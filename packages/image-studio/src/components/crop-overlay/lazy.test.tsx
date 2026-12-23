import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { createLazyCropOverlay } from './lazy';

const FakeOverlay = () => <div>Loaded overlay</div>;

describe( 'createLazyCropOverlay', () => {
	beforeEach( () => {
		vi.spyOn( window.console, 'error' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'retries once and renders when the second load succeeds', async () => {
		const load = vi
			.fn()
			.mockRejectedValueOnce( new Error( 'Chunk failed' ) )
			.mockResolvedValueOnce( { default: FakeOverlay } );
		const onLoadError = vi.fn();
		const LazyOverlay = createLazyCropOverlay( load, 0 );

		render(
			<LazyOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ vi.fn() }
				onCancel={ vi.fn() }
				onLoadError={ onLoadError }
			/>
		);

		expect( await screen.findByText( 'Loaded overlay' ) ).toBeInTheDocument();
		expect( load ).toHaveBeenCalledTimes( 2 );
		expect( onLoadError ).not.toHaveBeenCalled();
	} );

	it( 'calls onLoadError after two failures and recovers on a later mount', async () => {
		const load = vi
			.fn()
			.mockRejectedValueOnce( new Error( 'Chunk failed 1' ) )
			.mockRejectedValueOnce( new Error( 'Chunk failed 2' ) )
			.mockResolvedValueOnce( { default: FakeOverlay } );
		const onLoadError = vi.fn();
		const LazyOverlay = createLazyCropOverlay( load, 0 );

		const { unmount } = render(
			<LazyOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ vi.fn() }
				onCancel={ vi.fn() }
				onLoadError={ onLoadError }
			/>
		);

		await waitFor( () => {
			expect( onLoadError ).toHaveBeenCalledTimes( 1 );
		} );
		expect( load ).toHaveBeenCalledTimes( 2 );
		unmount();

		render(
			<LazyOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ vi.fn() }
				onCancel={ vi.fn() }
				onLoadError={ onLoadError }
			/>
		);

		expect( await screen.findByText( 'Loaded overlay' ) ).toBeInTheDocument();
		expect( load ).toHaveBeenCalledTimes( 3 );
		expect( onLoadError ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'cancels on Escape while the chunk is still loading before the modal close handler sees it', () => {
		const load = vi.fn( () => new Promise< { default: typeof FakeOverlay } >( () => {} ) );
		const onCancel = vi.fn();
		const closeHandler = vi.fn();
		const LazyOverlay = createLazyCropOverlay( load, 0 );
		const modal = document.createElement( 'div' );
		modal.className = 'components-modal__screen-overlay';
		const container = modal.appendChild( document.createElement( 'div' ) );
		document.body.appendChild( modal );

		document.addEventListener( 'keydown', closeHandler, true );
		render(
			<LazyOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ vi.fn() }
				onCancel={ onCancel }
				onLoadError={ vi.fn() }
			/>,
			{ container }
		);

		fireEvent.keyDown( container, { key: 'Escape' } );
		document.removeEventListener( 'keydown', closeHandler, true );
		modal.remove();

		expect( onCancel ).toHaveBeenCalledTimes( 1 );
		expect( closeHandler ).not.toHaveBeenCalled();
	} );

	it( 'swallows Escape without cancelling while disabled', () => {
		const load = vi.fn( () => new Promise< { default: typeof FakeOverlay } >( () => {} ) );
		const onCancel = vi.fn();
		const closeHandler = vi.fn();
		const LazyOverlay = createLazyCropOverlay( load, 0 );

		document.addEventListener( 'keydown', closeHandler, true );
		render(
			<LazyOverlay
				imageUrl="https://example.com/image.jpg"
				disabled
				onApply={ vi.fn() }
				onCancel={ onCancel }
				onLoadError={ vi.fn() }
			/>
		);

		fireEvent.keyDown( document.body, { key: 'Escape' } );
		document.removeEventListener( 'keydown', closeHandler, true );

		expect( onCancel ).not.toHaveBeenCalled();
		expect( closeHandler ).not.toHaveBeenCalled();
	} );

	it( 'leaves Escape to a dialog opened over Image Studio', async () => {
		const load = vi.fn().mockResolvedValue( { default: FakeOverlay } );
		const onCancel = vi.fn();
		const dialogHandler = vi.fn();
		const LazyOverlay = createLazyCropOverlay( load, 0 );

		render(
			<LazyOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ vi.fn() }
				onCancel={ onCancel }
				onLoadError={ vi.fn() }
			/>
		);
		await screen.findByText( 'Loaded overlay' );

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

	it.each( [
		[ 'WordPress', ( el: HTMLElement ) => ( el.className = 'components-popover' ) ],
		[ 'Radix', ( el: HTMLElement ) => el.setAttribute( 'data-radix-popper-content-wrapper', '' ) ],
	] )( 'leaves Escape to a %s popover', async ( _name, markAsPopover ) => {
		const load = vi.fn().mockResolvedValue( { default: FakeOverlay } );
		const onCancel = vi.fn();
		const LazyOverlay = createLazyCropOverlay( load, 0 );

		render(
			<LazyOverlay
				imageUrl="https://example.com/image.jpg"
				onApply={ vi.fn() }
				onCancel={ onCancel }
				onLoadError={ vi.fn() }
			/>
		);
		await screen.findByText( 'Loaded overlay' );

		const popover = document.createElement( 'div' );
		markAsPopover( popover );
		const popoverButton = document.createElement( 'button' );
		popover.appendChild( popoverButton );
		document.body.appendChild( popover );

		expect( fireEvent.keyDown( popoverButton, { key: 'Escape' } ) ).toBe( true );
		popover.remove();

		expect( onCancel ).not.toHaveBeenCalled();
	} );
} );
