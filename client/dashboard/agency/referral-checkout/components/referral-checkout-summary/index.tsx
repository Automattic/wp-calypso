import { formatCurrency } from '@automattic/number-formatters';
import { Button, Tooltip } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { Card, CardBody, CardDivider, CardHeader } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';
import { TextSkeleton } from '../../../../components/text-skeleton';
import { wpcomLink } from '../../../../utils/link';
import {
	WPCOM_CREATOR_PLAN_SLUG,
	WPCOM_HOSTING_FAMILY_SLUG,
} from '../../../hosting/utils/wpcom-hosting';
import { getLicenseCountText } from '../../../products/utils/cart-licenses';
import { getTermSuffix } from '../../../products/utils/product-pricing';
import { getProductTitle } from '../../../products/utils/product-title';
import type { CartLine } from '../../../products/hooks/use-cart-lines';
import type { TermPricing } from '../../../term-pricing/hooks/use-term-pricing';
import type { AgencyProduct } from '@automattic/api-core';

interface ReferralSummaryProps {
	lines: CartLine[];
	/** The development site whose plan the lines are, when there is one. */
	siteUrl?: string;
	currency: string;
	term: TermPricing;
	total: number;
	commission: number;
	/** The lines are still being worked out, as when a site's plan is loading. */
	isLoading?: boolean;
	isTotalReady: boolean;
	/** A cart of free products needs no client: the agency takes it through the checkout. */
	isFreeOnly: boolean;
	/** The agency checkout for a free cart. */
	checkoutUrl: string;
	isUserUnverified: boolean;
	canSend: boolean;
	canCopy: boolean;
	isBusy: boolean;
	onSend: () => void;
	onCopy: () => void;
	onCheckout: () => void;
	onPreview: () => void;
}

const getLineName = ( product: AgencyProduct, quantity: number ) => {
	const name =
		product.slug === WPCOM_CREATOR_PLAN_SLUG
			? __( 'WordPress.com Site' )
			: getProductTitle( product.name );
	return quantity > 1
		? sprintf(
				/* translators: %1$s is the product name, %2$d the quantity. */
				__( '%1$s x %2$d' ),
				name,
				quantity
			)
		: name;
};

