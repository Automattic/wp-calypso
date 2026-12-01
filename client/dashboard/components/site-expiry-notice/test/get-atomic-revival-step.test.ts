import { getAtomicRevivalStep } from '../get-atomic-revival-step';

describe( 'getAtomicRevivalStep', () => {
	test.each( [
		[ 'home-task-reactivate-expired-plan', 'renew-plan' ],
		[ 'home-task-reactivate-atomic-transfer', 'activate-hosting' ],
		[ 'home-task-reactivate-restore-backup', 'restore-backup' ],
	] )( 'My Home’s %s card is the %s step', ( card, step ) => {
		expect( getAtomicRevivalStep( { view_name: 'VIEW', primary: [ card ] } ) ).toBe( step );
	} );

	test.each( [
		[ 'an unrelated card', { primary: [ 'home-task-site-setup-checklist' ] } ],
		[ 'no primary cards', { primary: [] } ],
		[ 'a layout without primary', {} ],
		[ 'no layout', undefined ],
	] )( '%s is no step', ( _, layout ) => {
		expect( getAtomicRevivalStep( layout ) ).toBeNull();
	} );
} );
