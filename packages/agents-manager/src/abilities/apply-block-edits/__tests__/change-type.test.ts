import { vi } from 'vitest';
import { getBlock, getBlockParents, getBlocks } from '../../../utils/editor-blocks';
import { getChangeType, getEditedMenuIds, getMenuIdShowingNoItems } from '../change-type';
import type { EditorBlock } from '../../../utils/editor-blocks';
import type { BlockEdits, BlockUpdate } from '../types';

vi.mock( '../../../utils/editor-blocks', () => ( {
	getBlock: vi.fn(),
	getBlockParents: vi.fn(),
	getBlocks: vi.fn(),
} ) );
vi.mock( '@wordpress/core-data', () => ( { store: 'core' } ) );
vi.mock( '@wordpress/data', () => ( {
	select: vi.fn(),
	dispatch: vi.fn(),
	resolveSelect: vi.fn(),
} ) );
vi.mock( '@wordpress/blocks', () => ( {
	createBlock: vi.fn(),
	getBlockTypes: vi.fn( () => [] ),
	parse: vi.fn(),
	serialize: vi.fn(),
} ) );
vi.mock( '../../../utils/site-metadata', () => ( { getSiteMetadata: vi.fn( () => ( {} ) ) } ) );

const edits = ( partial: Partial< BlockEdits > ): BlockEdits => ( {
	updates: [],
	inserts: [],
	deletes: [],
	...partial,
} );

const contentUpdate: BlockUpdate = {
	clientId: 'para',
	name: 'core/paragraph',
	attributes: { content: 'After' },
};

beforeEach( () => vi.resetAllMocks() );

describe( 'getChangeType', () => {
	it.each( [
		[ 'one text attribute per update', { updates: [ contentUpdate ] }, 'text-content' ],
		[
			'a `label` with the children left as they are',
			{ updates: [ { ...contentUpdate, attributes: { label: 'Go' }, innerBlocks: [] } ] },
			'text-content',
		],
		[
			'a text attribute beside another one',
			{ updates: [ { ...contentUpdate, attributes: { content: 'After', className: 'x' } } ] },
			'other',
		],
		[
			'a text attribute with a reorder of the children',
			{
				updates: [
					{ ...contentUpdate, innerBlocks: [ { clientId: 'child', name: 'core/paragraph' } ] },
				],
			},
			'other',
		],
		[
			'a text update with a delete beside it',
			{ updates: [ contentUpdate ], deletes: [ 'gone' ] },
			'other',
		],
		[
			'a text update with custom CSS beside it',
			{ updates: [ contentUpdate ], customCSS: '' },
			'other',
		],
		[ 'no update at all', { inserts: [ { block: { name: 'core/group' } } ] }, 'other' ],
	] )( 'is `%s` for %s', ( _, partial, expected ) => {
		expect( getChangeType( edits( partial ) ) ).toBe( expected );
	} );
} );

