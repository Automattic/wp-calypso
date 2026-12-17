/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { useDispatch } from 'react-redux';
import { type Mock, vi } from 'vitest';
import {
	TRY_THIS_THEME_IMPRESSION_EVENT,
	type TryThisThemeImpression,
	useTryThisThemeImpression,
} from '../use-try-this-theme-impression';

vi.mock( 'react-redux', () => ( { useDispatch: vi.fn() } ) );
vi.mock( 'calypso/state/analytics/actions', () => ( {
	recordTracksEvent: ( name: string, properties: object ) => ( { name, properties } ),
} ) );

const dispatch = vi.fn();

function render( impression: TryThisThemeImpression ) {
	return renderHook( ( props: TryThisThemeImpression ) => useTryThisThemeImpression( props ), {
		initialProps: impression,
	} );
}

describe( 'useTryThisThemeImpression()', () => {
	beforeEach( () => {
		dispatch.mockClear();
		( useDispatch as unknown as Mock ).mockReturnValue( dispatch );
	} );

	test( 'records the impression in either arm', () => {
		render( { source: 'sheet', arm: 'control', theme: 'assembler', tier: 'free' } );

		expect( dispatch ).toHaveBeenCalledTimes( 1 );
		expect( dispatch ).toHaveBeenCalledWith( {
			name: TRY_THIS_THEME_IMPRESSION_EVENT,
			properties: { source: 'sheet', arm: 'control', theme: 'assembler', tier: 'free' },
		} );
	} );

	test( 'waits for an assignment', () => {
		const { rerender } = render( { source: 'showcase', arm: null } );
		expect( dispatch ).not.toHaveBeenCalled();

		rerender( { source: 'showcase', arm: 'treatment' } );
		expect( dispatch ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'records nothing when the CTA area is not shown', () => {
		render( { source: 'sheet', arm: 'treatment', theme: 'partner-theme', isEnabled: false } );

		expect( dispatch ).not.toHaveBeenCalled();
	} );

	test( "on a sheet, waits for the theme's tier and records once", () => {
		const { rerender } = render( { source: 'sheet', arm: 'treatment', theme: 'assembler' } );
		expect( dispatch ).not.toHaveBeenCalled();

		rerender( { source: 'sheet', arm: 'treatment', theme: 'assembler', tier: 'free' } );
		rerender( { source: 'sheet', arm: 'treatment', theme: 'assembler', tier: 'free' } );
		expect( dispatch ).toHaveBeenCalledTimes( 1 );
		expect( dispatch ).toHaveBeenCalledWith( {
			name: TRY_THIS_THEME_IMPRESSION_EVENT,
			properties: { source: 'sheet', arm: 'treatment', theme: 'assembler', tier: 'free' },
		} );

		rerender( { source: 'sheet', arm: 'treatment', theme: 'lather', tier: 'free' } );
		expect( dispatch ).toHaveBeenCalledTimes( 2 );
	} );
} );
