import { getAtomicRevivalStep } from '../get-atomic-revival-step';

describe( 'getAtomicRevivalStep', () => {
	test.each( [
		[ 'VIEW_REACTIVATE_EXPIRED_PLAN', 'renew-plan' ],
		[ 'VIEW_REACTIVATE_ATOMIC_TRANSFER', 'activate-hosting' ],
		[ 'VIEW_REACTIVATE_RESTORE_BACKUP', 'restore-backup' ],
	] )( 'My Home’s %s view is the %s step', ( view_name, step ) => {
		expect( getAtomicRevivalStep( { view_name, primary: [] } ) ).toBe( step );
	} );

	test.each( [
		[ 'an unrelated view', { view_name: 'VIEW_SITE_SETUP', primary: [] } ],
		[ 'a layout without a view', { primary: [ 'home-task-reactivate-expired-plan' ] } ],
		[ 'no layout', undefined ],
	] )( '%s is no step', ( _, layout ) => {
		expect( getAtomicRevivalStep( layout ) ).toBeNull();
	} );
} );
