import { parse } from '@wordpress/blocks';
import { select } from '@wordpress/data';
import { errorResult } from '../abilities/ability-result';
import { isRecord } from '../utils/is-record';
import {
	APPLY_BLOCK_EDITS_ABILITY_NAME,
	EDIT_ENTITY_RECORD_ABILITY_NAME,
	MENU_ENTITY,
	SHOW_TEMPLATE_ABILITY_NAME,
	SITE_TITLE_ENTITY,
	WEBMCP_PRIVATE_FIELDS,
} from './contracts';
import { withErrorType } from './error-type';
import type { AbilityResult } from '../abilities/types';
import type { Block } from '@wordpress/blocks';

const EDITABLE_POST_TYPES = [ 'post', 'page' ];
const TEXT_FIELDS = [ 'title', 'excerpt', 'siteTitle' ];
const EDITABLE_FIELDS = [
	...TEXT_FIELDS,
	'featured_media',
	'categories',
	'tags',
	'menuId',
	'navigationItems',
];

export type ToolCallContext = {
	knownBlockClientIds: Set< string >;
};

function createInputError( message: string ): Error {
	return withErrorType( 'invalid_input', new Error( message ) );
}

export function getBlockTreeBlocks( result: unknown ): unknown[] | undefined {
	if (
		! isRecord( result ) ||
		! isRecord( result.result ) ||
		! isRecord( result.result.details ) ||
		! Array.isArray( result.result.details.blocks )
	) {
		return undefined;
	}

	return result.result.details.blocks;
}

export function rememberBlockClientIds( result: unknown, context: ToolCallContext ): void {
	const rootBlocks = getBlockTreeBlocks( result );

	if ( ! rootBlocks ) {
		return;
	}

	const visit = ( blocks: unknown ) => {
		if ( ! Array.isArray( blocks ) ) {
			return;
		}

		for ( const block of blocks ) {
			if ( ! isRecord( block ) ) {
				continue;
			}

			if ( typeof block.clientId === 'string' ) {
				context.knownBlockClientIds.add( block.clientId );
			}

			visit( block.innerBlocks );
		}
	};

	context.knownBlockClientIds.clear();
	visit( rootBlocks );
}

function prepareApplyBlockEditsInput(
	input: Record< string, unknown >,
	context: ToolCallContext
): Record< string, unknown > {
	const toBlockData = ( block: Block ): Record< string, unknown > => ( {
		name: block.name,
		attributes: block.attributes,
		...( block.innerBlocks.length ? { innerBlocks: block.innerBlocks.map( toBlockData ) } : {} ),
	} );
	const inserts = Array.isArray( input.inserts )
		? input.inserts.flatMap( ( insert ) => {
				if ( ! isRecord( insert ) || typeof insert.blockMarkup !== 'string' ) {
					return [ insert ];
				}

				const blocks = parse( insert.blockMarkup );
				if ( blocks.length === 0 ) {
					throw createInputError(
						'The supplied blockMarkup did not contain any Gutenberg blocks.'
					);
				}

				const { blockMarkup: _blockMarkup, block: _block, ...placement } = insert;

				// `big-sky/apply-block-edits` inserts at index 0 by default, so without an index here
				// each block would land above the one before it.
				const firstIndex = typeof placement.index === 'number' ? placement.index : 0;

				return blocks.map( ( block, offset ) => ( {
					...placement,
					index: firstIndex + offset,
					block: toBlockData( block ),
				} ) );
			} )
		: undefined;
	const reverseMap = Object.fromEntries(
		Array.from( context.knownBlockClientIds, ( clientId ) => [ clientId, clientId ] )
	);

	return {
		...( Array.isArray( input.updates ) ? { updates: input.updates } : {} ),
		...( inserts ? { inserts } : {} ),
		...( Array.isArray( input.deletes ) ? { deletes: input.deletes } : {} ),
		...( typeof input.summary === 'string' ? { summary: input.summary } : {} ),
		reverseMap,
	};
}

/**
 * Targets the open post, the site title and an existing menu, so the WebMCP tool can never reach the
 * full ability's creates, deletes and other site-wide edits.
 */