describe( 'getEditedMenuIds', () => {
	const blocks: Record< string, EditorBlock > = {
		nav: { clientId: 'nav', name: 'core/navigation', attributes: { ref: 19 }, innerBlocks: [] },
		link: { clientId: 'link', name: 'core/navigation-link', attributes: {}, innerBlocks: [] },
		sub: { clientId: 'sub', name: 'core/navigation-submenu', attributes: {}, innerBlocks: [] },
		inline: { clientId: 'inline', name: 'core/navigation', attributes: {}, innerBlocks: [] },
		para: { clientId: 'para', name: 'core/paragraph', attributes: {}, innerBlocks: [] },
	};
	const parents: Record< string, string[] > = { link: [ 'nav' ], sub: [ 'nav', 'link' ] };
	const resolve = ( id: string ) => ( id === 'short-link' ? 'link' : id );

	beforeEach( () => {
		vi.mocked( getBlock ).mockImplementation( ( clientId ) => blocks[ clientId ] );
		vi.mocked( getBlockParents ).mockImplementation( ( clientId ) => parents[ clientId ] ?? [] );
	} );

	// The menu's record holds its items, so each target is traced to the
	// `core/navigation` it sits in; the block's own attributes are the page's.
	it.each( [
		[
			'an update inside a saved menu',
			{ updates: [ { ...contentUpdate, clientId: 'short-link' } ] },
		],
		[ 'a delete inside a saved menu', { deletes: [ 'sub' ] } ],
		[
			'an insert under a saved menu, at any depth',
			{ inserts: [ { parentClientId: 'link', block: { name: 'core/navigation-link' } } ] },
		],
		[
			'an update listing the items of a saved menu',
			{ updates: [ { ...contentUpdate, clientId: 'nav', innerBlocks: [ { clientId: 'link' } ] } ] },
		],
	] )( 'names the menu for %s', ( _, partial ) => {
		expect( getEditedMenuIds( edits( partial ), resolve ) ).toEqual( [ 19 ] );
	} );

	it.each( [
		[
			"the navigation block's own attributes",
			{ updates: [ { ...contentUpdate, clientId: 'nav' } ] },
		],
		[ 'an inline navigation', { inserts: [ { parentClientId: 'inline', block: { name: 'x' } } ] } ],
		[ 'blocks outside any menu', { updates: [ contentUpdate ], deletes: [ 'missing' ] } ],
	] )( 'names no menu for %s', ( _, partial ) => {
		expect( getEditedMenuIds( edits( partial ), resolve ) ).toEqual( [] );
	} );

	it( 'names a menu once, however many edits reach it', () => {
		const partial = {
			updates: [ { ...contentUpdate, clientId: 'short-link' } ],
			deletes: [ 'sub' ],
		};

		expect( getEditedMenuIds( edits( partial ), resolve ) ).toEqual( [ 19 ] );
	} );
} );

describe( 'getMenuIdShowingNoItems', () => {
	const navigation = ( clientId: string, ref?: number ): EditorBlock => ( {
		clientId,
		name: 'core/navigation',
		attributes: ref ? { ref } : {},
		innerBlocks: [],
	} );
	const blocks: Record< string, EditorBlock > = {
		empty: navigation( 'empty', 19 ),
		filled: navigation( 'filled', 20 ),
		inline: navigation( 'inline' ),
		link: { clientId: 'link', name: 'core/navigation-link', attributes: {}, innerBlocks: [] },
		pattern: { clientId: 'pattern', name: 'core/block', attributes: { ref: 7 }, innerBlocks: [] },
	};
	const insertUnder = ( parentClientId?: string ) =>
		edits( { inserts: [ { parentClientId, block: { name: 'core/navigation-link' } } ] } );
	const resolve = ( id: string ) => ( id === 'short-empty' ? 'empty' : id );

	beforeEach( () => {
		vi.mocked( getBlock ).mockImplementation( ( clientId ) => blocks[ clientId ] );
		vi.mocked( getBlocks ).mockImplementation( ( clientId ) =>
			clientId === 'filled' ? [ blocks.link ] : []
		);
	} );

	it( 'names a saved menu an insert lands in while the editor shows none of its items', () => {
		expect( getMenuIdShowingNoItems( insertUnder( 'short-empty' ), resolve ) ).toBe( 19 );
	} );

	it( 'names that menu after an insert under an inline navigation', () => {
		const batch = edits( {
			inserts: [ ...insertUnder( 'inline' ).inserts, ...insertUnder( 'empty' ).inserts ],
		} );

		expect( getMenuIdShowingNoItems( batch, resolve ) ).toBe( 19 );
	} );

	it.each( [
		[ 'a saved menu the editor shows items of', 'filled' ],
		[ 'an inline navigation', 'inline' ],
		[ 'a menu item', 'link' ],
		[ 'a synced pattern, which has a ref too', 'pattern' ],
		[ 'the page root', undefined ],
	] )( 'names no menu for an insert under %s', ( _, parentClientId ) => {
		expect( getMenuIdShowingNoItems( insertUnder( parentClientId ), resolve ) ).toBeUndefined();
	} );
} );
