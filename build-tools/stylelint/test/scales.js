/**
 * @vitest-environment node
 */
import path from 'path';
import stylelint from 'stylelint';

// No disable comment in the repo sits on a `font` shorthand, so `yarn lint:css` wouldn't
// notice if the shorthand stopped being checked, or read a line height (1.5) as a weight.
test( 'the font shorthand checks its size and weight, not its line height', async () => {
	const { results } = await stylelint.lint( {
		code: '.a { font: 300 1.1rem/1.5 a; }\n.b { font: 1rem/1.5 a; }',
		config: {
			plugins: [ path.resolve( __dirname, '../scales.mjs' ) ],
			rules: {
				'scales/font-sizes': [ { scale: [ 1, 1.25 ], units: [ 'rem' ] } ],
				'scales/font-weights': [ 400, 700 ],
			},
		},
	} );
	expect( results[ 0 ].warnings.map( ( { line, rule } ) => `${ line } ${ rule }` ).sort() ).toEqual(
		[ '1 scales/font-sizes', '1 scales/font-weights' ]
	);
} );
