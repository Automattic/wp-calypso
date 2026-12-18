import { formatCurrency } from '@automattic/number-formatters';
import { sprintf, __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import { Infotip } from '../../../../components/infotip';
import useConsolidatedPayoutData from '../../../payouts/hooks/use-consolidated-payout-data';
import useGetPayoutData from '../../../payouts/hooks/use-payout-data';
import type { Referral } from '@automattic/api-core';

export default function CommissionsCell( { referral }: { referral: Referral } ) {
	const referrals = useMemo( () => [ referral ], [ referral ] );
	const { previousQuarterExpectedCommission, currentQuarterExpectedCommission } =
		useConsolidatedPayoutData( referrals );
	const { areNextAndCurrentPayoutDatesEqual } = useGetPayoutData();

	const totalPendingCommission = areNextAndCurrentPayoutDatesEqual
		? formatCurrency( currentQuarterExpectedCommission, 'USD' )
		: formatCurrency( previousQuarterExpectedCommission + currentQuarterExpectedCommission, 'USD' );

	return (
		<Stack gap="xs" align="center" render={ <span /> }>
			{ totalPendingCommission }
			<Infotip>
				{ ! areNextAndCurrentPayoutDatesEqual && (
					<div>
						{ sprintf(
							/* translators: %s is a formatted currency amount */
							__( 'Previous quarter: %s' ),
							formatCurrency( previousQuarterExpectedCommission, 'USD' )
						) }
					</div>
				) }
				<div>
					{ sprintf(
						/* translators: %s is a formatted currency amount */
						__( 'Current quarter: %s' ),
						formatCurrency( currentQuarterExpectedCommission, 'USD' )
					) }
				</div>
			</Infotip>
		</Stack>
	);
}
