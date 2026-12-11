import { getFrameHeaders } from '../frame-options';

const GENERATION_SCREEN = '/setup/ai-site-builder-spec/site-generation';

describe( 'getFrameHeaders', () => {
	it( 'lets a local page frame the generation screen in development', () => {
		const headers = getFrameHeaders( {
			env: 'development',
			nodeEnv: 'development',
			path: GENERATION_SCREEN,
		} );

		expect( headers[ 'X-Frame-Options' ] ).toBeUndefined();
		expect( headers[ 'Content-Security-Policy' ] ).toBe(
			"frame-ancestors 'self' http://localhost:* http://127.0.0.1:* http://*.localhost:*"
		);
	} );

	it( 'keeps every other page same-origin in development', () => {
		for ( const path of [ '/setup/onboarding/domains', '/', `${ GENERATION_SCREEN }/extra` ] ) {
			expect( getFrameHeaders( { env: 'development', nodeEnv: 'development', path } ) ).toEqual( {
				'X-Frame-Options': 'SAMEORIGIN',
			} );
		}
	} );

	it.each( [ 'wpcalypso', 'horizon', 'stage', 'production', 'test' ] )(
		'keeps the generation screen same-origin in %s',
		( env ) => {
			expect( getFrameHeaders( { env, nodeEnv: 'development', path: GENERATION_SCREEN } ) ).toEqual(
				{ 'X-Frame-Options': 'SAMEORIGIN' }
			);
		}
	);

	it.each( [ 'production', 'test', undefined ] )(
		'keeps the generation screen same-origin when the build mode is %s',
		( nodeEnv ) => {
			expect( getFrameHeaders( { env: 'development', nodeEnv, path: GENERATION_SCREEN } ) ).toEqual(
				{ 'X-Frame-Options': 'SAMEORIGIN' }
			);
		}
	);

	describe( "the Help Center's own page", () => {
		const FRAME = { path: '/help', query: { iframe: '' } };
		const FLAG = { flags: 'other-flag,help-center/iframe-popup' };
		const SAME_ORIGIN = { 'X-Frame-Options': 'SAMEORIGIN' };

		it( 'can be framed by any site once the feature is on', () => {
			const headers = getFrameHeaders( {
				...FRAME,
				env: 'production',
				nodeEnv: 'production',
				isHelpCenterEmbedEnabled: true,
			} );

			expect( headers ).toEqual( { 'Content-Security-Policy': "frame-ancestors 'self' https:" } );
		} );

		it.each( [ 'development', 'wpcalypso', 'horizon', 'stage' ] )(
			'can be framed in %s when the URL carries the flag',
			( env ) => {
				const headers = getFrameHeaders( {
					...FRAME,
					query: { ...FRAME.query, ...FLAG },
					env,
					nodeEnv: 'production',
				} );

				expect( headers[ 'Content-Security-Policy' ] ).toContain( 'https:' );
				expect( headers[ 'X-Frame-Options' ] ).toBeUndefined();
			}
		);

		it( 'stays same-origin in production whatever the URL says', () => {
			expect(
				getFrameHeaders( {
					...FRAME,
					query: { ...FRAME.query, ...FLAG },
					env: 'production',
					nodeEnv: 'production',
				} )
			).toEqual( SAME_ORIGIN );
		} );

		it.each( [
			[ 'without the flag', { ...FRAME } ],
			[ 'in its own window', { path: '/help', query: { popup: '', ...FLAG } } ],
			[ 'on another page', { path: '/home', query: { iframe: '', ...FLAG } } ],
		] )( 'stays same-origin %s', ( _, request ) => {
			expect( getFrameHeaders( { ...request, env: 'wpcalypso', nodeEnv: 'production' } ) ).toEqual(
				SAME_ORIGIN
			);
		} );
	} );
} );