export default function ReferralSummary( {
	lines,
	siteUrl,
	currency,
	term,
	total,
	commission,
	isLoading = false,
	isTotalReady,
	isFreeOnly,
	checkoutUrl,
	isUserUnverified,
	canSend,
	canCopy,
	isBusy,
	onSend,
	onCopy,
	onCheckout,
	onPreview,
}: ReferralSummaryProps ) {
	const suffix = getTermSuffix( term );

	const actions = isFreeOnly ? (
		<Stack direction="column" gap="sm">
			<Button
				variant="primary"
				style={ { justifyContent: 'center' } }
				__next40pxDefaultSize
				href={ checkoutUrl }
				disabled={ isUserUnverified }
				onClick={ onCheckout }
			>
				{ __( 'Checkout' ) }
			</Button>
		</Stack>
	) : (
		<Stack direction="column" gap="sm">
			<Button
				variant="primary"
				style={ { justifyContent: 'center' } }
				__next40pxDefaultSize
				isBusy={ isBusy }
				disabled={ ! canSend || isBusy || isUserUnverified }
				onClick={ onSend }
			>
				{ __( 'Send to client' ) }
			</Button>
			<Button
				variant="secondary"
				style={ { justifyContent: 'center' } }
				__next40pxDefaultSize
				isBusy={ isBusy }
				disabled={ ! canCopy || isBusy || isUserUnverified }
				onClick={ onCopy }
			>
				{ __( 'Copy referral link' ) }
			</Button>
			<Button
				variant="link"
				className="referral-checkout__preview-link"
				disabled={ isLoading }
				onClick={ onPreview }
			>
				{ __( 'Preview email' ) }
			</Button>
		</Stack>
	);

	return (
		<Card className="referral-checkout__summary">
			<CardHeader>
				<SectionHeader level={ 2 } title={ __( 'Summary' ) } />
			</CardHeader>
			<CardBody>
				<Stack direction="column" gap="lg">
					<Stack direction="column" gap="sm">
						{ isLoading && (
							<Stack gap="md" align="center" justify="space-between">
								<TextSkeleton length={ 18 } />
								<TextSkeleton length={ 8 } />
							</Stack>
						) }
						{ lines.map( ( { item, product, priceInfo, subtotal } ) => (
							<Stack
								gap="md"
								align="center"
								justify="space-between"
								key={ `${ item.slug }:${ item.siteDomain ?? '' }` }
							>
								<Stack gap="xs" align="flex-start" justify="flex-start">
									<Icon icon={ check } size={ 16 } className="referral-checkout__line-check" />
									<Stack direction="column">
										<Text>{ getLineName( product, priceInfo.isFree ? item.quantity : 1 ) }</Text>
										{ ! priceInfo.isFree && item.quantity > 1 && (
											<Text variant="body-sm" tone="muted">
												<TextBlur isBlurred={ ! isTotalReady }>
													{ getLicenseCountText( {
														quantity: item.quantity,
														unitPrice:
															formatCurrency( subtotal / item.quantity, currency ) + suffix,
														isSite: product.family_slug === WPCOM_HOSTING_FAMILY_SLUG,
													} ) }
												</TextBlur>
											</Text>
										) }
									</Stack>
								</Stack>
								<Text>
									<TextBlur isBlurred={ ! isTotalReady }>
										{ priceInfo.isFree
											? __( 'Free' )
											: formatCurrency( subtotal, currency ) + suffix }
									</TextBlur>
								</Text>
							</Stack>
						) ) }
						{ siteUrl && (
							<Text variant="body-sm" tone="muted">
								{ sprintf(
									/* translators: %s is the address of the site the plan is for. */
									__( 'Site: %s' ),
									siteUrl.replace( /^https?:\/\//, '' )
								) }
							</Text>
						) }
					</Stack>
					<CardDivider />
					{ ! isFreeOnly && (
						<>
							<Stack gap="sm" align="baseline" justify="space-between">
								<Text variant="heading-md">{ __( 'Total your client will pay' ) }</Text>
								<Heading level={ 3 } variant="heading-xl">
									<TextBlur isBlurred={ ! isTotalReady }>
										{ formatCurrency( total, currency ) + suffix }
									</TextBlur>
								</Heading>
							</Stack>
							{ commission > 0 && (
								<Stack gap="sm" align="center" justify="space-between">
									<Text tone="muted">{ __( 'Your estimated commission' ) }</Text>
									<Text tone="muted">
										<TextBlur isBlurred={ ! isTotalReady }>
											{ formatCurrency( commission, currency ) + suffix }
										</TextBlur>
									</Text>
								</Stack>
							) }
						</>
					) }
					{ isUserUnverified ? (
						<Tooltip
							text={ __(
								'Please verify your account’s email in order to begin referring products to clients.'
							) }
						>
							<div>{ actions }</div>
						</Tooltip>
					) : (
						actions
					) }
					{ isUserUnverified && (
						<Text variant="body-sm" tone="muted">
							{ createInterpolateElement(
								__(
									'Please verify your <a>account’s email</a> in order to begin referring products to clients.'
								),
								{ a: <Link href={ wpcomLink( '/me' ) } openInNewTab rel="noreferrer" /> }
							) }
						</Text>
					) }
					{ ! isFreeOnly && (
						<>
							<CardDivider />
							<Stack direction="column" gap="sm">
								<Text variant="body-sm" className="referral-checkout__share-heading">
									{ __( 'When you share this payment request:' ) }
								</Text>
								<Text variant="body-sm" tone="muted">
									{ __(
										'Your client will receive instructions to create a WordPress.com account and complete their purchase. Once their payment is successful, they’ll be enrolled in an automatically renewing subscription (monthly or annual, based on checkout). They can cancel anytime.'
									) }
								</Text>
								<Text variant="body-sm" tone="muted">
									{ __(
										'After their purchase, you’ll be able to manage the products on your client’s behalf.'
									) }
								</Text>
							</Stack>
						</>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
