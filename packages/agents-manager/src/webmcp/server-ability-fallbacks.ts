import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { isRecord } from '../utils/is-record';
import type { Ability } from '@wordpress/abilities';

const BLOCK_TYPE_FIELDS = [
	'name',
	'title',
	'description',
	'attributes',
	'supports',
	'styles',
	'variations',
	'allowed_blocks',
	'parent',
	'ancestor',
];
const BLOCK_NAME_PATTERN = /^[a-z0-9-]+\/[a-z0-9-]+$/;
const BLOCK_TYPE_NOT_REGISTERED = 'Block type not registered';
const GUIDELINE_CATEGORIES = [ 'copy', 'images', 'site', 'additional' ];

const hasErrorCode = ( error: unknown, code: string ) => isRecord( error ) && error.code === code;

async function getBlockSchema( name: string ): Promise< unknown > {
	const notRegistered = { error: BLOCK_TYPE_NOT_REGISTERED, name };

	if ( ! BLOCK_NAME_PATTERN.test( name ) ) {
		return notRegistered;
	}

	try {
		return await apiFetch( {
			path: addQueryArgs( `/wp/v2/block-types/${ name }`, { _fields: BLOCK_TYPE_FIELDS.join() } ),
		} );
	} catch ( error ) {
		if ( hasErrorCode( error, 'rest_block_type_invalid' ) ) {
			return notRegistered;
		}

		throw error;
	}
}

async function getBlockSchemas( input: unknown ): Promise< Record< string, unknown > > {
	const blockNames = isRecord( input ) ? input.block_names : undefined;

	if (
		! Array.isArray( blockNames ) ||
		! blockNames.length ||
		blockNames.some( ( name ) => typeof name !== 'string' )
	) {
		throw new Error( 'block_names must be a non-empty array of block names.' );
	}

	const schemas = await Promise.all( blockNames.map( getBlockSchema ) );

	return Object.fromEntries( blockNames.map( ( name, index ) => [ name, schemas[ index ] ] ) );
}

// The same slugs `wpcom/get-content-guidelines` reads on Simple sites.
async function getContentGuidelines( input: unknown ): Promise< string | null > {
	const { category, block_type: blockType } = isRecord( input ) ? input : {};

	if ( typeof category !== 'string' || ! GUIDELINE_CATEGORIES.includes( category ) ) {
		return null;
	}

	const slug =
		typeof blockType === 'string' && blockType
			? `guideline-block-${ blockType.replace( '/', '_' ) }`
			: `guideline-${ category }`;
	try {
		const [ guideline ] = await apiFetch< { content: { raw: string } }[] >( {
			path: addQueryArgs( '/wp/v2/knowledge', { slug, context: 'edit', _fields: 'content' } ),
		} );

		return guideline?.content.raw.trim() ? guideline.content.raw : null;
	} catch ( error ) {
		// A site on a Jetpack too old for the knowledge posts has no guidelines to read.
		if ( hasErrorCode( error, 'rest_no_route' ) ) {
			return null;
		}

		throw error;
	}
}

/**
 * Stand-ins for the `wpcom/` server tools where the site doesn't serve them, as on Atomic, whose
 * sites don't run the wpcom code that registers them. They read the same data through core's block
 * types and the knowledge posts.
 */
export const SERVER_ABILITY_FALLBACKS: Ability[] = [
	{
		name: 'wpcom/get-block-schemas',
		label: 'Get Block Schemas',
		description: `Returns the schema of each named block as the site registers it: its attributes, with their types, allowed values and defaults; supports, which say what style properties it takes under its style attribute; styles, applied by adding is-style-<name> to className; variations; and the blocks it may contain (allowed_blocks) or sit in (parent, ancestor). A block the site does not register comes back as {"error":"${ BLOCK_TYPE_NOT_REGISTERED }"}: do not use it.`,
		category: 'site-editing',
		input_schema: {
			type: 'object',
			properties: {
				block_names: {
					type: 'array',
					description: 'Block names, for example ["core/heading", "core/paragraph"].',
					items: { type: 'string' },
				},
			},
			required: [ 'block_names' ],
		},
		meta: { annotations: { readonly: true, idempotent: true } },
		callback: getBlockSchemas,
	},
	{
		name: 'wpcom/get-content-guidelines',
		label: 'Get content guidelines',
		description:
			"Returns the site's content guidelines for a category: copy, images, site or additional. With block_type, such as core/image, it returns that block's guidelines instead. It returns null when none are set; then follow the user's instructions.",
		category: 'wpcom',
		input_schema: {
			type: 'object',
			properties: {
				category: {
					type: 'string',
					description: 'The guideline category to retrieve.',
					enum: GUIDELINE_CATEGORIES,
				},
				block_type: {
					type: 'string',
					description: 'Optional block name, such as core/image, for its guidelines.',
				},
			},
			required: [ 'category' ],
		},
		meta: { annotations: { readonly: true, idempotent: true } },
		callback: getContentGuidelines,
	},
];
