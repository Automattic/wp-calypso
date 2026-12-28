#! /usr/env/bin node

const process = require( 'process' );
const { styleText } = require( 'util' );

console.log( styleText( 'cyan', '             _                           ' ) );
console.log( styleText( 'cyan', '    ___ __ _| |_   _ _ __  ___  ___      ' ) );
console.log( styleText( 'cyan', "   / __/ _` | | | | | '_ \\/ __|/ _ \\ " ) );
console.log( styleText( 'cyan', '  | (_| (_| | | |_| | |_) \\__ \\ (_) |  ' ) );
console.log( styleText( 'cyan', '   \\___\\__,_|_|\\__, | .__/|___/\\___/ ' ) );
console.log( styleText( 'cyan', '               |___/|_|                \n' ) );

if ( process.env.MOCK_WORDPRESSDOTCOM === '1' ) {
	console.log(
		`${ styleText( [ 'yellowBright', 'bold' ], 'Mocking WordPress.com' ) }
		
- Add ${ styleText( 'yellowBright', '127.0.0.1 wordpress.com' ) } to your hosts file.
- If you want to sandbox the authentication backend, sandbox ${ styleText(
			'yellowBright',
			'de.wordpress.com'
		) } in your hosts file.
- Type ${ styleText( [ 'white', 'bgBlue' ], ' thisisunsafe ' ) } in Chrome when you visit wordpress.com.

${ styleText( 'greenBright', 'Press any key to continue...' ) }
`
	);

	// Wait for user input to continue
	process.stdin.setRawMode( true );
	process.stdin.once( 'data', () => {
		process.stdin.setRawMode( false );
		console.log( styleText( 'greenBright', 'Continuing...' ) );
		process.exit( 0 );
	} );
}
