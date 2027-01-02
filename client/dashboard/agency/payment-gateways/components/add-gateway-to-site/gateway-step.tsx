import { __ } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { useId } from 'react';
import { Text } from '../../../../components/text';
import { PAYMENT_GATEWAY_IDS } from '../../utils/gateways';
import GatewayLogo from '../gateway-logo';
import type { PaymentGatewayId } from '../../types';

import './gateway-step.scss';

const getOptions = (): Record< PaymentGatewayId, { title: string; description: string } > => ( {
	woopayments: {
		title: __( 'WooPayments, for most stores' ),
		description: __(
			'Built into WooCommerce, so clients manage payments, disputes, and payouts from their store’s dashboard.'
		),
	},
	stripe: {
		title: __( 'Stripe, for clients who already use it' ),
		description: __(
			'Choose it when a client already has a Stripe account, or their store isn’t eligible for WooPayments.'
		),
	},
} );

export default function GatewayStep( {
	value,
	onChange,
}: {
	value: PaymentGatewayId;
	onChange: ( gateway: PaymentGatewayId ) => void;
} ) {
	const name = useId();
	const options = getOptions();

	return (
		<Stack direction="column" gap="lg">
			<Text>
				{ __(
					'You earn revenue share on both. A store can use either one, and you can choose a different gateway for each client.'
				) }
			</Text>
			<div
				role="radiogroup"
				aria-label={ __( 'Payment gateway' ) }
				className="payment-gateway-options"
			>
				{ PAYMENT_GATEWAY_IDS.map( ( id ) => {
					const inputId = `${ name }-${ id }`;
					const descriptionId = `${ inputId }-description`;
					return (
						<div key={ id } className="payment-gateway-option" data-selected={ id === value }>
							<input
								type="radio"
								id={ inputId }
								name={ name }
								value={ id }
								checked={ id === value }
								aria-describedby={ descriptionId }
								onChange={ () => onChange( id ) }
							/>
							<Stack direction="column" gap="md" align="stretch">
								<Stack
									gap="sm"
									align="center"
									justify="space-between"
									className="payment-gateway-option__header"
								>
									<GatewayLogo gateway={ id } size="large" />
									{ id === 'woopayments' && <Badge intent="stable">{ __( 'Recommended' ) }</Badge> }
								</Stack>
								<Stack direction="column" gap="xs">
									<label htmlFor={ inputId } className="payment-gateway-option__label">
										{ options[ id ].title }
									</label>
									<Text id={ descriptionId } tone="muted">
										{ options[ id ].description }
									</Text>
								</Stack>
							</Stack>
						</div>
					);
				} ) }
			</div>
		</Stack>
	);
}
