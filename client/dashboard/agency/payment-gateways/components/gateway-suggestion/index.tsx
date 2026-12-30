import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { ButtonStack } from '../../../../components/button-stack';
import { Callout } from '../../../../components/callout';
import { Text } from '../../../../components/text';
import type { PaymentGatewayId } from '../../types';

/** Introduces the gateway the agency hasn’t added to any store yet. */
export default function GatewaySuggestion( {
	gateway,
	onAdd,
	onLearnMore,
}: {
	gateway: PaymentGatewayId;
	onAdd: () => void;
	onLearnMore: () => void;
} ) {
	const isStripe = gateway === 'stripe';
	return (
		<Callout
			title={
				isStripe
					? __( 'Have clients who can’t use WooPayments?' )
					: __( 'Earn on WooPayments stores too' )
			}
			titleAs="h2"
			description={
				<Text tone="muted">
					{ isStripe
						? __(
								'Add the official Stripe extension to stores that already use Stripe, or that aren’t eligible for WooPayments, and earn revenue share on those payments too.'
							)
						: __(
								'WooPayments is our recommended gateway for eligible stores. Add it to a client’s store and earn revenue share on every payment.'
							) }
				</Text>
			}
			actions={
				<ButtonStack justify="flex-start">
					<Button variant="secondary" size="compact" onClick={ onAdd }>
						{ isStripe ? __( 'Add Stripe to site' ) : __( 'Add WooPayments to site' ) }
					</Button>
					<Button variant="tertiary" size="compact" onClick={ onLearnMore }>
						{ __( 'Learn more' ) }
					</Button>
				</ButtonStack>
			}
		/>
	);
}
