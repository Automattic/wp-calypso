/**
 * @file Disallow replacing `window.location` or writing its URL parts in tests
 * @author Automattic
 * @copyright 2026 Automattic. All rights reserved.
 * See LICENSE.md file in root directory for full license.
 */

// jsdom 21 and later make `window.location` and its members non-configurable, so these throw, and
// writing a URL part starts a navigation jsdom doesn't carry out. `hash` is left alone: jsdom
// handles hash changes in every version.
const WRITABLE_URL_PARTS = new Set( [
	'href',
	'search',
	'pathname',
	'host',
	'hostname',
	'origin',
	'port',
	'protocol',
] );

// `( window as any ).location` and `window!.location` wrap the object in a TypeScript node.
function unwrap( node ) {
	while (
		node &&
		[
			'TSAsExpression',
			'TSNonNullExpression',
			'TSTypeAssertion',
			'TSSatisfiesExpression',
		].includes( node.type )
	) {
		node = node.expression;
	}
	return node;
}

function propertyName( node ) {
	node = unwrap( node );
	if ( node?.type !== 'MemberExpression' ) {
		return null;
	}
	if ( ! node.computed && node.property.type === 'Identifier' ) {
		return node.property.name;
	}
	return node.property.type === 'Literal' ? node.property.value : null;
}

function isLocationString( node ) {
	return node?.type === 'Literal' && node.value === 'location';
}

const rule = ( module.exports = function ( context ) {
	const report = ( node ) => context.report( { node, message: rule.ERROR_MESSAGE } );

	// A test's own `const window = { location }` fixture is not the browser's.
	function isGlobal( node, names ) {
		node = unwrap( node );
		if ( node?.type !== 'Identifier' || ! names.includes( node.name ) ) {
			return false;
		}
		for ( let scope = context.sourceCode.getScope( node ); scope; scope = scope.upper ) {
			const variable = scope.set.get( node.name );
			if ( variable ) {
				return scope.type === 'global' && variable.defs.length === 0;
			}
		}
		return true;
	}

	function isWindow( node ) {
		return (
			isGlobal( node, [ 'window', 'global', 'globalThis' ] ) ||
			( propertyName( node ) === 'window' && isWindow( unwrap( node ).object ) )
		);
	}

	function isDocument( node ) {
		return (
			isGlobal( node, [ 'document' ] ) ||
			( propertyName( node ) === 'document' && isWindow( unwrap( node ).object ) )
		);
	}

	// `window.location`, `document.location`, or the bare `location` global.
	function isWindowLocation( node ) {
		if ( isGlobal( node, [ 'location' ] ) ) {
			return true;
		}
		const object = unwrap( node )?.object;
		return propertyName( node ) === 'location' && ( isWindow( object ) || isDocument( object ) );
	}

	return {
		CallExpression( node ) {
			const name = propertyName( node.callee ) ?? node.callee.name;
			const [ first, second ] = node.arguments;

			// Object.defineProperty( window, 'location' ), Reflect.deleteProperty( window, 'location' ),
			// vi.spyOn( window, 'location', 'get' ).
			if (
				[ 'defineProperty', 'deleteProperty', 'spyOn' ].includes( name ) &&
				first &&
				isWindow( first ) &&
				isLocationString( second )
			) {
				report( node );
				return;
			}

			// vi.stubGlobal( 'location', … ).
			if ( name === 'stubGlobal' && isLocationString( first ) ) {
				report( node );
				return;
			}

			// vi.spyOn( window.location, 'assign' ).
			if ( name === 'spyOn' && first && isWindowLocation( first ) ) {
				report( node );
			}
		},

		AssignmentExpression( node ) {
			const { left } = node;
			// window.location = …, or window.location.href = … and the other URL parts.
			if (
				isWindowLocation( left ) ||
				( WRITABLE_URL_PARTS.has( propertyName( left ) ) && isWindowLocation( left.object ) )
			) {
				report( node );
			}
		},

		UnaryExpression( node ) {
			// delete window.location.
			if ( node.operator === 'delete' && isWindowLocation( node.argument ) ) {
				report( node );
			}
		},
	};
} );

rule.ERROR_MESSAGE =
	"Don't replace `window.location` or write its URL in tests: jsdom 21 and later don't allow it. " +
	'Spy on `browserLocation` from `@automattic/calypso-url` to check a navigation, and set the ' +
	'page URL with `window.history.replaceState()`, or with `jsdom.reconfigure( { url } )` for another origin.';

rule.schema = [];
