import { isInJetpackCriticalErrorState } from '../utils';
import type { Site } from '@automattic/api-core';

type RecoveryModeStatus = NonNullable<
	NonNullable< Site[ 'options' ] >[ 'jetpack_recovery_mode_status' ]
>;

function unreachableSite( status: RecoveryModeStatus ) {
	return {
		__inaccessible_jetpack_error: new Error( 'The site is unreachable.' ),
		options: { jetpack_recovery_mode_status: status },
	} as Site;
}

describe( 'isInJetpackCriticalErrorState', () => {
	test.each< [ string, RecoveryModeStatus, boolean ] >( [
		[ 'a fatal error without a resolved time', { recovery_mode_email_last_sent: 100 }, true ],
		[
			'a fatal error that was resolved later',
			{ recovery_mode_email_last_sent: 100, recovery_mode_resolved_at: 200 },
			false,
		],
		[
			'a new fatal error after an earlier one was resolved',
			{ recovery_mode_email_last_sent: 300, recovery_mode_resolved_at: 200 },
			true,
		],
		[
			'a fatal error whose resolved time was cleared',
			{ recovery_mode_email_last_sent: 100, recovery_mode_resolved_at: 0 },
			true,
		],
		[
			'a recovery session still open after the error was resolved',
			{
				recovery_mode_email_last_sent: 100,
				recovery_session_entered_at: 150,
				recovery_mode_resolved_at: 200,
			},
			false,
		],
		[
			'a recovery session opened after an earlier error was resolved',
			{
				recovery_mode_email_last_sent: 100,
				recovery_session_entered_at: 300,
				recovery_mode_resolved_at: 200,
			},
			true,
		],
	] )( '%s', ( _description, status, expected ) => {
		expect( isInJetpackCriticalErrorState( unreachableSite( status ) ) ).toBe( expected );
	} );
} );
