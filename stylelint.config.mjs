// The design scales: every px radius, rem font size and font weight must be one of these steps,
// including inside functions such as var() fallbacks. Other units, 0 and variables aren't checked.
const radii = [ 2, 3, 4, 8, 16, 24 ];
const fontSizes = [ 0.75, 0.875, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.75, 3, 3.375 ];
const fontWeights = [ 400, 500, 600, 700 ];

// A step, also written with trailing zeros (4.0px) or without its leading zero (.75rem).
const step = ( steps, unit ) => {
	const numbers = steps.map( ( n ) =>
		Number.isInteger( n )
			? String.raw`${ n }(?:\.0+)?`
			: String( n )
					.replace( /^0\./, '0?.' )
					.replace( '.', String.raw`\.` ) + '0*'
	);
	return String.raw`(?:${ numbers.join( '|' ) })${ unit }(?![\w-])`;
};

// A number with this unit that is negative or not a step.
const offScale = ( steps, unit ) => {
	const number = String.raw`\d*\.?\d+${ unit }(?![\w-])`;
	return String.raw`(?<![\w.$-])(?:-${ number }|(?!${ step( steps, unit ) })${ number })`;
};
const weight = `(?:${ fontWeights.join( '|' ) })`;
const offScaleWeight = String.raw`(?<![\w.$#-])(?!${ weight }(?![\w.%]))\d+(?![\w.%])`;

// Allowed values are the ones with no off-scale number anywhere in them.
const without = ( pattern ) => new RegExp( String.raw`^(?![\s\S]*${ pattern })` );

// The font shorthand checks only its first size and first weight, so a line height after "/" passes.
const fontShorthand = new RegExp(
	String.raw`^(?!(?:[a-z-]+\s+|\d+\s+)*(?!${ step( fontSizes, 'rem' ) })\d*\.?\d+rem(?![\w-]))` +
		String.raw`(?!(?:[a-z-]+\s+)*(?!${ weight }\s)\d+\s)`
);

const scaleMessage = ( property, value ) => {
	const scales = [];
	if ( /radius$/.test( property ) ) {
		scales.push( `radii: ${ radii.join( ', ' ) }px` );
	}
	if ( property === 'font-size' || property === 'font' ) {
		scales.push( `font sizes: ${ fontSizes.join( ', ' ) }rem` );
	}
	if ( property === 'font-weight' || property === 'font' ) {
		scales.push( `font weights: ${ fontWeights.join( ', ' ) }` );
	}
	return `"${ value }" for "${ property }" is off the design scale. Use ${ scales.join( '; ' ) }`;
};

export default {
	extends: [ '@wordpress/stylelint-config/scss' ],
	reportInvalidScopeDisables: true,
	reportNeedlessDisables: true,
	rules: {
		'at-rule-empty-line-before': null,
		'at-rule-no-unknown': null,
		'plugin-wpds/no-unknown-ds-tokens': null,
		'plugin-wpds/no-setting-wpds-custom-properties': null,
		'plugin-wpds/no-token-fallback-values': null,
		'property-no-deprecated': null,
		'declaration-property-value-keyword-no-deprecated': null,
		'at-rule-no-deprecated': null,
		'comment-empty-line-before': null,
		'font-weight-notation': null,
		'no-descending-specificity': null,
		'no-duplicate-selectors': true,
		'rule-empty-line-before': null,
		'selector-class-pattern': null,
		'value-keyword-case': null,
		'scss/operator-no-unspaced': null,
		'scss/selector-no-redundant-nesting-selector': null,
		'scss/load-partial-extension': null,
		'scss/no-global-function-names': null,
		'scss/comment-no-empty': null,
		'scss/at-extend-no-missing-placeholder': null,
		'scss/operator-no-newline-after': null,
		'scss/at-if-closing-brace-newline-after': null,
		'scss/at-else-empty-line-before': null,
		'scss/at-if-closing-brace-space-after': null,
		'no-invalid-position-at-import-rule': null,
		'declaration-property-unit-allowed-list': [
			{
				'line-height': [ 'px' ],
				'/radius$/': [ 'px', '%' ],
			},
			{
				ignore: [ 'inside-function' ],
			},
		],
		'declaration-property-value-allowed-list': [
			{
				'/radius$/': [ without( offScale( radii, 'px' ) ) ],
				'font-size': [ without( offScale( fontSizes, 'rem' ) ) ],
				'font-weight': [ without( offScaleWeight ) ],
				font: [ fontShorthand ],
			},
			{ message: scaleMessage },
		],
		'unit-allowed-list': [
			'%',
			'deg',
			'em',
			'fr',
			'ms',
			'px',
			'lh',
			'rem',
			's',
			'vh',
			'vw',
			'svh',
			'dvh',
		],
	},
};
