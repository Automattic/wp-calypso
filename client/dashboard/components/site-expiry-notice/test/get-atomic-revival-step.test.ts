import { getAtomicRevivalStep } from '../get-atomic-revival-step';
import type { Site } from '@automattic/api-core';

const site = ( atomic_revival_step: unknown ) =>
	( { options: { atomic_revival_step } } ) as Pick< Site, 'options' >;

describe( 'getAtomicRevivalStep', () => {
	test.each( [ 'renew-plan', 'activate-hosting', 'restore-backup' ] )(
		'reads the %s step from the site option',
		( step ) => {
			expect( getAtomicRevivalStep( site( step ) ) ).toBe( step );
		}
	);

	test.each( [
		[ 'an unknown value', site( 'reactivate' ) ],
		[ 'a null option', site( null ) ],
	] )( '%s is no step', ( _, value ) => {
		expect( getAtomicRevivalStep( value ) ).toBeNull();
	} );

	test.each( [
		[ 'a site without the option', { options: {} } as Pick< Site, 'options' > ],
		[ 'a site without options', {} ],
		[ 'no site', undefined ],
	] )( '%s has no answer yet', ( _, value ) => {
		expect( getAtomicRevivalStep( value ) ).toBeUndefined();
	} );
} );
