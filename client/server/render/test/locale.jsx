import { readFile } from 'fs/promises';
import { __ } from '@wordpress/i18n';
import { vi } from 'vitest';
import { ssrSetupLocaleMiddleware } from 'calypso/controller/ssr-setup-locale';
import { markupCache, render } from '..';

vi.mock( 'fs/promises', async ( importOriginal ) => {
	const mocked = { ...( await importOriginal() ), readFile: vi.fn() };
	return { ...mocked, default: mocked };
} );

const translations = {
	es: {},
	fr: { 'Starter projects': [ 'Projets de démarrage' ] },
	ru: { 'Starter projects': [ 'Стартовые проекты' ] },
};

const Heading = () => <h1>{ __( 'Starter projects' ) }</h1>;

describe( 'render', () => {
	const ssrSetupLocale = ssrSetupLocaleMiddleware();

	const setUpRequest = async ( lang ) => {
		const context = { params: { lang }, store: { dispatch: () => {} } };
		await new Promise( ( resolve ) => ssrSetupLocale( context, resolve ) );
		return { context, logger: { error: vi.fn() } };
	};

	const renderHeading = ( req ) => render( <Heading />, `/${ req.context.lang }`, req );

	beforeEach( () => {
		markupCache.clear();
		readFile.mockImplementation( async ( file ) => {
			const lang = file.match( /(\w+)-v1\.1\.json$/ )[ 1 ];
			return JSON.stringify( { '': { localeSlug: lang }, ...translations[ lang ] } );
		} );
	} );

	test( 'uses the locale of each request when requests overlap', async () => {
		const english = await setUpRequest();
		const french = await setUpRequest( 'fr' );
		const russian = await setUpRequest( 'ru' );

		expect( renderHeading( english ) ).toBe( '<h1>Starter projects</h1>' );
		expect( renderHeading( french ) ).toBe( '<h1>Projets de démarrage</h1>' );
		expect( renderHeading( russian ) ).toBe( '<h1>Стартовые проекты</h1>' );
	} );

	test( 'does not fill missing translations from an earlier request', async () => {
		renderHeading( await setUpRequest( 'ru' ) );

		expect( renderHeading( await setUpRequest( 'es' ) ) ).toBe( '<h1>Starter projects</h1>' );
	} );
} );
