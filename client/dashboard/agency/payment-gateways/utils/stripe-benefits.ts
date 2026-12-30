import { __ } from '@wordpress/i18n';
import type { Benefit } from '../../woopayments/components/woopayments-landing';

const FEES_LINK = 'https://stripe.com/pricing';
const DOCS_LINK = 'https://woocommerce.com/document/stripe/setup-and-configuration/settings-guide/';

export const getStripeBenefits = (): Benefit[][] => [
	[
		{
			id: 'keep-account',
			text: __(
				'Keep your existing Stripe account, along with its history, reporting, and payout settings.'
			),
		},
		{
			id: 'fees',
			text: __(
				'The extension is free. You pay Stripe’s processing fees per transaction. <a>See Stripe’s pricing</a>.'
			),
			links: {
				a: { href: FEES_LINK, event: 'calypso_a4a_payment_gateways_stripe_pricing_click' },
			},
		},
		{
			id: 'payment-methods',
			text: __(
				'Accept cards, Link, Apple Pay, Google Pay, and local payment methods from a single extension.'
			),
		},
		{
			id: 'bnpl',
			text: __( 'Offer buy now, pay later with Klarna, Afterpay, and Affirm.' ),
		},
	],
	[
		{
			id: 'subscriptions',
			text: __( 'Take recurring payments with WooCommerce Subscriptions.' ),
		},
		{
			id: 'fraud',
			text: __( 'Get fraud protection from Stripe Radar.' ),
		},
		{
			id: 'in-person',
			text: __( 'Sell in person with Stripe Terminal or Tap to Pay.' ),
		},
		{
			id: 'docs',
			text: __( 'Follow step-by-step <a>setup guides</a> from the WooCommerce team.' ),
			links: { a: { href: DOCS_LINK, event: 'calypso_a4a_payment_gateways_stripe_docs_click' } },
		},
	],
];
