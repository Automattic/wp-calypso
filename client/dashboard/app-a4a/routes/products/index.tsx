import { activeAgencyQuery, agencyProductsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAgencyApproved } from '../../../agency/approval/utils';
import { matchesCartEntry } from '../../../agency/pressable/utils/memory-addon';
import {
	isPressablePlanLicense,
	pressableLicensesQuery,
} from '../../../agency/pressable/utils/products';
import CartMenu from '../../../agency/products/components/cart-menu';
import CategoryTiles, {
	CategoryMark,
	isProductCategory,
	isTileValue,
} from '../../../agency/products/components/category-tiles';
import FeaturedShowcase from '../../../agency/products/components/featured-showcase';
import FeaturedShowcaseSkeleton from '../../../agency/products/components/featured-showcase/featured-showcase-skeleton';
import MarketplacePromos from '../../../agency/products/components/marketplace-promos';
import ProductCardSkeleton from '../../../agency/products/components/product-card-skeleton';
import ProductDetailsModal from '../../../agency/products/components/product-details-modal';
import ProductStoreCard from '../../../agency/products/components/product-store-card';
import {
	getProductCartRef,
	parseCartEntries,
	useCartOpen,
	useShoppingCart,
} from '../../../agency/products/hooks/use-shopping-cart';
import {
	getBrandLabels,
	getCategoryShortLabels,
	getProductBrand,
	getProductCategories,
	getProductType,
	getTypeLabels,
	isPressableAddon,
} from '../../../agency/products/utils/product-categories';
import {
	getFeaturedProducts,
	getItemId,
	getMarketplaceProducts,
	getProductId,
	getProductListItems,
	getProductSections,
} from '../../../agency/products/utils/product-groups';
import { isFreeProduct } from '../../../agency/products/utils/product-pricing';
import { getProductSearchText } from '../../../agency/products/utils/product-search';
import ReferralModeBand from '../../../agency/referral-mode/components/referral-mode-band';
import ReferralToggle from '../../../agency/referral-mode/components/referral-toggle';
import { useMarketplaceType } from '../../../agency/referral-mode/hooks/use-marketplace-type';
import TermPricingToggle from '../../../agency/term-pricing/components/term-pricing-toggle';
import { useTermPricing } from '../../../agency/term-pricing/hooks/use-term-pricing';
import { useAnalytics } from '../../../app/analytics';
import { useIntlLocale } from '../../../app/locale';
import Grid from '../../../components/grid';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { SectionHeader } from '../../../components/section-header';
import { productsRoute } from './route';
import type { TileValue } from '../../../agency/products/components/category-tiles';
import type {
	ProductBrand,
	ProductCategory,
} from '../../../agency/products/utils/product-categories';
import type {
	ProductListItem,
	ProductSection,
} from '../../../agency/products/utils/product-groups';
import type { AgencyAnnouncementLogo, AgencyProduct } from '@automattic/api-core';
import type { Field, View } from '@wordpress/dataviews';

import '../../../agency/products/style.scss';

const PROMO_LOGOS: readonly AgencyAnnouncementLogo[] = [ 'jetpack', 'woo' ];

const DEFAULT_VIEW: View = {
	type: 'list',
	fields: [],
	search: '',
	filters: [],
	page: 1,
	perPage: 1000,
};

// The classic marketplace's deep-link params, kept so existing links keep working.
interface ProductsSearchParams {
	search_query?: string;
	category?: string;
	product_slug?: string;
	products?: string;
	purchase_type?: string;
}

// Older category keys that differ from the filter values.
const LEGACY_CATEGORY_KEYS: Record< string, TileValue > = {
	'pressable-addon': 'pressable',
	'shipping-delivery-fulfillment': 'shipping',
	'store-content-and-customization': 'store-content',
};

const getSectionTitle = ( key: ProductSection[ 'key' ] | ProductBrand ) => {
	if ( key === 'other' ) {
		return __( 'Plans, add-ons and more' );
	}
	return isProductCategory( key ) ? getCategoryShortLabels()[ key ] : getBrandLabels()[ key ];
};

const PRODUCT_GRID_COLUMNS = 'repeat( auto-fill, minmax( 300px, 1fr ) )';

