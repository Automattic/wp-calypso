import { Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import PaymentGatewaysLanding from '.';
import type { PaymentGatewayId } from '../../types';

export default function PaymentGatewaysLearnMoreModal( {
	onAdd,
	onLearnMore,
	onClose,
}: {
	onAdd: ( gateway?: PaymentGatewayId ) => void;
	onLearnMore: ( gateway: PaymentGatewayId ) => void;
	onClose: () => void;
} ) {
	return (
		<Modal
			contentLabel={ __( 'About payment gateway commissions' ) }
			size="large"
			className="dashboard-woopayments-learn-more-modal"
			onRequestClose={ onClose }
		>
			<PaymentGatewaysLanding context="learn-more" onAdd={ onAdd } onLearnMore={ onLearnMore } />
		</Modal>
	);
}
