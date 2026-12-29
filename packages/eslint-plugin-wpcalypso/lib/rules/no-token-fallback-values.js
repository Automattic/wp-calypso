/**
 * @file Disallow hand-written fallback values for design tokens
 * @author Automattic
 * @copyright 2026 Automattic. All rights reserved.
 * See LICENSE.md file in root directory for full license.
 */

/* eslint-disable @wordpress/no-ds-tokens */

//------------------------------------------------------------------------------
// Rule Definition
//------------------------------------------------------------------------------

// The name may end at a template expression: `var( --wpds-dimension-gap-${ size }, 8px )`.
const TOKEN_WITH_FALLBACK = /var\(\s*(--wpds-[\w-]*(?:\$\{\}[\w-]*)*)\s*,/gi;

module.exports = {
	meta: {
		type: 'problem',
		docs: {
			description: 'Disallow fallback values for `--wpds-*` design tokens',
			category: 'Best Practices',
			// Not part of the `recommended` preset: it needs a build that adds the fallbacks.
			recommended: false,
		},
		messages: {
			noFallback:
				"Do not add a fallback value for design token '{{ token }}'. The build adds the generated one.",
			noDynamicFallback:
				"Do not add a fallback value for design token '{{ token }}'. The build adds the generated one, but only to a complete token name, so write out the full name of each token instead of assembling it.",
		},
		schema: [],
	},
	create( context ) {
		const report = ( node, text ) => {
			for ( const [ , name ] of text.matchAll( TOKEN_WITH_FALLBACK ) ) {
				const token = name.replaceAll( '${}', '${…}' );
				const messageId = token === name ? 'noFallback' : 'noDynamicFallback';
				context.report( { node, messageId, data: { token } } );
			}
		};

		return {
			Literal( node ) {
				if ( typeof node.value === 'string' ) {
					report( node, node.value );
				}
			},
			TemplateLiteral( node ) {
				report( node, node.quasis.map( ( { value } ) => value.cooked ?? value.raw ).join( '${}' ) );
			},
		};
	},
};
