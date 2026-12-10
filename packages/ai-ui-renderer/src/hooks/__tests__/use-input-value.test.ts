import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useInputValue } from '../use-input-value';

it( 'preserves literal numeric edits across unrelated updates and accepts a new server value', () => {
	const setValue = vi.fn();
	const { result, rerender } = renderHook(
		( { value } ) => useInputValue< number >( value, setValue ),
		{ initialProps: { value: 25 } }
	);

	act( () => result.current[ 1 ]( 50 ) );

	expect( result.current[ 0 ] ).toBe( 50 );
	expect( setValue ).toHaveBeenCalledWith( 50 );

	rerender( { value: 25 } );

	expect( result.current[ 0 ] ).toBe( 50 );

	rerender( { value: 75 } );

	expect( result.current[ 0 ] ).toBe( 75 );
} );

it( 'keeps literal selections when an update resolves an equal array', () => {
	const { result, rerender } = renderHook(
		( { value } ) => useInputValue< string[] >( value, vi.fn() ),
		{ initialProps: { value: [ 'news' ] } }
	);

	act( () => result.current[ 1 ]( [ 'news', 'events' ] ) );
	rerender( { value: [ 'news' ] } );

	expect( result.current[ 0 ] ).toEqual( [ 'news', 'events' ] );
} );
