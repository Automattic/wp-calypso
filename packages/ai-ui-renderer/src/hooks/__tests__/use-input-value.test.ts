import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useInputValue } from '../use-input-value';

it( 'keeps literal selections when an update resolves an equal array', () => {
	const { result, rerender } = renderHook(
		( { value } ) => useInputValue< string[] >( value, vi.fn(), [] ),
		{ initialProps: { value: [ 'news' ] } }
	);

	act( () => result.current[ 1 ]( [ 'news', 'events' ] ) );
	rerender( { value: [ 'news' ] } );

	expect( result.current[ 0 ] ).toEqual( [ 'news', 'events' ] );
} );
