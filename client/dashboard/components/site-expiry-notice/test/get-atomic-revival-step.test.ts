import { getAtomicRevivalStep } from '../get-atomic-revival-step';
import type { Site } from '@automattic/api-core';

const site = ( atomic_revival_step: unknown ) =>
	( { options: { atomic_revival_step } } ) as Pick< Site, 'options' >;

describe( 'getAtomicRevivalStep', () => {
	test.each( [
		[ 'renew-plan', site( 'renew-plan' ), 'renew-plan' ],
		[ 'activate-hosting', site( 'activate-hosting' ), 'activate-hosting' ],
		[ 'restore-backup', site( 'restore-backup' ), 'restore-backup' ],
		[ 'an unknown step', site( 'reactivate' ), null ],
		[ 'a null option', site( null ), null ],
		[ 'no option', { options: {} } as Pick< Site, 'options' >, undefined ],
		[ 'no options', {}, undefined ],
		[ 'no site', undefined, undefined ],
	] )( '%s gives %s', ( _, value, expected ) => {
		// `toBe` tells null (no step) from undefined (option not sent yet).
		expect( getAtomicRevivalStep( value ) ).toBe( expected );
	} );
} );