function prepareEditEntityRecordInput(
	input: Record< string, unknown >
): Record< string, unknown > {
	const unknownFields = Object.keys( input ).filter( ( key ) => ! EDITABLE_FIELDS.includes( key ) );

	if ( unknownFields.length ) {
		throw createInputError(
			`Unknown field: ${ unknownFields.join( ', ' ) }. Use ${ EDITABLE_FIELDS.join( ', ' ) } only.`
		);
	}

	if ( TEXT_FIELDS.some( ( field ) => field in input && typeof input[ field ] !== 'string' ) ) {
		throw createInputError( 'title, excerpt and siteTitle must be strings.' );
	}

	const { siteTitle, menuId, navigationItems, ...record } = input;
	const editEntities = [];

	if ( Object.keys( record ).length ) {
		const editor = select( 'core/editor' ) as
			| {
					getCurrentPostType?: () => string | undefined;
					getCurrentPostId?: () => number | string | undefined;
			  }
			| undefined;
		const postType = editor?.getCurrentPostType?.();
		const postId = editor?.getCurrentPostId?.();

		if ( ! postType || ! EDITABLE_POST_TYPES.includes( postType ) || postId == null ) {
			throw withErrorType(
				'no_page_open',
				new Error( 'The editor does not have a post or page open.' )
			);
		}

		editEntities.push( { entityType: 'postType', entityName: postType, recordId: postId, record } );
	}

	if ( siteTitle !== undefined ) {
		editEntities.push( { ...SITE_TITLE_ENTITY, record: { title: siteTitle } } );
	}

	if ( menuId !== undefined || navigationItems !== undefined ) {
		if (
			typeof menuId !== 'number' ||
			! Number.isInteger( menuId ) ||
			menuId < 1 ||
			navigationItems === undefined
		) {
			throw createInputError( 'Send menuId, a positive integer, together with navigationItems.' );
		}

		editEntities.push( { ...MENU_ENTITY, recordId: menuId, record: { navigationItems } } );
	}

	if ( ! editEntities.length ) {
		throw createInputError(
			'Provide a title, an excerpt, a featured_media, categories, tags, a siteTitle, or a menuId with navigationItems.'
		);
	}

	return { editEntities };
}

export function prepareToolInput(
	abilityName: string,
	input: Record< string, unknown >,
	context: ToolCallContext
): Record< string, unknown > {
	if ( abilityName === APPLY_BLOCK_EDITS_ABILITY_NAME ) {
		return prepareApplyBlockEditsInput( input, context );
	}

	if ( abilityName === EDIT_ENTITY_RECORD_ABILITY_NAME ) {
		return prepareEditEntityRecordInput( input );
	}

	return input;
}

/**
 * Takes any thrown value, because a failed REST request rejects with a plain object. The reason is
 * the `message` too: the default one says to try again, which could repeat an action that already ran.
 */
export function toErrorResult( error: unknown ): AbilityResult {
	const reason =
		isRecord( error ) && typeof error.message === 'string' ? error.message : String( error );

	return errorResult( reason, reason );
}

/**
 * Keeps the ability's private fields out of its result, and points `show-template`'s Big Sky next
 * step at the WebMCP block-tree tool.
 */
export function adaptToolResult( abilityName: string, result: unknown ): unknown {
	const publicResult = omitPrivateFields( abilityName, result );

	return abilityName === SHOW_TEMPLATE_ABILITY_NAME
		? toWebMcpToolNames( publicResult )
		: publicResult;
}

function omitPrivateFields( abilityName: string, result: unknown ): unknown {
	const privateFields = WEBMCP_PRIVATE_FIELDS[ abilityName ];

	if ( ! privateFields || ! isRecord( result ) ) {
		return result;
	}

	return Object.fromEntries(
		Object.entries( result ).filter( ( [ key ] ) => ! privateFields.includes( key ) )
	);
}

function toWebMcpToolNames( value: unknown ): unknown {
	if ( typeof value === 'string' ) {
		return value.replaceAll( 'big_sky__get_page_structure', 'agents_manager__get_block_tree' );
	}

	if ( Array.isArray( value ) ) {
		return value.map( toWebMcpToolNames );
	}

	if ( isRecord( value ) ) {
		return Object.fromEntries(
			Object.entries( value ).map( ( [ key, item ] ) => [ key, toWebMcpToolNames( item ) ] )
		);
	}

	return value;
}