// TODO: Still missing from the classic Products page:
// - the guided tour
export default function ProductsScreen() {
	const { recordTracksEvent } = useAnalytics();
	const isSmallScreen = useViewportMatch( 'small', '<' );
	const { marketplaceType, updateMarketplaceType } = useMarketplaceType();
	const { termPricing } = useTermPricing();
	const isReferralMode = marketplaceType === 'referral';

	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;

	const { data: allProducts, isLoading } = useQuery( agencyProductsQuery( agencyId ) );

	// Pressable add-ons only make sense for an agency that owns a Pressable plan
	// (not one it referred), except in referral mode, where a client may buy them.
	const { data: pressableLicenses } = useQuery( {
		...pressableLicensesQuery( agencyId ),
		enabled: agencyId > 0,
	} );
	const hasPressablePlan = pressableLicenses?.some( isPressablePlanLicense ) ?? false;
	const showPressableAddons = isReferralMode || hasPressablePlan;

	const products = useMemo( () => {
		const marketplaceProducts = getMarketplaceProducts( allProducts ?? [] );
		return showPressableAddons
			? marketplaceProducts
			: marketplaceProducts.filter( ( product ) => ! isPressableAddon( product ) );
	}, [ allProducts, showPressableAddons ] );

	const searchParams = productsRoute.useSearch() as ProductsSearchParams;
	const {
		items: cartItems,
		hasItem,
		addItem,
		removeItem,
		setItemQuantity,
		replaceItems,
	} = useShoppingCart();
	const [ isCartOpen, setIsCartOpen ] = useCartOpen();
	const [ view, setView ] = useState< View >( () => ( {
		...DEFAULT_VIEW,
		search: searchParams.search_query != null ? String( searchParams.search_query ) : '',
	} ) );
	// The tiles keep their own selection and narrow the list before DataViews
	// sees it, so picking a tile never opens the filter bar or adds a chip; the
	// filter button stays for the finer filters (type, price).
	const [ selectedCategory, setSelectedCategory ] = useState< TileValue | null >( () => {
		const category = searchParams.category
			? ( LEGACY_CATEGORY_KEYS[ searchParams.category ] ?? searchParams.category )
			: null;
		return isTileValue( category ) ? category : null;
	} );

	// `?product_slug=a,b` and `?products=a:2,b:1` replace the cart with those
	// products, as the classic products page does. `products` uses the cart
	// storage layout, so a PHP memory add-on's site is the fifth field
	// (`slug:quantity:::domain`), not the third as in the checkout link.
	const hasPreselected = useRef( false );
	useEffect( () => {
		if ( hasPreselected.current || ! allProducts ) {
			return;
		}
		const productSlug =
			searchParams.product_slug != null ? String( searchParams.product_slug ) : '';
		const productsParam = searchParams.products != null ? String( searchParams.products ) : '';
		if ( ! productSlug && ! productsParam ) {
			return;
		}
		// Classic referral links carry the mode. The cart is stored per mode, so
		// switch first and fill the cart on the next pass.
		if ( searchParams.purchase_type === 'referral' && marketplaceType !== 'referral' ) {
			updateMarketplaceType( 'referral' );
			return;
		}
		const entries = productSlug
			? productSlug.split( ',' ).map( ( slug ) => ( { slug, quantity: 1 } ) )
			: parseCartEntries( productsParam ).map( ( { slug, quantity, siteDomain } ) => ( {
					slug,
					quantity,
					...( siteDomain ? { siteDomain } : {} ),
				} ) );
		// Like classic, only WordPress.com hosting takes a quantity; bundles are not
		// sold under Billing Dragon.
		const known = entries.filter(
			( entry ) =>
				allProducts.some( ( product ) => matchesCartEntry( product, entry ) ) &&
				( entry.quantity === 1 || entry.slug.startsWith( 'wpcom-hosting' ) )
		);
		hasPreselected.current = true;
		replaceItems( known );
	}, [
		allProducts,
		searchParams.product_slug,
		searchParams.products,
		searchParams.purchase_type,
		marketplaceType,
		updateMarketplaceType,
		replaceItems,
	] );
	const [ detailsProduct, setDetailsProduct ] = useState< AgencyProduct | null >( null );

	const fields = useMemo< Field< AgencyProduct >[] >( () => {
		const brandLabels = getBrandLabels();
		const categoryLabels = getCategoryShortLabels();
		const typeLabels = getTypeLabels();
		return [
			{
				id: 'name',
				label: __( 'Name' ),
				type: 'text',
				enableGlobalSearch: true,
				// The search box already matches this text, so it is not offered as a filter too.
				filterBy: false,
				getValue: ( { item } ) => getProductSearchText( item ),
			},
			{
				id: 'category',
				label: __( 'Category' ),
				type: 'text',
				elements: [
					...( Object.keys( brandLabels ) as ProductBrand[] ).map( ( brand ) => ( {
						value: brand,
						label: brandLabels[ brand ],
					} ) ),
					...( Object.keys( categoryLabels ) as ProductCategory[] ).map( ( category ) => ( {
						value: category,
						label: categoryLabels[ category ],
					} ) ),
				],
				// The tiles are the category filter, so the filter button doesn't
				// offer it a second time.
				filterBy: false,
				enableSorting: false,
				getValue: ( { item } ) => [ getProductBrand( item ), ...getProductCategories( item ) ],
			},
			{
				id: 'type',
				label: __( 'Type' ),
				type: 'text',
				// Extension is every WooCommerce product, which the WooCommerce tile
				// already picks, so the filter offers only the types the tiles don't.
				elements: ( Object.keys( typeLabels ) as ( keyof typeof typeLabels )[] )
					.filter( ( type ) => type !== 'extension' )
					.map( ( type ) => ( {
						value: type,
						label: typeLabels[ type ],
					} ) ),
				filterBy: { operators: [ 'is' ] },
				enableSorting: false,
				getValue: ( { item } ) => getProductType( item ),
			},
			{
				id: 'price',
				label: __( 'Price' ),
				type: 'text',
				elements: [
					{ value: 'free', label: __( 'Free' ) },
					{ value: 'paid', label: __( 'Paid' ) },
				],
				filterBy: { operators: [ 'is' ] },
				enableSorting: false,
				getValue: ( { item } ) => ( isFreeProduct( item ) ? 'free' : 'paid' ),
			},
		];
	}, [] );

	const productBrands = useMemo(
		() => [ ...new Set( products.map( getProductBrand ) ) ],
		[ products ]
	);
	// A pick only counts while its tile is shown: a brand tile goes when the list
	// has no products of that brand (Pressable add-ons outside referral mode).
	const activeCategory =
		selectedCategory &&
		( isProductCategory( selectedCategory ) || productBrands.includes( selectedCategory ) )
			? selectedCategory
			: null;
	const tileProducts = useMemo(
		() =>
			activeCategory
				? products.filter( ( product ) =>
						[ getProductBrand( product ), ...getProductCategories( product ) ].includes(
							activeCategory
						)
					)
				: products,
		[ products, activeCategory ]
	);
	const { data: filteredProducts } = useMemo(
		() => filterSortAndPaginate( tileProducts, view, fields ),
		[ tileProducts, view, fields ]
	);
	const isNarrowed =
		activeCategory !== null || view.search !== '' || ( view.filters?.length ?? 0 ) > 0;
	const locale = useIntlLocale();
	const featuredProducts = useMemo( () => getFeaturedProducts( products ), [ products ] );
	const sections = useMemo(
		() => ( isNarrowed ? [] : getProductSections( products, locale ) ),
		[ isNarrowed, products, locale ]
	);
	const filteredItems = useMemo(
		() => ( isNarrowed ? getProductListItems( filteredProducts, locale ) : [] ),
		[ isNarrowed, filteredProducts, locale ]
	);
	const resultCount = sprintf(
		/* translators: %d: number of matching products */
		_n( '%d product', '%d products', filteredItems.length ),
		filteredItems.length
	);
	const pickedCategory =
		activeCategory && ! view.search && ( view.filters?.length ?? 0 ) === 0 ? activeCategory : null;

	const handleViewChange = ( nextView: View ) => {
		if ( nextView.search !== view.search ) {
			recordTracksEvent( 'calypso_a4a_marketplace_products_overview_input_search', {
				search_query: nextView.search,
			} );
		}
		if ( nextView.filters !== view.filters ) {
			if ( ( nextView.filters?.length ?? 0 ) === 0 && ( view.filters?.length ?? 0 ) > 0 ) {
				recordTracksEvent( 'calypso_a4a_marketplace_products_overview_reset_filter' );
			} else {
				const selected = ( id: string ) =>
					( nextView.filters ?? [] )
						.filter( ( filter ) => filter.field === id )
						.flatMap( ( filter ) => filter.value )
						.join( ',' );
				recordTracksEvent( 'calypso_a4a_marketplace_products_overview_select_filter', {
					types: selected( 'type' ),
					prices: selected( 'price' ),
				} );
			}
		}
		setView( nextView );
	};

	const handleTileSelect = ( category: TileValue | null ) => {
		if ( category ) {
			recordTracksEvent( 'calypso_a4a_marketplace_product_category_selected', { category } );
		}
		setSelectedCategory( category );
		setView( ( current ) => ( { ...current, page: 1 } ) );
	};

	const toggleCart = useCallback(
		( product: AgencyProduct ) => {
			const cartRef = getProductCartRef( product );
			const wasInCart = hasItem( cartRef );
			if ( wasInCart ) {
				removeItem( cartRef );
			} else {
				addItem( cartRef );
			}
			recordTracksEvent(
				wasInCart
					? 'calypso_a4a_marketplace_products_overview_unselect_product'
					: 'calypso_a4a_marketplace_products_overview_select_product',
				{
					product: product.slug,
					quantity: 1,
					purchase_mode: marketplaceType,
					term_pricing: termPricing,
				}
			);
		},
		[ hasItem, addItem, removeItem, recordTracksEvent, marketplaceType, termPricing ]
	);

	const isProductInCart = useCallback(
		( product: AgencyProduct ) => hasItem( getProductCartRef( product ) ),
		[ hasItem ]
	);

	const isLegacyBilling = agency?.billing_system === 'legacy';
	// The cart hangs off the page header, so "View in cart" further down the
	// page scrolls back up to it.
	const openCart = useCallback( () => {
		setIsCartOpen( true );
		window.scrollTo( { top: 0, behavior: 'smooth' } );
	}, [ setIsCartOpen ] );
	// Only a Billing Dragon purchase sets counts in the cart, so only then does a
	// product in the cart open it.
	const opensCart = ! isReferralMode && ! isLegacyBilling;

	const openDetails = ( product: AgencyProduct ) => {
		recordTracksEvent( 'calypso_marketplace_products_overview_product_view', {
			product: product.slug,
		} );
		setDetailsProduct( product );
	};

	const renderGrid = ( items: ProductListItem[] ) => (
		<Grid templateColumns={ PRODUCT_GRID_COLUMNS } gap="lg">
			{ items.map( ( item ) => (
				<ProductStoreCard
					key={ getItemId( item ) }
					item={ item }
					term={ termPricing }
					isReferralMode={ isReferralMode }
					isInCart={ isProductInCart }
					onToggleCart={ toggleCart }
					onViewDetails={ openDetails }
					onOpenCart={ opensCart ? openCart : undefined }
					onSelectVariant={ ( product ) =>
						recordTracksEvent( 'calypso_a4a_marketplace_products_overview_variant_option_click', {
							product: product.slug,
						} )
					}
				/>
			) ) }
		</Grid>
	);

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Extend your clients’ sites' ) }
					description={ __(
						'Buy extensions, plans, and add-ons directly, or refer them to clients and earn commission.'
					) }
					actions={
						<Stack gap="lg" align="center" justify="space-between" wrap="wrap">
							{ /* Below 600px the billing term drops "Billed" so the row still fits. */ }
							<TermPricingToggle short={ isSmallScreen } />
							{ /* Refer and the cart wrap together, so the cart never sits alone. */ }
							<Stack gap="lg" align="center" justify="space-between">
								<ReferralToggle kind="products" />
								<CartMenu
									items={ cartItems }
									products={ allProducts ?? [] }
									term={ termPricing }
									isReferralMode={ isReferralMode }
									isAgencyApproved={ isAgencyApproved( agency ) }
									isLegacyBilling={ isLegacyBilling }
									open={ isCartOpen }
									onToggle={ setIsCartOpen }
									onRemove={ removeItem }
									onSetQuantity={ setItemQuantity }
								/>
							</Stack>
						</Stack>
					}
				/>
			}
		>
			{ isReferralMode && <ReferralModeBand kind="products" /> }
			{ /* The products a promo leads to are listed right below, so its primary CTA is left out. */ }
			<MarketplacePromos
				agencyId={ agencyId }
				logos={ PROMO_LOGOS }
				placement="products"
				hidePrimaryCta
			/>
			{ detailsProduct && (
				<ProductDetailsModal
					product={ detailsProduct }
					term={ termPricing }
					isReferralMode={ isReferralMode }
					inCart={ isProductInCart( detailsProduct ) }
					onToggleCart={ () => toggleCart( detailsProduct ) }
					onClose={ () => setDetailsProduct( null ) }
					onOpenCart={
						opensCart
							? () => {
									setDetailsProduct( null );
									openCart();
								}
							: undefined
					}
				/>
			) }
			{ isLoading && <FeaturedShowcaseSkeleton /> }
			{ ! isLoading && featuredProducts.length > 0 && (
				<FeaturedShowcase
					products={ featuredProducts }
					term={ termPricing }
					isReferralMode={ isReferralMode }
					isInCart={ isProductInCart }
					onToggleCart={ toggleCart }
					onViewDetails={ openDetails }
					onOpenCart={ opensCart ? openCart : undefined }
				/>
			) }
			<div className="dashboard-marketplace-products__filters">
				<DataViews< AgencyProduct >
					data={ products }
					getItemId={ getProductId }
					fields={ fields }
					view={ view }
					onChangeView={ handleViewChange }
					paginationInfo={ { totalItems: products.length, totalPages: 1 } }
					defaultLayouts={ { list: {} } }
					search
				>
					<CategoryTiles
						selected={ activeCategory }
						onSelect={ handleTileSelect }
						brands={ productBrands }
						lead={
							<Stack
								gap="sm"
								align="center"
								justify="flex-start"
								wrap="wrap"
								className="dashboard-marketplace-products__toolbar"
							>
								<DataViews.Search />
								<DataViews.FiltersToggle />
								<DataViews.FiltersToggled />
							</Stack>
						}
					/>
				</DataViews>
			</div>
			{ isLoading && (
				<Grid templateColumns={ PRODUCT_GRID_COLUMNS } gap="lg">
					{ Array.from( { length: 4 }, ( _, index ) => (
						<ProductCardSkeleton key={ index } />
					) ) }
				</Grid>
			) }
			{ ! isLoading && isNarrowed && (
				<Stack
					direction="column"
					gap="lg"
					justify="flex-start"
					className="dashboard-marketplace-products__results"
				>
					{ pickedCategory ? (
						<SectionHeader
							level={ 2 }
							title={
								<>
									{ getSectionTitle( pickedCategory ) }
									<Text
										variant="muted"
										size={ 15 }
										weight={ 400 }
										className="dashboard-marketplace-products__job-count"
									>
										{ resultCount }
									</Text>
								</>
							}
							decoration={ <CategoryMark section={ pickedCategory } /> }
						/>
					) : (
						<SectionHeader level={ 2 } title={ resultCount } />
					) }
					{ filteredItems.length === 0 ? (
						<Stack direction="column" gap="xs">
							<Text weight={ 500 }>{ __( 'Sorry, no results found.' ) }</Text>
							<Text variant="muted">
								{ __(
									'Please try refining your search and filtering to find what you’re looking for.'
								) }
							</Text>
						</Stack>
					) : (
						renderGrid( filteredItems )
					) }
				</Stack>
			) }
			{ ! isLoading && ! isNarrowed && (
				<Stack direction="column" gap="3xl">
					{ sections.map( ( section ) => (
						<Stack direction="column" gap="lg" key={ section.key }>
							<SectionHeader
								level={ 2 }
								title={ getSectionTitle( section.key ) }
								decoration={ <CategoryMark section={ section.key } /> }
							/>
							{ renderGrid( section.items ) }
						</Stack>
					) ) }
				</Stack>
			) }
		</PageLayout>
	);
}
