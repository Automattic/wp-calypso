import { Button, Icon, Modal } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { check, closeSmall, store } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import { Text } from '../../../../components/text';
import PressableAddonDetails from '../../../pressable/components/pressable-addon-details';
import { isPressableAddon, isWooCommerceProduct } from '../../utils/product-categories';
import { getRevenueShareCardCopy } from '../../utils/product-copy';
import { getProductDescription } from '../../utils/product-descriptions';
import { getProductBenefits, getProductRecommendedFor } from '../../utils/product-info';
import { getProductPriceInfo, getTermAvailabilityNote } from '../../utils/product-pricing';
import { STRIPE_PRODUCT_SLUG, WOOPAYMENTS_PRODUCT_SLUG } from '../../utils/product-slugs';
import { getProductTitle } from '../../utils/product-title';
import { getVendorInfo } from '../../utils/vendor-info';
import { getWooProductUrl } from '../../utils/woo-product-url';
import ProductPrice from '../product-price';
import ProductTile from '../product-tile';
import StripeDetails from '../stripe-details';
import WooPaymentsDetails from '../woopayments-details';
import type { TermPricing } from '../../../term-pricing/hooks/use-term-pricing';
import type { AgencyProduct } from '@automattic/api-core';

const CLIENT_PLUGIN_HELP_URL =
	'https://agencieshelp.automattic.com/knowledge-base/the-automattic-for-agencies-client-plugin/';

interface ProductDetailsModalProps {
	product: AgencyProduct;
	term: TermPricing;
	isReferralMode: boolean;
	inCart: boolean;
	onToggleCart: () => void;
	onClose: () => void;
	/** Set when a product in the cart has its count set there. */
	onOpenCart?: () => void;
}

export default function ProductDetailsModal( {
	product,
	term,
	isReferralMode,
	inCart,
	onToggleCart,
	onClose,
	onOpenCart,
}: ProductDetailsModalProps ) {
	const revenueShareCopy = getRevenueShareCardCopy( product.slug );
	const vendor = getVendorInfo( product.slug );
	const productDescription = getProductDescription( product.slug );
	const { features } = productDescription;
	const description = revenueShareCopy?.description ?? productDescription.description;
	const benefits = getProductBenefits( product );
	const recommendedFor = getProductRecommendedFor( product );
	const wooUrl = isWooCommerceProduct( product ) ? getWooProductUrl( product.slug ) : null;
	const priceInfo = getProductPriceInfo( product, term );
	const termNote = getTermAvailabilityNote( product, term );

	const opensCart = inCart && !! onOpenCart;
	let cta: string = inCart ? __( 'Remove from cart' ) : __( 'Add to cart' );
	if ( opensCart ) {
		cta = __( 'View in cart' );
	} else if ( isReferralMode ) {
		cta = inCart ? __( 'Remove from referral' ) : __( 'Add to referral' );
	}

	return (
		<Modal
			title={ getProductTitle( product.name ) }
			onRequestClose={ onClose }
			className="dashboard-marketplace-products__modal"
			__experimentalHideHeader
		>
			<div className="dashboard-marketplace-products__modal-layout">
				<Button
					className="dashboard-marketplace-products__modal-close"
					icon={ closeSmall }
					label={ __( 'Close' ) }
					onClick={ onClose }
				/>
				<Stack direction="column" gap="xl" className="dashboard-marketplace-products__modal-main">
					<Stack direction="column" gap="lg">
						<Stack gap="md" align="flex-start" justify="flex-start">
							<ProductTile product={ product } />
							<Stack direction="column" gap="xs">
								<Text variant="heading-xl">{ getProductTitle( product.name ) }</Text>
								{ vendor && (
									<Text tone="muted">
										{ createInterpolateElement(
											/* translators: <a /> is the vendor name, linked to their site. */
											__( 'By <a />' ),
											{
												a: (
													<Link openInNewTab href={ vendor.vendorUrl }>
														{ vendor.vendorName }
													</Link>
												),
											}
										) }
									</Text>
								) }
							</Stack>
						</Stack>
						{ description && <Text>{ description }</Text> }
					</Stack>

					{ isPressableAddon( product ) && <PressableAddonDetails product={ product } /> }
					{ product.slug === WOOPAYMENTS_PRODUCT_SLUG && <WooPaymentsDetails /> }
					{ product.slug === STRIPE_PRODUCT_SLUG && <StripeDetails /> }

					{ recommendedFor.length > 0 && (
						<Card>
							<CardBody>
								<Stack gap="md" align="center" justify="flex-start" wrap="wrap">
									<Text variant="heading-md">{ __( 'Great for:' ) }</Text>
									{ recommendedFor.map( ( tag ) => (
										<Stack gap="xs" align="center" justify="flex-start" key={ tag }>
											<Icon icon={ store } size={ 18 } />
											<Text tone="muted">{ tag }</Text>
										</Stack>
									) ) }
								</Stack>
							</CardBody>
						</Card>
					) }

					{ features.length > 0 && (
						<Stack direction="column" gap="sm">
							<Text variant="heading-md">{ __( 'Includes' ) }</Text>
							<ul className="dashboard-marketplace-products__list">
								{ features.map( ( feature ) => (
									<li key={ feature }>
										<Icon icon={ check } size={ 20 } />
										<Text tone="muted">{ feature }</Text>
									</li>
								) ) }
							</ul>
						</Stack>
					) }

					{ benefits.length > 0 && (
						<Stack direction="column" gap="sm">
							<Text variant="heading-md">{ __( 'Benefits' ) }</Text>
							<ul className="dashboard-marketplace-products__list">
								{ benefits.map( ( benefit, index ) => (
									<li key={ index }>
										<Icon icon={ check } size={ 20 } />
										<Text tone="muted">{ benefit }</Text>
									</li>
								) ) }
							</ul>
						</Stack>
					) }

					{ revenueShareCopy && (
						<Text tone="muted">
							{ createInterpolateElement(
								product.slug === STRIPE_PRODUCT_SLUG
									? __(
											'Only sites that have the <a>Automattic for Agencies</a> plugin installed and connected are eligible for revenue share with Stripe.'
										)
									: __(
											'Only sites that have the <a>Automattic for Agencies</a> plugin installed and connected are eligible for revenue share with WooPayments.'
										),
								{
									a: (
										<Link openInNewTab href={ CLIENT_PLUGIN_HELP_URL }>
											{ null }
										</Link>
									),
								}
							) }
						</Text>
					) }

					{ wooUrl && (
						<div className="dashboard-marketplace-products__modal-footer">
							<Link openInNewTab href={ wooUrl }>
								{ __( 'View all details on WooCommerce.com' ) }
							</Link>
						</div>
					) }
				</Stack>

				<Stack
					direction="column"
					gap="lg"
					justify="flex-start"
					className="dashboard-marketplace-products__modal-rail"
				>
					<Card>
						<CardBody>
							<Stack direction="column" gap="xs">
								<ProductPrice priceInfo={ priceInfo } currency={ product.currency } size="large" />
								{ termNote && (
									<Text variant="body-sm" tone="muted">
										{ termNote }
									</Text>
								) }
							</Stack>
						</CardBody>
					</Card>
					<Button
						className="dashboard-marketplace-products__modal-cta"
						variant={ inCart ? 'secondary' : 'primary' }
						__next40pxDefaultSize
						icon={ opensCart ? check : undefined }
						onClick={ opensCart ? onOpenCart : onToggleCart }
					>
						{ cta }
					</Button>
				</Stack>
			</div>
		</Modal>
	);
}
