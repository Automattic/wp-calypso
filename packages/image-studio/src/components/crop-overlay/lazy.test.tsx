import { render, screen, waitFor } from '@testing-library/react';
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
} );
