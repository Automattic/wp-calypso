import { createBlock, registerBlockType } from '@wordpress/blocks';
import { vi } from 'vitest';
import { getBlock } from '../../../utils/editor-blocks';
import {
	captureTargets,
	getEditedClientIds,
	getValidationDetails,
	haveBlocksChanged,
} from '../validation-details';
import type { EditorBlock, PageBlocks } from '../../../utils/editor-blocks';
import type { BlockEdits, BlockUpdate } from '../types';
import type { BlockAttribute } from '@wordpress/blocks';

vi.mock( '../../../utils/editor-blocks', () => ( { getBlock: vi.fn() } ) );

const block = (
	clientId: string,
	name: string,
	attributes: Record< string, unknown > = {},
	innerBlocks: EditorBlock[] = []
): EditorBlock => ( { clientId, name, attributes, innerBlocks } );

const paragraph = ( content: string ) => block( 'paragraph', 'core/paragraph', { content } );

const page = ( blocks: EditorBlock[], templateParts: PageBlocks[ 'templateParts' ] = [] ) => ( {
	blocks,
	templateParts,
} );

const edits = ( partial: Partial< BlockEdits > ): BlockEdits => ( {
	updates: [],
	inserts: [],
	deletes: [],
	...partial,
} );

const contentUpdate = ( content: string ): BlockUpdate => ( {
	clientId: 'para',
	name: 'core/paragraph',
	attributes: { content },
} );

const shortIds: Record< string, string > = { para: 'paragraph', btn: 'button' };
const resolve = ( id: string ) => shortIds[ id ] ?? id;

const withEditorBlocks = ( ...blocks: EditorBlock[] ) =>
	vi
		.mocked( getBlock )
		.mockImplementation( ( clientId ) => blocks.find( ( item ) => item.clientId === clientId ) );

const listBlocks = ( { blocks, templateParts }: PageBlocks ) => [
	...blocks,
	...templateParts.flatMap( ( part ) => part.blocks ),
];

/**
 * Captures before the edits, as the callback does, then validates against the
 * page after them. The editor serves the page lists unless `editorBefore` /
 * `editorAfter` say otherwise; `resolveAfter` is the resolver the apply left.
 */
function validate(
	requested: BlockEdits,
	before: PageBlocks,
	after: PageBlocks,
	{
		recoveredTargetIds = [] as string[],
		editorBefore = listBlocks( before ),
		editorAfter = listBlocks( after ),
		resolveAfter = resolve,
	} = {}
) {
	withEditorBlocks( ...editorBefore );

	const capturedTargets = captureTargets( requested, resolve );

	withEditorBlocks( ...editorAfter );

	return getValidationDetails( {
		edits: requested,
		resolve: resolveAfter,
		before,
		after,
		capturedTargets,
		recoveredTargetIds: new Set( recoveredTargetIds ),
	} );
}

beforeAll( () => {
	const richText: BlockAttribute = { type: 'rich-text' };
	const attributesByName: Record< string, Record< string, BlockAttribute > > = {
		'core/paragraph': { content: richText },
		'core/heading': { content: richText, level: { type: 'number', default: 2 } },
		'core/button': { url: { type: 'string' }, text: richText },
		// `createBlock` falls back to it for a type that is not registered.
		'core/missing': {},
	};

	Object.entries( attributesByName ).forEach( ( [ name, attributes ] ) =>
		registerBlockType( name, { apiVersion: 3, title: name, category: 'text', attributes } )
	);
} );

beforeEach( () => {
	vi.clearAllMocks();
	withEditorBlocks();
} );

describe( 'captureTargets', () => {
	it( 'keeps a copy of each target under the id the agent sent, and only the id of a target that names no block', () => {
		const button = block( 'button', 'core/button', { style: { color: 'red' } } );
		withEditorBlocks( button );

		const targets = captureTargets( edits( { deletes: [ 'btn', 'missing' ] } ), resolve );

		expect( targets.get( 'btn' ) ).toEqual( {
			resolvedClientId: 'button',
			beforeBlock: { clientId: 'button', name: 'core/button', attributes: button.attributes },
		} );
		expect( targets.get( 'btn' )?.beforeBlock?.attributes ).not.toBe( button.attributes );
		expect( targets.get( 'missing' ) ).toEqual( { resolvedClientId: 'missing' } );
	} );
} );

