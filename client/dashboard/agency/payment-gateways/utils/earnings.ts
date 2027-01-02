import { PAYMENT_GATEWAY_IDS } from './gateways';
import type { EarningsByGateway, GatewayEarnings, PaymentGatewayId } from '../types';

export const getPaidCommissions = ( earnings?: GatewayEarnings ) =>
	earnings?.data?.total?.payout ?? 0;

/** What each gateway has paid, and what both together are estimated to pay. */
export function getCombinedEarnings( earnings: EarningsByGateway ) {
	const sum = ( pick: ( gatewayEarnings?: GatewayEarnings ) => number | undefined ) =>
		PAYMENT_GATEWAY_IDS.reduce( ( total, id ) => total + ( pick( earnings[ id ] ) ?? 0 ), 0 );

	return {
		paid: sum( getPaidCommissions ),
		paidByGateway: Object.fromEntries(
			PAYMENT_GATEWAY_IDS.map( ( id ) => [ id, getPaidCommissions( earnings[ id ] ) ] )
		) as Record< PaymentGatewayId, number >,
		previousQuarter: sum( ( item ) => item?.data?.estimated?.previous_quarter?.payout ),
		currentQuarter: sum( ( item ) => item?.data?.estimated?.current_quarter?.payout ),
		hostingCredits: earnings.stripe?.hosting_credits ?? 0,
	};
}
