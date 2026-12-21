import { __ } from '@wordpress/i18n';
import { BIG_SKY_ABILITY_CATEGORY } from '../constants';
import { getGlobalStylesCallback } from './callback';
import type { Ability } from '@wordpress/abilities';

export const getGlobalStylesAbility: Ability = {
	name: 'agents-manager/get-global-styles',
	label: __( 'Get Global Styles', __i18n_text_domain__ ),
	category: BIG_SKY_ABILITY_CATEGORY,
	description:
		"Reads the site's global styles as the editor applies them, unsaved changes included. presets holds what styles pick from: the color palette, gradients, duotone, font families, font sizes, spacing sizes and shadows, each keyed by origin (default, theme, custom). styles holds the styles in effect, for the site, its elements and its blocks. Read it before changing styles with big_sky__apply_update_theme, and refer to a preset in styles as var:preset|<type>|<slug>, using only a slug listed in presets: styles can reference a preset the site doesn't define. To add presets, send big_sky__apply_update_theme a flat list, not one keyed by origin: it saves them under custom.",
	input_schema: {
		type: 'object',
		properties: {},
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
					details: {
						type: 'object',
						properties: {
							presets: { type: 'object' },
							styles: { type: 'object' },
						},
						required: [ 'presets', 'styles' ],
					},
				},
				required: [ 'success', 'message' ],
			},
			returnToAgent: { type: 'boolean' },
		},
		required: [ 'result', 'returnToAgent' ],
	},
	callback: getGlobalStylesCallback,
	meta: {
		annotations: {
			readonly: true,
			idempotent: true,
		},
		webmcp: { public: true },
	},
};
