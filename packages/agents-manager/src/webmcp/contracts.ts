import { NAVIGATION_ITEM_SCHEMA } from '../abilities/edit-entity-record/navigation-item-schema';
import type { Ability } from '@wordpress/abilities';

export const GET_BLOCK_TREE_ABILITY_NAME = 'agents-manager/get-block-tree';
export const GET_EDITOR_STATE_ABILITY_NAME = 'agents-manager/get-editor-state';
export const OPEN_PAGE_ABILITY_NAME = 'agents-manager/open-page';
export const APPLY_BLOCK_EDITS_ABILITY_NAME = 'big-sky/apply-block-edits';
export const SHOW_TEMPLATE_ABILITY_NAME = 'big-sky/show-template';
export const EDIT_ENTITY_RECORD_ABILITY_NAME = 'big-sky/edit-entity-record';
const GET_SITE_INFO_ABILITY_NAME = 'core/get-site-info';
export const WEBMCP_SERVER_ABILITY_NAMES = [
	'wpcom/get-block-schemas',
	'wpcom/get-content-guidelines',
	GET_SITE_INFO_ABILITY_NAME,
] as const;

export type WebMcpServerAbilityName = ( typeof WEBMCP_SERVER_ABILITY_NAMES )[ number ];

export function isWebMcpServerAbilityName( name: string ): name is WebMcpServerAbilityName {
	return ( WEBMCP_SERVER_ABILITY_NAMES as readonly string[] ).includes( name );
}

// A tool's result reaches the browser agent's AI provider, so these fields of an ability's result
// never leave the page.
export const WEBMCP_PRIVATE_FIELDS: Partial< Record< string, readonly string[] > > = {
	[ GET_SITE_INFO_ABILITY_NAME ]: [ 'admin_email' ],
};

// `edit-entity-record` addresses the site record by a sentinel ID.
export const SITE_TITLE_ENTITY = { entityType: 'root', entityName: 'site', recordId: 'site_title' };
export const MENU_ENTITY = { entityType: 'postType', entityName: 'wp_navigation' };

const BLOCK_DATA_SCHEMA = {
	type: 'object',
	properties: {
		clientId: {
			type: 'string',
			description:
				'Existing block ID returned by agents_manager__get_block_tree. Omit for a new block.',
		},
		name: {
			type: 'string',
			description: 'Registered block name, for example core/paragraph.',
		},
		attributes: {
			type: 'object',
			description: 'Complete or partial block attributes to apply.',
		},
		innerBlocks: {
			type: 'array',
			items: { $ref: '#/$defs/blockData' },
		},
	},
	required: [ 'name' ],
	additionalProperties: false,
} as const;

export const APPLY_BLOCK_EDITS_WEBMCP_INPUT_SCHEMA: Record< string, unknown > = {
	type: 'object',
	properties: {
		updates: {
			type: 'array',
			description: 'Existing blocks to update.',
			items: {
				allOf: [
					{ $ref: '#/$defs/blockData' },
					{ type: 'object', required: [ 'clientId', 'name' ] },
				],
			},
		},
		inserts: {
			type: 'array',
			description:
				'New blocks to insert. Use blockMarkup to insert serialized Gutenberg block markup.',
			items: {
				type: 'object',
				properties: {
					parentClientId: {
						type: 'string',
						description:
							'Parent ID returned by agents_manager__get_block_tree. Omit for a root insertion.',
					},
					index: {
						type: 'integer',
						minimum: 0,
						description: 'Zero-based insertion position.',
					},
					block: { $ref: '#/$defs/blockData' },
					blockMarkup: {
						type: 'string',
						description:
							'Serialized Gutenberg block markup, using <!-- wp:name {attributes} --> comment delimiters. All top-level blocks are inserted in order.',
					},
				},
				oneOf: [ { required: [ 'block' ] }, { required: [ 'blockMarkup' ] } ],
				additionalProperties: false,
			},
		},
		deletes: {
			type: 'array',
			description: 'Block IDs returned by agents_manager__get_block_tree to delete.',
			items: { type: 'string' },
		},
		summary: {
			type: 'string',
			description: 'Short description of the changes made.',
		},
	},
	additionalProperties: false,
	$defs: { blockData: BLOCK_DATA_SCHEMA },
};

