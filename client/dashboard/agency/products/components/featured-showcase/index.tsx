import { formatCurrency } from '@automattic/number-formatters';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { check, plugins } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import Showcase from '../../../components/showcase';
import stripeLogo from '../../../images/stripe.svg';
import woopaymentsLogo from '../../../images/woopayments.svg';
import {
	getCategoryShortLabels,
	getProductCategories,
	getProductType,
	getTypeLabels,
} from '../../utils/product-categories';
import { getCartActionLabel, getRevenueShareCardCopy } from '../../utils/product-copy';
import { getProductDescription } from '../../utils/product-descriptions';
import { getProductMaker } from '../../utils/product-maker';
import { getProductPriceInfo } from '../../utils/product-pricing';
import {
	BACKUP_STORAGE_FAMILY_SLUG,
	STRIPE_PRODUCT_SLUG,
	WOOPAYMENTS_PRODUCT_SLUG,
} from '../../utils/product-slugs';
import { getProductShortTitle } from '../../utils/product-title';
import { CATEGORY_ICONS } from '../category-tiles';
import ProductTile from '../product-tile';
import { PRODUCT_IMAGES } from './showcase';
import type { ShowcaseItem } from '../../../components/showcase';
import type { TermPricing } from '../../../term-pricing/hooks/use-term-pricing';
import type { ProductCategory } from '../../utils/product-categories';
import type { AgencyProduct } from '@automattic/api-core';

const CATEGORY_DRAWINGS: Partial< Record< ProductCategory, string > > = {
	payments: 'payment',
	merchandising: 'kit',
	shipping: 'rates',
	conversion: 'points',
	'customer-service': 'tracking',
};

// Products whose own drawing says more than their job's.
const PRODUCT_DRAWINGS: Record< string, string > = {
	'woocommerce-gift-cards': 'gift-cards-woo',
};

// Products that show their logo above the title.
const PRODUCT_LOCKUPS: Record< string, { src: string; alt: string; height: number } > = {
	[ WOOPAYMENTS_PRODUCT_SLUG ]: { src: woopaymentsLogo, alt: 'WooPayments', height: 26 },
	[ STRIPE_PRODUCT_SLUG ]: { src: stripeLogo, alt: 'Stripe', height: 40 },
};

function getProductDrawing( product: AgencyProduct ): string | undefined {
	if ( PRODUCT_DRAWINGS[ product.slug ] ) {
		return PRODUCT_IMAGES[ PRODUCT_DRAWINGS[ product.slug ] ];
	}
	const category = getProductCategories( product )[ 0 ];
	const drawing = category && CATEGORY_DRAWINGS[ category ];
	return drawing
		? PRODUCT_IMAGES[ `${ drawing }-${ getProductMaker( product.slug ) }` ]
		: undefined;
}

function getPriceLine( product: AgencyProduct, term: TermPricing ) {
	const priceInfo = getProductPriceInfo( product, term );
	return priceInfo.isFree
		? __( 'Free' )
		: sprintf(
				/* translators: %1$s is the price, %2$s the billing interval, such as "per year". */
				__( '%1$s %2$s' ),
				formatCurrency( priceInfo.price, product.currency ),
				priceInfo.intervalLabel
			);
}

interface FeaturedShowcaseProps {
	products: AgencyProduct[];
	term: TermPricing;
	isReferralMode: boolean;
	isInCart: ( product: AgencyProduct ) => boolean;
	onToggleCart: ( product: AgencyProduct ) => void;
	onViewDetails: ( product: AgencyProduct ) => void;
	/** Set when a product in the cart has its count set there. */
	onOpenCart?: () => void;
}

export default function FeaturedShowcase( {
	products,
	term,
	isReferralMode,
	isInCart,
	onToggleCart,
	onViewDetails,
	onOpenCart,
}: FeaturedShowcaseProps ) {
	const items: ShowcaseItem[] = products.map( ( product ) => {
		const drawing = getProductDrawing( product );
		const category = getProductCategories( product )[ 0 ];
		const revenueShareCopy = getRevenueShareCardCopy( product.slug );
		const inCart = isInCart( product );
		return {
			id: product.slug,
			accent: getProductMaker( product.slug ),
			// Products without a job name their type instead (Plan, Add-on).
			eyebrow: category
				? getCategoryShortLabels()[ category ]
				: getTypeLabels()[ getProductType( product ) ],
			glyph: category ? CATEGORY_ICONS[ category ] : plugins,
			title: revenueShareCopy?.title ?? getProductShortTitle( product ),
			lockup: PRODUCT_LOCKUPS[ product.slug ],
			// The revenue share needs a few words of explanation.
			isWide: !! revenueShareCopy,
			description:
				revenueShareCopy?.description ??
				getProductDescription( product.slug ).description ??
				undefined,
			meta: getPriceLine( product, term ),
			art: drawing ? (
				<img className="dashboard-showcase__image" src={ drawing } alt="" />
			) : (
				<Stack
					gap="md"
					align="center"
					justify="flex-start"
					className="dashboard-marketplace-products__featured-fallback"
				>
					<ProductTile product={ product } />
					<Text variant="heading-md">{ getProductShortTitle( product ) }</Text>
				</Stack>
			),
			action: (
				<Button
					variant="secondary"
					size="compact"
					icon={ inCart ? check : undefined }
					onClick={ () => ( inCart && onOpenCart ? onOpenCart() : onToggleCart( product ) ) }
				>
					{ getCartActionLabel( isReferralMode, inCart, !! onOpenCart ) }
				</Button>
			),
			secondaryAction:
				product.family_slug !== BACKUP_STORAGE_FAMILY_SLUG ? (
					<Button variant="link" onClick={ () => onViewDetails( product ) }>
						{ __( 'View details' ) }
					</Button>
				) : undefined,
		};
	} );

	return (
		<Showcase
			title={ __( 'Featured plugins and add-ons' ) }
			arrowLabels={ {
				previous: __( 'Previous featured plugins and add-ons' ),
				next: __( 'Next featured plugins and add-ons' ),
			} }
			items={ items }
		/>
	);
}
