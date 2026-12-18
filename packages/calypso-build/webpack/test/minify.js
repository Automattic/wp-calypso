const minify = require( '../minify' );

describe( 'minify', () => {
	it( 'keeps license comments once, drops RTL directives, and writes CSS old browsers parse', async () => {
		const { implementation: lightningCssMinify, options: minimizerOptions } =
			minify()[ 1 ].options.minimizer;
		const css = `/*! first */ .a { color: red }
/*!rtl:ignore*/ .b { left: 0 }
/*! MIT */ .c { color: blue }
/*! MIT */ .d { color: blue }
.e { text-decoration: underline; text-decoration-thickness: 1px }
.f { inset-inline-end: 0 }`;

		const { code } = await lightningCssMinify( { 'a.css': css }, undefined, minimizerOptions );

		expect( code ).toBe(
			'/*! first */\n.a{color:red}.b{left:0}.c,.d{color:#00f}.e{text-decoration:underline;text-decoration-thickness:1px}.f{inset-inline-end:0}\n/*! MIT */'
		);
	} );
} );
