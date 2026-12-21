/**
 * @vitest-environment jsdom
 */
import { getUseMyDomainModeDestination } from '../get-use-my-domain-mode-destination';

const setLocation = ( search: string ) => {
	window.history.replaceState( {}, '', `/setup/onboarding/use-my-domain${ search }` );
};

describe( 'getUseMyDomainModeDestination', () => {
	beforeEach( () => setLocation( '' ) );

	it.each( [
		[ 'no dependencies', undefined ],
		[ 'no mode', { domain: 'example.com' } ],
		[ 'no domain', { mode: 'transfer-or-connect' } ],
	] )( 'returns null with %s', ( _, providedDependencies ) => {
		expect( getUseMyDomainModeDestination( providedDependencies ) ).toBeNull();
	} );

	it( 'keeps the current query args and sets the mode and domain', () => {
		setLocation( '?flags=foo&initialQuery=old.com' );

		const result = getUseMyDomainModeDestination( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
		} );

		const [ pathname, search ] = result!.destination.split( '?' );
		const query = new URLSearchParams( search );
		expect( pathname ).toBe( 'use-my-domain' );
		expect( query.get( 'flags' ) ).toBe( 'foo' );
		expect( query.get( 'step' ) ).toBe( 'transfer-or-connect' );
		expect( query.get( 'initialQuery' ) ).toBe( 'example.com' );
	} );

	it.each( [
		[ true, true ],
		[ false, false ],
		[ undefined, false ],
	] )( 'passes replace: %s as %s', ( replace, expected ) => {
		const result = getUseMyDomainModeDestination( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
			replace,
		} );

		expect( result?.replace ).toBe( expected );
	} );
} );