/** Narrowed because the full ability also creates, deletes and saves records across the site. */
export const EDIT_ENTITY_RECORD_WEBMCP_INPUT_SCHEMA: Record< string, unknown > = {
	type: 'object',
	description:
		'Through this tool, only the title, excerpt and featured image of the post or page open in the editor, the categories and tags of the post open in it, the site title and the items of a navigation menu can change. Creating, deleting or editing any other record is refused. Before changing the open post or page, read it with agents_manager__get_block_tree or agents_manager__get_editor_state.',
	properties: {
		title: {
			type: 'string',
			description: 'New title for the post or page open in the editor.',
		},
		excerpt: {
			type: 'string',
			description: 'New excerpt for the post or page open in the editor.',
		},
		featured_media: {
			type: 'integer',
			minimum: 0,
			description:
				'Attachment ID of an image to set as the featured image of the post or page open in the editor, or 0 to remove it.',
		},
		categories: {
			type: 'array',
			items: { type: 'integer', minimum: 1 },
			description:
				"IDs of existing categories for the post open in the editor, as the list should end up: to add one, include the current ones from agents_manager__get_editor_state. Pages don't have categories.",
		},
		tags: {
			type: 'array',
			items: { type: 'integer', minimum: 1 },
			description:
				"IDs of existing tags for the post open in the editor, as the list should end up: to add one, include the current ones from agents_manager__get_editor_state. Pages don't have tags.",
		},
		siteTitle: {
			type: 'string',
			description: 'New site title, which every Site Title block shows.',
		},
		menuId: {
			type: 'integer',
			minimum: 1,
			description:
				'ID of the navigation menu to change: the ref attribute of a core/navigation block in agents_manager__get_block_tree. Send it with navigationItems.',
		},
		navigationItems: {
			type: 'array',
			items: NAVIGATION_ITEM_SCHEMA,
			description:
				"The menu's items as they should end up. Name each existing item by its label, url or page id, or by its clientId from agents_manager__get_block_tree, read again after each menu edit, which changes those clientIds. An item left out is removed, the list order is the menu order, a labelled item that names none is added, and items nests a submenu.",
		},
	},
	minProperties: 1,
	additionalProperties: false,
};

export function getWebMcpInputSchema( ability: Ability ): Record< string, unknown > | undefined {
	if ( ability.name === APPLY_BLOCK_EDITS_ABILITY_NAME ) {
		return APPLY_BLOCK_EDITS_WEBMCP_INPUT_SCHEMA;
	}

	if ( ability.name === EDIT_ENTITY_RECORD_ABILITY_NAME ) {
		return EDIT_ENTITY_RECORD_WEBMCP_INPUT_SCHEMA;
	}

	return omitPrivateFieldOptions( ability );
}

function omitPrivateFieldOptions( ability: Ability ): Ability[ 'input_schema' ] {
	const privateFields = WEBMCP_PRIVATE_FIELDS[ ability.name ];
	const fields = ability.input_schema?.properties?.fields;

	if ( ! privateFields || ! Array.isArray( fields?.items?.enum ) ) {
		return ability.input_schema;
	}

	return {
		...ability.input_schema,
		properties: {
			...ability.input_schema?.properties,
			fields: {
				...fields,
				items: {
					...fields.items,
					enum: fields.items.enum.filter( ( field: string ) => ! privateFields.includes( field ) ),
				},
			},
		},
	};
}

export function getWebMcpDescription( ability: Ability ): string {
	const description = ability.description || ability.label || ability.name;
	const instructions = ability.meta?.instructions;

	if ( isWebMcpServerAbilityName( ability.name ) && typeof instructions === 'string' ) {
		return `${ description }\n\n${ instructions }`;
	}

	return description;
}
