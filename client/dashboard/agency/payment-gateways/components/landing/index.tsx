import { formatCurrency } from '@automattic/number-formatters';
import {
	Button,
	__experimentalHeading as Heading,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import { Badge, Icon, Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';
import { useContactSupport } from '../../../hooks/use-contact-support';
import { PRODUCT_IMAGES } from '../../../products/components/featured-showcase/showcase';
import {
	Benefits,
	formatCurrencyCompact,
	getBenefits,
} from '../../../woopayments/components/woopayments-landing';
import {
	STRIPE_HOSTING_CREDITS,
	STRIPE_HOSTING_CREDITS_PER_TPV_USD,
	STRIPE_REVENUE_SHARE_BPS,
} from '../../constants';
import { PAYMENT_GATEWAYS, PAYMENT_GATEWAY_IDS } from '../../utils/gateways';
import { getStripeBenefits } from '../../utils/stripe-benefits';
import GatewayLogo from '../gateway-logo';
import type { PaymentGatewayId } from '../../types';

import './style.scss';

interface LandingActions {
	/** Without a gateway, the agency picks one first. */
	onAdd: ( gateway?: PaymentGatewayId ) => void;
	onLearnMore: ( gateway: PaymentGatewayId ) => void;
}

const formatCredits = () =>
	sprintf(
		/* translators: %1$s: hosting credits, e.g. $Y; %2$s: payments volume, e.g. $1M */
		__( '%1$s in Pressable hosting credits per %2$s migrated' ),
		STRIPE_HOSTING_CREDITS,
		formatCurrencyCompact( STRIPE_HOSTING_CREDITS_PER_TPV_USD )
	);

function getGatewayCards(): Record<
	PaymentGatewayId,
	{ title: string; description: string; points: string[]; add: string }
> {
	return {
		woopayments: {
			title: __( 'For most client stores' ),
			description: __(
				'The payment solution built for WooCommerce. Clients manage payments, disputes, and payouts without leaving their store’s dashboard.'
			),
			points: [
				__( 'Up to 5 basis points on Total Payments Volume' ),
				__( 'Earn on new stores and eligible existing ones' ),
				__( 'No third-party dashboard to log in to' ),
			],
			add: __( 'Add WooPayments to site' ),
		},
		stripe: {
			title: __( 'For clients on Stripe' ),
			description: __(
				'The official Stripe extension for WooCommerce. Choose it when a client already has a Stripe account, or can’t use WooPayments.'
			),
			points: [
				sprintf(
					/* translators: %s: basis points, e.g. X */
					__( '%s basis points on Total Payments Volume' ),
					STRIPE_REVENUE_SHARE_BPS
				),
				formatCredits(),
				__( 'Clients keep their own Stripe account' ),
			],
			add: __( 'Add Stripe to site' ),
		},
	};
}

function GatewayCards( { onAdd, onLearnMore }: LandingActions ) {
	const cards = getGatewayCards();
	return (
		<div className="payment-gateways-landing__cards">
			{ PAYMENT_GATEWAY_IDS.map( ( id ) => (
				<div key={ id } className="payment-gateways-landing__card">
					<Stack
						gap="sm"
						align="center"
						justify="space-between"
						className="payment-gateways-landing__card-header"
					>
						<GatewayLogo gateway={ id } size="large" />
						{ id === 'woopayments' && <Badge intent="stable">{ __( 'Recommended' ) }</Badge> }
					</Stack>
					<Stack direction="column" gap="sm">
						<Heading level={ 3 } size={ 20 } weight={ 500 }>
							{ cards[ id ].title }
						</Heading>
						<Text tone="muted">{ cards[ id ].description }</Text>
					</Stack>
					<ul className="payment-gateways-landing__points">
						{ cards[ id ].points.map( ( point ) => (
							<li key={ point }>
								<Icon icon={ check } size={ 20 } />
								<Text>{ point }</Text>
							</li>
						) ) }
					</ul>
					<ButtonStack justify="flex-start" className="payment-gateways-landing__card-actions">
						<Button __next40pxDefaultSize variant="secondary" onClick={ () => onAdd( id ) }>
							{ cards[ id ].add }
						</Button>
						<Button __next40pxDefaultSize variant="tertiary" onClick={ () => onLearnMore( id ) }>
							{ __( 'Learn more' ) }
						</Button>
					</ButtonStack>
				</div>
			) ) }
		</div>
	);
}

function HowItWorks() {
	const steps = [
		{
			id: 'add',
			title: __( 'Add a gateway to a client’s store' ),
			description: __(
				'Pick WooPayments or Stripe for each store. We install the plugin for you.'
			),
		},
		{
			id: 'connect',
			title: __( 'Connect it in WP Admin' ),
			description: __(
				'Finish the gateway’s setup with your client. Keep the Automattic for Agencies plugin connected so we can track the store’s payments.'
			),
		},
		{
			id: 'earn',
			title: __( 'Earn on every eligible payment' ),
			description: __(
				'Track commissions from both gateways here. We pay them quarterly, after a 60-day waiting period.'
			),
		},
	];
	return (
		<section
			className="dashboard-woopayments-landing__block"
			aria-labelledby="payment-gateways-landing-how"
		>
			<Heading id="payment-gateways-landing-how" level={ 2 }>
				{ __( 'How it works' ) }
			</Heading>
			<ol className="payment-gateways-landing__steps">
				{ steps.map( ( step, index ) => (
					<li key={ step.id }>
						<span className="payment-gateways-landing__step-number" aria-hidden="true">
							{ index + 1 }
						</span>
						<Text variant="heading-lg">{ step.title }</Text>
						<Text tone="muted">{ step.description }</Text>
					</li>
				) ) }
			</ol>
		</section>
	);
}

function getCommissionRows() {
	const earnings = ( bps: number, tpv: number ) =>
		sprintf(
			/* translators: 1: yearly earnings, e.g. "$500"; 2: annual payment volume, e.g. "$1M" */
			__( '%1$s/year on %2$s annual TPV' ),
			formatCurrency( ( tpv * bps ) / 10000, 'USD', { stripZeros: true } ),
			formatCurrencyCompact( tpv )
		);
	const share = ( bps: number | string ) =>
		sprintf(
			/* translators: %s: basis points, e.g. 5 */
			__( '%s bps' ),
			String( bps )
		);

	return [
		{
			id: 'woopayments-new',
			gateway: 'woopayments' as const,
			siteType: __( 'New clients' ),
			tpv: __( 'No minimum' ),
			share: share( 5 ),
			earnings: earnings( 5, 1000000 ),
			requirements: __( 'Standard program terms' ),
		},
		{
			id: 'woopayments-existing-1',
			gateway: 'woopayments' as const,
			siteType: __( 'Existing clients, tier 1' ),
			tpv: sprintf(
				/* translators: %s: annual payment volume, e.g. "$1M" */
				__( '%s+/year' ),
				formatCurrencyCompact( 1000000 )
			),
			share: share( 3 ),
			earnings: earnings( 3, 1000000 ),
			requirements: __( 'Register within 30 days of joining' ),
		},
		{
			id: 'woopayments-existing-2',
			gateway: 'woopayments' as const,
			siteType: __( 'Existing clients, tier 2' ),
			tpv: sprintf(
				/* translators: 1: lower annual payment volume, e.g. "$500K"; 2: upper annual payment volume, e.g. "$1M" */
				__( '%1$s-%2$s/year' ),
				formatCurrencyCompact( 500000 ),
				formatCurrencyCompact( 1000000 )
			),
			share: share( 2 ),
			earnings: earnings( 2, 500000 ),
			requirements: __( 'Register within 30 days of joining' ),
		},
		{
			id: 'stripe-new',
			gateway: 'stripe' as const,
			siteType: __( 'Clients you move to the official extension' ),
			tpv: __( 'No minimum' ),
			share: share( STRIPE_REVENUE_SHARE_BPS ),
			earnings: __( 'To be confirmed' ),
			requirements: sprintf(
				/* translators: %s: hosting credits, e.g. "$Y in Pressable hosting credits per $1M migrated" */
				__( 'The store isn’t moving from WooPayments. Also earns %s.' ),
				formatCredits()
			),
		},
	];
}

function CommissionsAtAGlance() {
	return (
		<section
			className="dashboard-woopayments-landing__block"
			aria-labelledby="payment-gateways-landing-commissions"
		>
			<Heading id="payment-gateways-landing-commissions" level={ 2 }>
				{ __( 'Commissions at a glance' ) }
			</Heading>
			<div className="dashboard-woopayments-landing__table-wrapper">
				<table className="dashboard-woopayments-landing__table">
					<thead>
						<tr>
							<th scope="col">{ __( 'Payment gateway' ) }</th>
							<th scope="col">{ __( 'Client type' ) }</th>
							<th scope="col">{ __( 'TPV processed' ) }</th>
							<th scope="col">{ __( 'Revenue share' ) }</th>
							<th scope="col">{ __( 'Example earnings*' ) }</th>
							<th scope="col">{ __( 'Requirements' ) }</th>
						</tr>
					</thead>
					<tbody>
						{ getCommissionRows().map( ( row ) => (
							<tr key={ row.id }>
								<td>
									<GatewayLogo gateway={ row.gateway } />
								</td>
								<th scope="row">{ row.siteType }</th>
								<td>{ row.tpv }</td>
								<td>{ row.share }</td>
								<td>{ row.earnings }</td>
								<td>{ row.requirements }</td>
							</tr>
						) ) }
					</tbody>
				</table>
			</div>
			<div className="dashboard-woopayments-landing__footnotes">
				<p>
					{ __(
						'*Example earnings are calculated annually based on the TPV and revenue share rate shown and are subject to change based on your client’s TPV.'
					) }
				</p>
				<p>
					{ __(
						'bps = basis points (1 bps = 0.01%). TPV = Total Payments Volume. For Stripe, ACH payments and Stripe Capital loans don’t count toward TPV.'
					) }
				</p>
			</div>
		</section>
	);
}

function ClientBenefits() {
	const { recordTracksEvent } = useAnalytics();
	const [ gateway, setGateway ] = useState< PaymentGatewayId >( 'woopayments' );
	return (
		<Benefits
			// Resets “Copied!” when the benefits change.
			key={ gateway }
			columns={ gateway === 'stripe' ? getStripeBenefits() : getBenefits() }
			copyEvent={
				gateway === 'stripe' ? 'calypso_a4a_payment_gateways_stripe_copy_benefits_click' : undefined
			}
			toggle={
				<div className="payment-gateways-landing__toggle">
					<ToggleGroupControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						isBlock
						hideLabelFromVision
						label={ __( 'Payment gateway' ) }
						value={ gateway }
						onChange={ ( value ) => {
							setGateway( value as PaymentGatewayId );
							recordTracksEvent( 'calypso_a4a_payment_gateways_benefits_toggle', {
								gateway: value,
							} );
						} }
					>
						{ PAYMENT_GATEWAY_IDS.map( ( id ) => (
							<ToggleGroupControlOption
								key={ id }
								value={ id }
								label={ PAYMENT_GATEWAYS[ id ].name }
							/>
						) ) }
					</ToggleGroupControl>
				</div>
			}
		/>
	);
}

function Contact() {
	const { recordTracksEvent } = useAnalytics();
	const { openContactForm } = useContactSupport();
	return (
		<div className="payment-gateways-landing__card">
			<Stack gap="lg" align="center" justify="space-between" wrap="wrap">
				<Stack direction="column" gap="xs">
					<Text variant="heading-lg">{ __( 'Not sure which gateway fits a client?' ) }</Text>
					<Text tone="muted">
						{ __( 'Tell us about the store and we’ll help you choose and plan the move.' ) }
					</Text>
				</Stack>
				<Button
					__next40pxDefaultSize
					variant="secondary"
					onClick={ () => {
						recordTracksEvent( 'calypso_a4a_payment_gateways_contact_us_click' );
						openContactForm();
					} }
				>
					{ __( 'Contact us' ) }
				</Button>
			</Stack>
		</div>
	);
}

/**
 * The payment gateways program, for agencies that have no gateway on any store yet. The
 * dashboard’s “Learn more” opens the same content in a modal.
 */
export default function PaymentGatewaysLanding( {
	context = 'page',
	onAdd,
	onLearnMore,
}: LandingActions & { context?: 'page' | 'learn-more' } ) {
	return (
		<section
			className="dashboard-woopayments-landing payment-gateways-landing"
			data-context={ context }
			aria-labelledby="payment-gateways-landing-title"
		>
			<div className="dashboard-woopayments-landing__hero payment-gateways-landing__hero">
				<img src={ PRODUCT_IMAGES[ 'payments-woo' ] } width={ 320 } height={ 264 } alt="" />
				<img src={ PRODUCT_IMAGES[ 'checkout-stripe' ] } width={ 320 } height={ 264 } alt="" />
			</div>
			<div className="dashboard-woopayments-landing__intro">
				<Heading id="payment-gateways-landing-title" level={ 2 }>
					{ __( 'Earn on every payment your clients take' ) }
				</Heading>
				<Text render={ <p /> } className="dashboard-woopayments-landing__summary">
					{ __(
						'Add WooPayments or Stripe to the stores you manage and earn a share of their payments volume. Choose the gateway that fits each client, and track what both earn you in one place.'
					) }
				</Text>
				{ context === 'page' && (
					<div className="dashboard-woopayments-landing__cta">
						<Button __next40pxDefaultSize variant="primary" onClick={ () => onAdd() }>
							{ __( 'Add payment gateway to site' ) }
						</Button>
					</div>
				) }
			</div>
			<div className="dashboard-woopayments-landing__story payment-gateways-landing__story">
				<section
					className="dashboard-woopayments-landing__block"
					aria-labelledby="payment-gateways-landing-choose"
				>
					<Heading id="payment-gateways-landing-choose" level={ 2 }>
						{ __( 'Choose the right gateway for each client' ) }
					</Heading>
					<GatewayCards onAdd={ onAdd } onLearnMore={ onLearnMore } />
				</section>
				<HowItWorks />
				<CommissionsAtAGlance />
				<ClientBenefits />
				<Contact />
			</div>
		</section>
	);
}
