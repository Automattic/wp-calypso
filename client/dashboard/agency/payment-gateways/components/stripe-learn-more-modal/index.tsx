import { formatCurrency } from '@automattic/number-formatters';
import { Button, Modal, __experimentalHeading as Heading } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { external } from '@wordpress/icons';
import { useAnalytics } from '../../../../app/analytics';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';
import { PRODUCT_IMAGES } from '../../../products/components/featured-showcase/showcase';
import { Benefits } from '../../../woopayments/components/woopayments-landing';
import {
	STRIPE_HOSTING_CREDITS,
	STRIPE_HOSTING_CREDITS_PER_TPV_USD,
	STRIPE_REVENUE_SHARE_BPS,
} from '../../constants';
import { getStripeBenefits } from '../../utils/stripe-benefits';
import GatewayLogo from '../gateway-logo';

import '../landing/style.scss';

const STRIPE_PRODUCT_LINK = 'https://woocommerce.com/products/stripe/';

export default function StripeLearnMoreModal( {
	onAdd,
	onClose,
}: {
	onAdd: () => void;
	onClose: () => void;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const formatAmount = ( amount: number ) => formatCurrency( amount, 'USD', { stripZeros: true } );

	return (
		<Modal
			contentLabel={ __( 'About Stripe commissions' ) }
			size="large"
			className="dashboard-woopayments-learn-more-modal"
			onRequestClose={ onClose }
		>
			<section
				className="dashboard-woopayments-landing payment-gateways-landing"
				data-context="learn-more"
				aria-labelledby="stripe-learn-more-title"
			>
				<div className="dashboard-woopayments-landing__hero payment-gateways-landing__hero">
					<img src={ PRODUCT_IMAGES[ 'checkout-stripe' ] } width={ 320 } height={ 264 } alt="" />
				</div>
				<div className="dashboard-woopayments-landing__intro">
					<GatewayLogo gateway="stripe" size="large" />
					<Heading id="stripe-learn-more-title" level={ 2 }>
						{ __( 'Earn on the clients who stay with Stripe' ) }
					</Heading>
					<Text render={ <p /> } className="dashboard-woopayments-landing__summary">
						{ __(
							'Some clients already run on Stripe, and some stores aren’t eligible for WooPayments. Move them to the official Stripe extension and earn revenue share on payments that earn you nothing today.'
						) }
					</Text>
				</div>
				<div className="dashboard-woopayments-landing__story payment-gateways-landing__story">
					<section
						className="dashboard-woopayments-landing__block"
						aria-labelledby="stripe-learn-more-share"
					>
						<Heading id="stripe-learn-more-share" level={ 2 }>
							{ __( 'How revenue share works' ) }
						</Heading>
						<div className="dashboard-woopayments-landing__columns">
							<div className="dashboard-woopayments-landing__panel">
								<Heading level={ 3 }>{ __( 'What you earn' ) }</Heading>
								<p>
									{ sprintf(
										/* translators: %1$s: basis points, e.g. X; %2$s: hosting credits, e.g. $Y; %3$s: payments volume, e.g. $1,000,000 */
										__(
											'%1$s basis points (bps) on the Total Payments Volume (TPV) of client stores you move to the official extension, plus %2$s in Pressable hosting credits for every %3$s in TPV you migrate.'
										),
										STRIPE_REVENUE_SHARE_BPS,
										STRIPE_HOSTING_CREDITS,
										formatAmount( STRIPE_HOSTING_CREDITS_PER_TPV_USD )
									) }
								</p>
							</div>
							<div className="dashboard-woopayments-landing__panel">
								<Heading level={ 3 }>{ __( 'Which stores qualify' ) }</Heading>
								<p>
									{ __(
										'Stores that use another Stripe plugin today, or that are new to Stripe because they can’t use WooPayments. Stores that move from WooPayments don’t qualify, and ACH payments and Stripe Capital loans don’t count toward TPV.'
									) }
								</p>
							</div>
						</div>
					</section>
					<Benefits
						columns={ getStripeBenefits() }
						copyEvent="calypso_a4a_payment_gateways_stripe_copy_benefits_click"
					/>
					<ButtonStack justify="flex-start" wrap>
						<Button __next40pxDefaultSize variant="primary" onClick={ onAdd }>
							{ __( 'Add Stripe to site' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="secondary"
							href={ STRIPE_PRODUCT_LINK }
							target="_blank"
							rel="noopener noreferrer"
							icon={ external }
							iconPosition="right"
							onClick={ () =>
								recordTracksEvent( 'calypso_a4a_payment_gateways_stripe_explore_click' )
							}
						>
							{ __( 'Explore on WooCommerce.com' ) }
						</Button>
					</ButtonStack>
				</div>
			</section>
		</Modal>
	);
}
