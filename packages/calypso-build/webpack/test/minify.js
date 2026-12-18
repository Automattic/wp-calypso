const minify = require( '../minify' );

describe( 'minify', () => {
	it( 'keeps every license comment in the CSS once, but no spent RTL directive', async () => {
		const { implementation: lightningCssMinify, options: minimizerOptions } =
			minify()[ 1 ].options.minimizer;
		const css = `/*! first */ .a { color: red }
/*!rtl:ignore*/ .b { left: 0 }
/*! MIT */ .c { color: blue }
/*! MIT */ .d { color: blue }`;

		const { code } = await lightningCssMinify( { 'a.css': css }, undefined, minimizerOptions );

		expect( code ).toBe( '/*! first */\n.a{color:red}.b{left:0}.c,.d{color:#00f}\n/*! MIT */' );
	} );
} );
