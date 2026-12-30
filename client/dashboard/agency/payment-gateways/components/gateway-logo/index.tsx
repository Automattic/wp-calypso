import { PAYMENT_GATEWAYS } from '../../utils/gateways';
import type { PaymentGatewayId } from '../../types';

import './style.scss';

export default function GatewayLogo( {
	gateway,
	size = 'small',
}: {
	gateway: PaymentGatewayId;
	size?: 'small' | 'large';
} ) {
	const { logo, name } = PAYMENT_GATEWAYS[ gateway ];
	return (
		<img
			className="payment-gateway-logo"
			data-gateway={ gateway }
			data-size={ size }
			src={ logo }
			alt={ name }
		/>
	);
}
