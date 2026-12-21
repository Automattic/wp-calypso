/**
 * Stylelint rules that keep radii, font sizes and font weights on the design scales:
 * scales/radii, scales/font-sizes and scales/font-weights. They take the options of
 * @signal-noise/stylelint-scales, which they replace, without its autofix.
 */
import valueParser from 'postcss-value-parser';
import stylelint from 'stylelint';

const {
	createPlugin,
	utils: { report, ruleMessages, validateOptions },
} = stylelint;

// Every number in the value, including inside functions such as var() fallbacks and
// unspaced SCSS math ($a*5px).
function allNumbers( value ) {
	const numbers = [];
	valueParser( value ).walk( ( node ) => {
		if ( node.type !== 'word' ) {
			return;
		}
		for ( const part of node.value.split( '*' ) ) {
			const number = valueParser.unit( part );
			if ( number ) {
				numbers.push( number );
			}
		}
	} );
	return numbers;
}

// The first top-level number in a `font` shorthand with (or without) a unit, unless it's
// the line height after "/".
function shorthandNumber( value, hasUnit ) {
	const { nodes } = valueParser( value );
	for ( const [ index, node ] of nodes.entries() ) {
		const number = node.type === 'word' && valueParser.unit( node.value );
		if ( number && Boolean( number.unit ) === hasUnit ) {
			const previous = nodes.slice( 0, index ).findLast( ( n ) => n.type !== 'space' );
			return previous?.type === 'div' && previous.value === '/' ? undefined : number;
		}
	}
}

const isScale = ( scale ) =>
	Array.isArray( scale ) && scale.length > 0 && scale.every( Number.isFinite );
const hasScalesWithUnits = ( options ) =>
	Array.isArray( options ) &&
	options.length > 0 &&
	options.every( ( { scale, units } = {} ) => isScale( scale ) && Array.isArray( units ) );

function createRule( ruleName, properties, findNumbers, scaleFor, possible ) {
	const messages = ruleMessages( ruleName, {
		expected: ( value, scale, unit ) =>
			`Expected "${ value }" to be one of "${ scale }"${ unit ? ` for "${ unit }" unit` : '' }`,
	} );
	const rule = ( primary ) => ( root, result ) => {
		if ( ! validateOptions( result, ruleName, { actual: primary, possible } ) ) {
			return;
		}
		root.walkDecls( properties, ( decl ) => {
			const value = decl.raws.value ? decl.raws.value.raw : decl.value;
			for ( const { number, unit } of findNumbers( decl.prop, value ) ) {
				const scale = scaleFor( primary, unit );
				if ( scale && ! scale.includes( Number( number ) ) ) {
					report( {
						message: messages.expected( number, scale.join( ', ' ), unit ),
						node: decl,
						result,
						ruleName,
						word: number,
					} );
				}
			}
		} );
	};
	rule.primaryOptionArray = true;
	rule.ruleName = ruleName;
	rule.messages = messages;
	return createPlugin( ruleName, rule );
}

const scaleByUnit = ( options, unit ) =>
	options.find( ( { units } ) => units.includes( unit ) )?.scale;

const fontNumbers = ( shorthandHasUnit ) => ( prop, value ) => {
	if ( prop === 'font' ) {
		const number = shorthandNumber( value, shorthandHasUnit );
		return number ? [ number ] : [];
	}
	return allNumbers( value );
};

export default [
	createRule(
		'scales/radii',
		/radius$/,
		( prop, value ) => allNumbers( value ),
		scaleByUnit,
		hasScalesWithUnits
	),
	createRule(
		'scales/font-sizes',
		/^font(-size)?$/,
		fontNumbers( true ),
		scaleByUnit,
		hasScalesWithUnits
	),
	createRule(
		'scales/font-weights',
		/^font(-weight)?$/,
		fontNumbers( false ),
		( scale, unit ) => ( unit ? undefined : scale ),
		isScale
	),
];
