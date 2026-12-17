import { dispatch, select, subscribe } from '@wordpress/data';
import { type Mock, vi } from 'vitest';
import {
	editGlobalStyles,
	getEditedGlobalStyles,
	waitForEditedGlobalStyles,
	waitForMergedGlobalStyles,
} from '../global-styles';

vi.mock( '@wordpress/core-data', () => ( { store: 'core' } ) );
vi.mock( '@wordpress/data', () => ( {
	dispatch: vi.fn(),
	select: vi.fn(),
	subscribe: vi.fn( () => () => {} ),
} ) );

const RECORD = { settings: { color: {} }, styles: {} };

function mockCore( {
	globalStylesId = 'global-styles-1',
	record = RECORD as unknown,
	themeRecord = RECORD as unknown,
	store = true,
}: {
	globalStylesId?: string | null;
	record?: unknown;
	themeRecord?: unknown;
	store?: boolean;
} = {} ) {
	( select as Mock ).mockReturnValue(
		store
			? {
					__experimentalGetCurrentGlobalStylesId: () => globalStylesId,
					__experimentalGetCurrentThemeBaseGlobalStyles: () => themeRecord,
					getEditedEntityRecord: () => record,
				}
			: undefined
	);
}

beforeEach( () => vi.clearAllMocks() );

describe( 'getEditedGlobalStyles', () => {
	it( 'reads the edited record under its id', () => {
		mockCore();

		expect( getEditedGlobalStyles() ).toEqual( { id: 'global-styles-1', record: RECORD } );
	} );

	it.each( [
		[ 'no core-data store', { store: false } ],
		[ 'no global styles id', { globalStylesId: null } ],
		[ 'an unresolved record', { record: false } ],
	] )( 'reads %s as unavailable', ( _case, options ) => {
		mockCore( options );

		expect( getEditedGlobalStyles() ).toBeUndefined();
	} );
} );

describe( 'editGlobalStyles', () => {
	it( 'edits outside the undo stack', () => {
		const editEntityRecord = vi.fn();
		( dispatch as Mock ).mockReturnValue( { editEntityRecord } );

		editGlobalStyles( 'global-styles-1', RECORD );

		expect( editEntityRecord ).toHaveBeenCalledWith(
			'root',
			'globalStyles',
			'global-styles-1',
			RECORD,
			{ undoIgnore: true }
		);
	} );

	it( 'throws without a store', () => {
		( dispatch as Mock ).mockReturnValue( undefined );

		expect( () => editGlobalStyles( 'global-styles-1', RECORD ) ).toThrow(
			'Global styles are unavailable to edit.'
		);
	} );
} );

describe( 'waitForEditedGlobalStyles', () => {
	beforeEach( () => vi.useFakeTimers() );
	afterEach( () => vi.useRealTimers() );

	it( 'resolves with the record at once when it is loaded', async () => {
		mockCore();

		await expect( waitForEditedGlobalStyles() ).resolves.toEqual( {
			id: 'global-styles-1',
			record: RECORD,
		} );
	} );

	it( 'gives up after the timeout', async () => {
		mockCore( { record: false } );

		const waiting = waitForEditedGlobalStyles();
		vi.advanceTimersByTime( 10000 );

		await expect( waiting ).resolves.toBeUndefined();
	} );
} );

describe( 'waitForMergedGlobalStyles', () => {
	beforeEach( () => vi.useFakeTimers() );
	afterEach( () => vi.useRealTimers() );

	// As the editor merges them: a preset origin the user set replaces the theme's, a border
	// merges by key, and a background image replaces the theme's.
	it( "puts the user's edited styles over the theme's", async () => {
		mockCore( {
			themeRecord: {
				settings: { color: { palette: { default: [ 'black' ], theme: [ 'theme-1' ] } } },
				styles: {
					color: { text: '#000', background: '#fff' },
					border: { radius: '4px' },
					background: { backgroundImage: { id: 1, url: 'theme.jpg' } },
				},
			},
			record: {
				settings: { color: { palette: { theme: [ 'user-1' ] } } },
				styles: {
					color: { text: '#111' },
					border: { width: '2px' },
					background: { backgroundImage: { url: 'user.jpg' } },
				},
			},
		} );

		await expect( waitForMergedGlobalStyles() ).resolves.toEqual( {
			settings: { color: { palette: { default: [ 'black' ], theme: [ 'user-1' ] } } },
			styles: {
				color: { text: '#111', background: '#fff' },
				border: { radius: '4px', width: '2px' },
				background: { backgroundImage: { url: 'user.jpg' } },
			},
		} );
	} );

	it.each( [
		[ "the user's styles", { record: false } ],
		[ "the theme's styles", { themeRecord: null } ],
	] )( 'waits for %s to load', async ( _, notLoaded ) => {
		mockCore( notLoaded );

		const waiting = waitForMergedGlobalStyles();
		mockCore();
		vi.mocked( subscribe ).mock.calls[ 0 ][ 0 ]();

		await expect( waiting ).resolves.toEqual( RECORD );
	} );

	it( "gives up when the theme's styles don't load in time", async () => {
		mockCore( { themeRecord: null } );

		const waiting = waitForMergedGlobalStyles();
		vi.advanceTimersByTime( 10000 );

		await expect( waiting ).resolves.toBeUndefined();
	} );
} );
