import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ActionList } from '../../../../components/action-list';
import Notice from '../../../../components/notice';
import { PAYMENT_GATEWAYS } from '../../utils/gateways';
import type { PaymentGatewayId } from '../../types';

interface SetupStepsProps {
	gateway: PaymentGatewayId;
	wpAdminInstallUrl: string;
	isInstalled: boolean;
	isInstalling: boolean;
	hasError: boolean;
	otherActiveGateways: PaymentGatewayId[];
	hasThirdPartyStripePlugin: boolean;
	onInstallClick: () => void;
	onVisitWpAdminClick: () => void;
	onViewCommissionsClick: () => void;
}

export default function SetupSteps( {
	gateway,
	wpAdminInstallUrl,
	isInstalled,
	isInstalling,
	hasError,
	otherActiveGateways,
	hasThirdPartyStripePlugin,
	onInstallClick,
	onVisitWpAdminClick,
	onViewCommissionsClick,
}: SetupStepsProps ) {
	const { name } = PAYMENT_GATEWAYS[ gateway ];
	const isStripe = gateway === 'stripe';

	return (
		<Stack direction="column" gap="xl">
			{ hasError && (
				<Notice variant="error">
					{ sprintf(
						/* translators: %s: payment gateway, e.g. Stripe */
						__( '%s couldn’t be installed automatically. Install it from WP Admin instead.' ),
						name
					) }
				</Notice>
			) }
			{ isStripe && otherActiveGateways.includes( 'woopayments' ) && (
				<Notice variant="warning" title={ __( 'This store already has WooPayments.' ) }>
					{ __(
						'Moving a store from WooPayments to Stripe doesn’t qualify for revenue share, so you’d stop earning on the payments that move.'
					) }
				</Notice>
			) }
			{ isStripe && hasThirdPartyStripePlugin && (
				<Notice title={ __( 'This store uses another Stripe plugin.' ) }>
					{ __(
						'Once you’ve connected the official extension, turn the other plugin off so customers see a single card form and your earnings are tracked.'
					) }
				</Notice>
			) }
			<ActionList title={ __( 'Next steps' ) }>
				{ isStripe && (
					<ActionList.ActionItem
						layout="stacked"
						title={ __( 'Check for subscriptions and saved cards' ) }
						description={ __(
							'Moving from another Stripe plugin takes more care on stores that renew subscriptions or save customers’ cards. Try it on a staging site first, and confirm that renewals go through.'
						) }
					/>
				) }
				<ActionList.ActionItem
					layout="stacked"
					title={ sprintf(
						/* translators: %s: payment gateway, e.g. Stripe */
						__( 'Install and activate %s' ),
						name
					) }
					description={ __(
						'Click the button and we’ll automatically install and activate the plugin for you. Then we’ll launch WP Admin so you can configure the final steps.'
					) }
					actions={
						hasError ? (
							<Button
								variant="primary"
								size="compact"
								href={ wpAdminInstallUrl }
								target="_blank"
								rel="noopener noreferrer"
								onClick={ onVisitWpAdminClick }
							>
								{ __( 'Visit WP Admin ↗' ) }
							</Button>
						) : (
							<Button
								variant="primary"
								size="compact"
								disabled={ isInstalling }
								accessibleWhenDisabled
								isBusy={ isInstalling }
								onClick={ onInstallClick }
							>
								{ isInstalled
									? __( 'Finish setup ↗' )
									: sprintf(
											/* translators: %s: payment gateway, e.g. Stripe */
											__( 'Install the %s plugin ↗' ),
											name
										) }
							</Button>
						)
					}
				/>
			</ActionList>
			<Stack gap="sm" align="center" justify="flex-start">
				<Button variant="tertiary" onClick={ onViewCommissionsClick }>
					{ __( 'View commissions' ) }
				</Button>
			</Stack>
		</Stack>
	);
}
