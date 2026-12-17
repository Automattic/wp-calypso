import { wrapWithJS } from '../wrap-with-js';

describe( 'wrapWithJS()', () => {
	test( "Adds the app's translations without rewording the page's own", () => {
		let loaded;
		const code = wrapWithJS( {
			'': { language: 'de' },
			Search: [ 'Suche' ],
			'Help Center': [ 'Hilfe-Center' ],
		} );

		new Function( 'wp', code )( {
			i18n: {
				getLocaleData: () => ( { '': {}, Search: [ 'Suchen' ] } ),
				setLocaleData: ( data ) => ( loaded = data ),
			},
		} );

		expect( loaded ).toEqual( {
			'': { language: 'de', domain: 'default' },
			'Help Center': [ 'Hilfe-Center' ],
		} );
	} );
} );