describe( 'haveBlocksChanged', () => {
	const header = ( content: string ) => [ { slug: 'header', blocks: [ paragraph( content ) ] } ];

	it( 'sees a change inside a template part, and none between equal states', () => {
		expect( haveBlocksChanged( page( [], header( 'A' ) ), page( [], header( 'B' ) ) ) ).toBe(
			true
		);
		expect( haveBlocksChanged( page( [], header( 'A' ) ), page( [], header( 'A' ) ) ) ).toBe(
			false
		);
	} );
} );

describe( 'getEditedClientIds', () => {
	it( 'resolves each updated block once and drops an id that names no block', () => {
		withEditorBlocks( paragraph( 'A' ) );
		const requested = edits( {
			updates: [
				contentUpdate( 'A' ),
				contentUpdate( 'B' ),
				{ ...contentUpdate( 'C' ), clientId: 'missing' },
			],
		} );

		expect( getEditedClientIds( requested, resolve ) ).toEqual( [ 'paragraph' ] );
	} );
} );

describe( 'getValidationDetails', () => {
	it( 'reports a content change with the text the page now shows', () => {
		const details = validate(
			edits( { updates: [ contentUpdate( '<strong>After</strong> text' ) ] } ),
			page( [ paragraph( 'Before' ) ] ),
			page( [ paragraph( '<strong>After</strong> text' ) ] )
		);

		expect( details ).toEqual( {
			appliedOperations: { addedCount: 0, removedCount: 0, modifiedCount: 1 },
			attributeResults: [
				{
					blockName: 'core/paragraph',
					requestedClientId: 'para',
					resolvedClientId: 'paragraph',
					path: 'content',
					requested: '<strong>After</strong> text',
					before: 'Before',
					after: '<strong>After</strong> text',
					status: 'changed',
				},
			],
			contentTextSnapshot: 'After text',
		} );
	} );

	it.each( [
		[ 'already-satisfied', 'Same', 'Same', 'Same' ],
		[ 'unchanged', 'Old', 'Old', 'New' ],
		[ 'mismatch', 'Old', 'Other', 'New' ],
		[ 'missing-after-apply', 'Old', null, 'New' ],
		[ 'unresolved', null, null, 'New' ],
	] )(
		'marks an attribute `%s` when the page had %o, shows %o and %o was requested',
		( status, before, after, requested ) => {
			const details = validate(
				edits( { updates: [ contentUpdate( requested ) ] } ),
				page( before === null ? [] : [ paragraph( before ) ] ),
				page( after === null ? [] : [ paragraph( after ) ] )
			);

			expect( details.attributeResults ).toEqual( [ expect.objectContaining( { status } ) ] );
		}
	);

	it.each( [
		[ 'changed', { content: 'Tom & Jerry' }, 'Tom & Jerry' ],
		[ 'changed', { level: null }, 'Tom & Jerry' ],
		[ 'mismatch', { content: 'Tom & Jerry' }, 'Tom & Spike' ],
		[ 'mismatch', { align: 'wide' }, 'Tom & Jerry' ],
	] )(
		'marks an attribute `%s` when a type change requested %o and created a heading with %o',
		( status, attributes, content ) => {
			const heading = createBlock( 'core/heading', { content } );

			const details = validate(
				edits( { updates: [ { clientId: 'para', name: 'core/heading', attributes } ] } ),
				page( [ block( 'paragraph', 'core/paragraph', { content: 'Old', align: 'left' } ) ] ),
				page( [ heading ] ),
				{ resolveAfter: () => heading.clientId }
			);

			expect( details.attributeResults ).toEqual( [ expect.objectContaining( { status } ) ] );
		}
	);

	it( 'reports only the last of two requests for the same attribute, and every other attribute', () => {
		const first = { ...contentUpdate( 'First' ), attributes: { content: 'First', align: 'wide' } };

		const details = validate(
			edits( { updates: [ first, contentUpdate( 'Last' ) ] } ),
			page( [ paragraph( 'Old' ) ] ),
			page( [ paragraph( 'Last' ) ] )
		);

		expect( details.attributeResults ).toEqual( [
			expect.objectContaining( { path: 'align', status: 'unchanged' } ),
			expect.objectContaining( { path: 'content', requested: 'Last', status: 'changed' } ),
		] );
	} );

	it( 'counts an edit deep in a tree once, not once per ancestor', () => {
		const tree = ( content: string ) =>
			block( 'group', 'core/group', {}, [
				block( 'column', 'core/column', {}, [ paragraph( content ) ] ),
			] );
		const details = validate(
			edits( { updates: [ contentUpdate( 'After' ) ] } ),
			page( [ tree( 'Before' ) ] ),
			page( [ tree( 'After' ) ] )
		);

		expect( details.appliedOperations ).toEqual( {
			addedCount: 0,
			removedCount: 0,
			modifiedCount: 1,
		} );
	} );

	it( 'tells a removed delete target from one still present and one that never existed', () => {
		const gone = block( 'gone', 'core/paragraph' );
		const stuck = block( 'stuck', 'core/button' );

		const details = validate(
			edits( { deletes: [ 'gone', 'stuck', 'missing' ] } ),
			page( [ gone, stuck ] ),
			page( [ stuck ] )
		);

		expect( details ).toEqual( {
			appliedOperations: { addedCount: 0, removedCount: 1, modifiedCount: 0 },
			unresolvedTargets: [
				{
					operation: 'delete',
					requestedClientId: 'missing',
					resolvedClientId: 'missing',
					reason: 'not-found',
				},
			],
			deleteResults: [
				{
					requestedClientId: 'gone',
					resolvedClientId: 'gone',
					blockName: 'core/paragraph',
					status: 'removed',
				},
				{
					requestedClientId: 'stuck',
					resolvedClientId: 'stuck',
					blockName: 'core/button',
					status: 'still-present',
				},
				{ requestedClientId: 'missing', resolvedClientId: 'missing', status: 'unresolved' },
			],
		} );
	} );

	// The block-editing agent reorders top-level blocks through a `core/post-content`
	// parent the post editor does not have; the apply recovers that (AI-1133).
	it( 'leaves a recovered update target out of the unresolved list, but not a delete of the same id', () => {
		const heading = block( 'heading', 'core/heading' );
		const requested = edits( {
			updates: [ { clientId: 'core/post-content', name: 'core/post-content' } ],
			deletes: [ 'core/post-content' ],
		} );

		const details = validate(
			requested,
			page( [ heading, paragraph( 'A' ) ] ),
			page( [ paragraph( 'A' ), heading ] ),
			{ recoveredTargetIds: [ 'core/post-content' ] }
		);

		expect( details.unresolvedTargets ).toEqual( [
			expect.objectContaining( { operation: 'delete', requestedClientId: 'core/post-content' } ),
		] );
	} );

	it.each( [
		[ 'the page', ( blocks: EditorBlock[] ) => page( blocks ) ],
		[ 'a template part', ( blocks: EditorBlock[] ) => page( [], [ { slug: 'header', blocks } ] ) ],
	] )( 'counts a bare reorder at the root of %s as one modification', ( _, build ) => {
		const heading = block( 'heading', 'core/heading' );

		const details = validate(
			edits( { updates: [ { clientId: 'core/post-content', name: 'core/post-content' } ] } ),
			build( [ heading, paragraph( 'A' ) ] ),
			build( [ paragraph( 'A' ), heading ] ),
			{ recoveredTargetIds: [ 'core/post-content' ] }
		);

		expect( details.appliedOperations ).toEqual( {
			addedCount: 0,
			removedCount: 0,
			modifiedCount: 1,
		} );
	} );

	it( 'flags a requested attribute the block type does not register', () => {
		const update = { ...contentUpdate( 'A' ), attributes: { content: 'A', align: 'wide' } };

		const details = validate(
			edits( { updates: [ update ] } ),
			page( [ paragraph( 'A' ) ] ),
			page( [ paragraph( 'A' ) ] )
		);

		expect( details.unsupportedAttributes ).toEqual( [
			{
				blockName: 'core/paragraph',
				requestedClientId: 'para',
				path: 'align',
				reason: 'not-registered-attribute',
			},
		] );
	} );

	it( 'reads a replaced block under the clientId the resolver gives after the apply', () => {
		const details = validate(
			edits( {
				updates: [ { clientId: 'btn', name: 'core/button', attributes: { url: 'new' } } ],
			} ),
			page( [ block( 'button', 'core/button', { url: 'old' } ) ] ),
			page( [ block( 'button-2', 'core/button', { url: 'new' } ) ] ),
			{ resolveAfter: ( id ) => ( id === 'btn' ? 'button-2' : id ) }
		);

		expect( details.appliedOperations ).toEqual( {
			addedCount: 1,
			removedCount: 1,
			modifiedCount: 0,
		} );
		expect( details.attributeResults ).toEqual( [
			expect.objectContaining( {
				resolvedClientId: 'button-2',
				before: 'old',
				after: 'new',
				status: 'changed',
			} ),
		] );
	} );

	// A block the template holds outside the page's roots, such as a `core/post-title`.
	it( 'reads a target the page lists do not hold from the editor', () => {
		const details = validate(
			edits( {
				updates: [ { clientId: 'title', name: 'core/post-title', attributes: { level: 1 } } ],
			} ),
			page( [] ),
			page( [] ),
			{
				editorBefore: [ block( 'title', 'core/post-title', { level: 2 } ) ],
				editorAfter: [ block( 'title', 'core/post-title', { level: 1 } ) ],
			}
		);

		expect( details ).toEqual( {
			appliedOperations: { addedCount: 0, removedCount: 0, modifiedCount: 0 },
			attributeResults: [
				expect.objectContaining( { path: 'level', before: 2, after: 1, status: 'changed' } ),
			],
		} );
	} );

	it( 'lists ten applied attributes, then counts the rest for each block', () => {
		const spacing = { top: '1px', right: '2px', bottom: '3px', left: '4px' };
		const style = {
			spacing: { padding: spacing, margin: spacing },
			color: { text: '#111111', background: '#eeeeee' },
		};
		const attributesById = {
			first: { style },
			second: { url: 'new', text: 'New' },
			third: { text: 'New' },
		};
		const ids = Object.keys( attributesById );

		const details = validate(
			edits( {
				updates: Object.entries( attributesById ).map( ( [ clientId, attributes ] ) => ( {
					clientId,
					name: 'core/button',
					attributes,
				} ) ),
			} ),
			page( ids.map( ( id ) => block( id, 'core/button' ) ) ),
			page(
				Object.entries( attributesById ).map( ( [ id, attributes ] ) =>
					block( id, 'core/button', attributes )
				)
			)
		);

		expect( details.appliedOperations.modifiedCount ).toBe( 3 );
		expect( details.attributeResults?.map( ( result ) => result.requestedClientId ) ).toEqual(
			Array( 10 ).fill( 'first' )
		);
		expect( details.moreAppliedAttributes ).toEqual( [
			{ requestedClientId: 'second', count: 2 },
			{ requestedClientId: 'third', count: 1 },
		] );
	} );

	it( 'lists a failed attribute past the tenth, with the `url` of its block', () => {
		const paragraphs = Array.from( { length: 10 }, ( _, index ) => `p${ index }` );
		const buildPage = ( content: string, cover: Record< string, unknown > ) =>
			page( [
				...paragraphs.map( ( id ) => block( id, 'core/paragraph', { content } ) ),
				block( 'cover', 'core/cover', cover ),
			] );

		const details = validate(
			edits( {
				updates: [
					...paragraphs.map( ( clientId ) => ( { ...contentUpdate( 'New' ), clientId } ) ),
					{
						clientId: 'cover',
						name: 'core/cover',
						attributes: { url: 'new.jpg', alt: 'New', customOverlayColor: '#505050' },
					},
				],
			} ),
			buildPage( 'Old', { url: 'old.jpg', customOverlayColor: '#000000' } ),
			buildPage( 'New', { url: 'new.jpg', alt: 'New', customOverlayColor: '#5b5b5b' } )
		);

		expect( details.attributeResults?.slice( 10 ) ).toEqual( [
			expect.objectContaining( { path: 'url', status: 'changed' } ),
			expect.objectContaining( { path: 'customOverlayColor', status: 'mismatch' } ),
		] );
		expect( details.moreAppliedAttributes ).toEqual( [ { requestedClientId: 'cover', count: 1 } ] );
	} );

	it( 'lists every delete, missing target and unsupported attribute', () => {
		const ids = Array.from( { length: 12 }, ( _, index ) => `p${ index }` );
		const updates = ids.map( ( id ) => ( {
			clientId: `missing-${ id }`,
			name: 'core/paragraph',
			attributes: { align: 'wide' },
		} ) );

		const details = validate(
			edits( { updates, deletes: ids } ),
			page( ids.map( ( id ) => block( id, 'core/paragraph' ) ) ),
			page( [] )
		);

		expect( details.deleteResults ).toHaveLength( 12 );
		expect( details.unresolvedTargets ).toHaveLength( 12 );
		expect( details.unsupportedAttributes ).toHaveLength( 12 );
	} );

	it( 'cuts a string at 300 characters', () => {
		const longText = 'x'.repeat( 400 );
		const blocks = [ paragraph( longText ) ];

		const details = validate(
			edits( { updates: [ contentUpdate( longText ) ] } ),
			page( blocks ),
			page( blocks )
		);

		expect( details.attributeResults?.[ 0 ].after ).toBe( `${ 'x'.repeat( 300 ) }…` );
		expect( details.contentTextSnapshot ).toHaveLength( 301 );
	} );
} );
