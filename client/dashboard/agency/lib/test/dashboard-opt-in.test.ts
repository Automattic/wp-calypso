import config, { isEnabled } from '@automattic/calypso-config';
import { vi } from 'vitest';
import {
	canOpenAgencyDashboardPage,
	canSwitchAgencyDashboard,
	needsPreviousAgencyDashboard,
} from '../dashboard-opt-in';

vi.mock( '@automattic/calypso-config', () => ( {
	__esModule: true,
	default: vi.fn(),
	isEnabled: vi.fn(),
} ) );

const mockedConfig = vi.mocked( config );
const mockedIsEnabled = vi.mocked( isEnabled );

describe( 'needsPreviousAgencyDashboard', () => {
	beforeEach( () => {
		mockedConfig.mockReturnValue( 'dashboard-production' );
		mockedIsEnabled.mockReturnValue( true );
	} );

	test( 'sends agencies that are not on Billing Dragon to the previous dashboard', () => {
		expect( needsPreviousAgencyDashboard( { billing_system: 'legacy' } ) ).toBe( true );
	} );

	test( 'keeps agencies on Billing Dragon here', () => {
		expect( needsPreviousAgencyDashboard( { billing_system: 'billingdragon' } ) ).toBe( false );
	} );

	test( 'keeps everyone here while the opt-in is turned off', () => {
		mockedIsEnabled.mockReturnValue( false );

		expect( needsPreviousAgencyDashboard( { billing_system: 'legacy' } ) ).toBe( false );
	} );

	test( 'keeps people without an agency here', () => {
		expect( needsPreviousAgencyDashboard( null ) ).toBe( false );
	} );

	test.each( [ 'development', 'dashboard-development', 'dashboard-horizon' ] )(
		'keeps agencies that are not on Billing Dragon here on %s',
		( envId ) => {
			mockedConfig.mockReturnValue( envId );

			expect( needsPreviousAgencyDashboard( { billing_system: 'legacy' } ) ).toBe( false );
		}
	);
} );

describe( 'canOpenAgencyDashboardPage', () => {
	beforeEach( () => {
		mockedIsEnabled.mockReturnValue( true );
	} );

	test.each( [ 'opt-in', 'opt-out', 'unset', 'forced-opt-in' ] as const )(
		'opens the page for %s',
		( value ) => {
			expect(
				canOpenAgencyDashboardPage( {
					billing_system: 'billingdragon',
					dashboard_opt_in: { value, updated_at: '' },
				} )
			).toBe( true );
		}
	);

	test( 'keeps agencies placed on the classic dashboard out', () => {
		expect(
			canOpenAgencyDashboardPage( {
				billing_system: 'billingdragon',
				dashboard_opt_in: { value: 'forced-opt-out', updated_at: '' },
			} )
		).toBe( false );
	} );
} );

describe( 'canSwitchAgencyDashboard', () => {
	beforeEach( () => {
		mockedIsEnabled.mockReturnValue( true );
	} );

	test.each( [ 'opt-in', 'opt-out', 'unset' ] as const )( 'lets %s agencies switch', ( value ) => {
		expect(
			canSwitchAgencyDashboard( {
				billing_system: 'billingdragon',
				dashboard_opt_in: { value, updated_at: '' },
			} )
		).toBe( true );
	} );

	test( 'lets agencies moved by the rollout switch back', () => {
		expect(
			canSwitchAgencyDashboard( {
				billing_system: 'billingdragon',
				dashboard_opt_in: { value: 'forced-opt-in', updated_at: '', source: 'rollout' },
			} )
		).toBe( true );
	} );

	test.each( [ 'forced-opt-in', 'forced-opt-out' ] as const )(
		'keeps agencies support set to %s locked',
		( value ) => {
			expect(
				canSwitchAgencyDashboard( {
					billing_system: 'billingdragon',
					dashboard_opt_in: { value, updated_at: '', source: '' },
				} )
			).toBe( false );
		}
	);
} );
