import { runInNewContext } from 'node:vm';
import config from '@automattic/calypso-config';
import express from 'express';
import nock from 'nock';
import { vi } from 'vitest';
import { STARTER_HANDOFF_STORAGE_KEY } from 'calypso/landing/stepper/utils/starter-handoff';
import { registerStarterHandoffRoute } from '../starter-handoff';

const PATH = '/setup/ai-site-builder-spec/site-spec';

describe( 'starter handoff', () => {
	let server;
	let origin;

	beforeAll( async () => {
		nock.enableNetConnect( '127.0.0.1' );
		const app = express();
		registerStarterHandoffRoute( app );
		await new Promise( ( resolve ) => {
			server = app.listen( 0, '127.0.0.1', resolve );
		} );
		origin = `http://127.0.0.1:${ server.address().port }`;
	} );

	afterAll( async () => {
		nock.disableNetConnect();
		await new Promise( ( resolve ) => server.close( resolve ) );
	} );

	beforeEach( () => {
		vi.spyOn( config, 'isEnabled' ).mockImplementation(
			( flag ) => flag === 'site-spec/example-runs'
		);
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	const post = ( path, fields, headers = { origin } ) =>
		fetch( origin + path, { method: 'POST', headers, body: new URLSearchParams( fields ) } );

	// Runs the page's script as the browser does.
	const open = async ( response ) => {
		const html = await response.text();
		const [ , nonce, script ] = html.match( /<script nonce="(\w+)">(.*)<\/script>/ );
		expect( html.match( /<\/script>/g ) ).toHaveLength( 1 );
		expect( response.headers.get( 'content-security-policy' ) ).toContain( `'nonce-${ nonce }'` );

		const stored = {};
		const replace = vi.fn();
		runInNewContext( script, {
			sessionStorage: { setItem: ( key, value ) => ( stored[ key ] = value ) },
			location: { replace },
		} );
		return {
			handoff: JSON.parse( stored[ STARTER_HANDOFF_STORAGE_KEY ] ?? 'null' ),
			url: replace.mock.calls[ 0 ][ 0 ],
		};
	};

	it( 'stores any questions and answers and moves to a URL without them', async () => {
		const response = await post( `${ PATH }/es?ref=starters`, {
			starter: 'neighbourhood-bakery',
			'answers[0][title]': 'What’s your bakery called?',
			'answers[0][answer]': '</script><script>alert( "1" )</script>',
			'answers[1][title]': 'Your story',
			'answers[1][answer]': 'We bake.\r\nEvery day.',
			'answers[2][title]': 'Left empty',
			'answers[2][answer]': ' ',
			prompt: 'Warm and simple',
		} );

		expect( response.headers.get( 'cache-control' ) ).toBe( 'no-store' );
		expect( await open( response ) ).toEqual( {
			handoff: {
				starter: 'neighbourhood-bakery',
				answers: [
					{
						title: 'What’s your bakery called?',
						answer: '</script><script>alert( "1" )</script>',
					},
					{ title: 'Your story', answer: 'We bake.\nEvery day.' },
				],
				prompt: 'Warm and simple',
			},
			url: `${ PATH }/es?ref=starters&starter=neighbourhood-bakery`,
		} );
	} );

	it( 'keeps every answer of a long form', async () => {
		const fields = Array.from( { length: 30 }, ( _, i ) => [
			[ `answers[${ i }][title]`, `Question ${ i }` ],
			[ `answers[${ i }][answer]`, `Answer ${ i }` ],
		] ).flat();

		const { handoff } = await open( await post( PATH, [ [ 'starter', 'bakery' ], ...fields ] ) );

		expect( handoff.answers.map( ( { answer } ) => answer ) ).toEqual(
			Array.from( { length: 30 }, ( _, i ) => `Answer ${ i }` )
		);
	} );

	it.each( [ 'https://evil.example', 'null' ] )(
		'opens the starter without the answers when the form comes from %s',
		async ( foreignOrigin ) => {
			const response = await post(
				PATH,
				{ starter: 'bakery', prompt: 'Add my link' },
				{ origin: foreignOrigin }
			);

			expect( await open( response ) ).toEqual( {
				handoff: null,
				url: `${ PATH }?starter=bakery`,
			} );
		}
	);

	it( 'does not accept the form while the flag is off', async () => {
		config.isEnabled.mockImplementation( () => false );

		expect( ( await post( PATH, { starter: 'bakery' } ) ).status ).toBe( 404 );
	} );
} );
