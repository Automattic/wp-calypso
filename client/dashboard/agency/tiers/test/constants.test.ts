import { resetLocaleData, setLocaleData } from '@wordpress/i18n';
import { getAllTiers } from '../constants';

describe( 'getAllTiers', () => {
	afterEach( () => {
		resetLocaleData();
	} );

	test( 'uses translations loaded after the module was imported', () => {
		setLocaleData( { 'Agency Partner': [ 'Agentur-Partner' ] } );

		const tier = getAllTiers().find( ( { id } ) => id === 'agency-partner' );

		expect( tier?.name ).toBe( 'Agentur-Partner' );
	} );
} );
