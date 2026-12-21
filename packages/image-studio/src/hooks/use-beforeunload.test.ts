import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useBeforeUnload } from './use-beforeunload';

let mockState: {
	hasUnsavedChanges: boolean;
	isTransforming: boolean;
	isExitConfirmed: boolean;
};

vi.mock( '@wordpress/data', () => ( {
	select: vi.fn( () => ( {
		getHasUnsavedChanges: () => mockState.hasUnsavedChanges,
		getIsImageStudioAiProcessingSource: ( source: string ) =>
			source === 'transform' && mockState.isTransforming,
		getIsExitConfirmed: () => mockState.isExitConfirmed,
	} ) ),
} ) );

vi.mock( '../store', () => ( {
	store: 'image-studio',
} ) );

const dispatchBeforeUnload = () => {
	const event = new Event( 'beforeunload', { cancelable: true } );
	window.dispatchEvent( event );
	return event.defaultPrevented;
};

describe( 'useBeforeUnload', () => {
	beforeEach( () => {
		mockState = { hasUnsavedChanges: false, isTransforming: false, isExitConfirmed: false };
	} );

	it( 'does not block when there is nothing to lose', () => {
		renderHook( () => useBeforeUnload() );

		expect( dispatchBeforeUnload() ).toBe( false );
	} );

	it( 'blocks when there are unsaved changes', () => {
		mockState.hasUnsavedChanges = true;
		renderHook( () => useBeforeUnload() );

		expect( dispatchBeforeUnload() ).toBe( true );
	} );

	it( 'blocks while a rotate or flip is running', () => {
		mockState.isTransforming = true;
		renderHook( () => useBeforeUnload() );

		expect( dispatchBeforeUnload() ).toBe( true );
	} );

	it( 'does not block once the user has confirmed exit', () => {
		mockState.hasUnsavedChanges = true;
		mockState.isTransforming = true;
		mockState.isExitConfirmed = true;
		renderHook( () => useBeforeUnload() );

		expect( dispatchBeforeUnload() ).toBe( false );
	} );

	it( 'stops listening on unmount', () => {
		mockState.isTransforming = true;
		const { unmount } = renderHook( () => useBeforeUnload() );
		unmount();

		expect( dispatchBeforeUnload() ).toBe( false );
	} );
} );
