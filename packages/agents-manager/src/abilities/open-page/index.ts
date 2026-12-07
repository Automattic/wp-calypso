import { __ } from '@wordpress/i18n';
import { BIG_SKY_ABILITY_CATEGORY } from '../constants';
import { openPageCallback } from './callback';
import type { Ability } from '@wordpress/abilities';

/** For WebMCP. The chat has `editor-navigate`, which saves everything first. */
export const openPageAbility: Ability = {
	name: 'agents-manager/open-page',
	label: __( 'Open page', __i18n_text_domain__ ),
	category: BIG_SKY_ABILITY_CATEGORY,
	description:
		'Opens a page in the editor and saves nothing: unsaved changes to any page stay for the user to review. Outside the site editor, opening a page reloads the editor, so it is refused while there are unsaved changes. Read the page once it is open, before editing it.',
	input_schema: {
		type: 'object',
		properties: {
			pageId: {
				type: 'integer',
				minimum: 1,
				description: 'ID of the page to open, for example from the WordPress.com MCP page tools.',
			},
		},
		required: [ 'pageId' ],
		additionalProperties: false,
	},
	output_schema: {
		type: 'object',
		properties: {
			result: {
				type: 'object',
				properties: {
					success: { type: 'boolean' },
					message: { type: 'string' },
					error: { type: 'string' },
					details: { type: 'object' },
				},
				required: [ 'success', 'message' ],
			},
			returnToAgent: { type: 'boolean' },
		},
		required: [ 'result', 'returnToAgent' ],
	},
	callback: openPageCallback,
	meta: {
		webmcp: { public: true },
	},
};
