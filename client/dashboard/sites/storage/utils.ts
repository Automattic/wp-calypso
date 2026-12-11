import {
	PRODUCT_1GB_SPACE,
	type Product,
	type Purchase,
	type SiteMediaStorage,
} from '@automattic/api-core';
import { isRemoved } from '../../utils/purchase';

/**
 * Represents a storage tier option for the dropdown.
 */
export interface StorageTierOption {
	quantity: number;
	monthlyPrice: number;
	yearlyPrice: number;
	formattedMonthlyPrice: string;
	currencyCode: string;
}

/**
 * Gets the storage add-on product from the products list.
 */
export function getStorageAddOnProduct( products: Record< number, Product > ): Product {
	const storageProduct = Object.values( products ).find(
		( product ) => product.product_slug === PRODUCT_1GB_SPACE
	);

	if ( ! storageProduct ) {
		throw new Error( 'Storage add-on product not found' );
	}

	return storageProduct;
}

/**
 * Gets the currently purchased storage add-on from a list of purchases.
 */
export function getPurchasedStorageAddOn( purchases: Purchase[] ): Purchase | null {
	const storagePurchase = purchases.find(
		( purchase ) => purchase.product_slug === PRODUCT_1GB_SPACE && ! isRemoved( purchase )
	);

	return storagePurchase ?? null;
}

/**
 * Calculates storage tier options from a storage product's price tier list.
 * Derives available tiers from the product's price_tier_list.
 */
export function getStorageTierOptions( product: Product ): StorageTierOption[] {
	const options: StorageTierOption[] = [];

	// For tiered pricing, use the maximum_units from each tier as the purchasable quantity
	// Filter out tiers without a maximum (usually the last open-ended tier)
	for ( const priceTier of product.price_tier_list ) {
		if ( priceTier.maximum_units && priceTier.maximum_price_monthly_display ) {
			const quantity = priceTier.maximum_units;
			const yearlyPrice = priceTier.maximum_price;
			const monthlyPrice = priceTier.maximum_price / 12;

			options.push( {
				quantity,
				monthlyPrice,
				yearlyPrice,
				formattedMonthlyPrice: priceTier.maximum_price_monthly_display,
				currencyCode: product.currency_code,
			} );
		}
	}

	// Sort by quantity ascending
	return options.sort( ( a, b ) => a.quantity - b.quantity );
}

/**
 * Gets the quantity of storage from a purchase (if it's a tiered product).
 */
export function getPurchasedStorageQuantity( purchase: Purchase | null ): number {
	if ( ! purchase ) {
		return 0;
	}

	// For tiered products, the quantity is stored in renewal_price_tier_usage_quantity
	return purchase.renewal_price_tier_usage_quantity ?? 0;
}

/**
 * Gets the yearly price for a specific storage tier quantity.
 * Returns 0 if the tier is not found.
 */
export function getStorageTierYearlyPrice(
	tierOptions: StorageTierOption[],
	quantity: number
): number {
	const tier = tierOptions.find( ( t ) => t.quantity === quantity );
	return tier?.yearlyPrice ?? 0;
}

const ALERT_FRACTION = 0.8;

const STORAGE_UNITS = [ 'B', 'KB', 'MB', 'GB', 'TB', 'PB' ];

type StorageBytes = Pick< SiteMediaStorage, 'storage_used_bytes' | 'max_storage_bytes' >;

export function getStorageAlertLevel( {
	storage_used_bytes,
	max_storage_bytes,
}: StorageBytes ): 'none' | 'warning' | 'exceeded' {
	const storageFraction = storage_used_bytes / max_storage_bytes;

	if ( storageFraction > 1 ) {
		return 'exceeded';
	} else if ( storageFraction > ALERT_FRACTION ) {
		return 'warning';
	}
	return 'none';
}

export function getStorageUsagePercent( {
	storage_used_bytes,
	max_storage_bytes,
}: StorageBytes ): number {
	return Math.round( ( storage_used_bytes / max_storage_bytes ) * 100 );
}

/**
 * Mirrors WordPress core's `size_format()` so storage figures match wp-admin, minus a trailing `.0`.
 */
export function formatStorage( bytes: number, locale: string ): string {
	let value = Math.max( bytes, 0 );
	let unitIndex = 0;
	while ( value >= 1024 && unitIndex < STORAGE_UNITS.length - 1 ) {
		value /= 1024;
		unitIndex++;
	}
	// Latin digits like `size_format()` and Calypso's `formatNumber()`, even where the locale defaults to native ones.
	const number = new Intl.NumberFormat( locale, {
		maximumFractionDigits: 1,
		numberingSystem: 'latn',
	} ).format( value );
	return `${ number } ${ STORAGE_UNITS[ unitIndex ] }`;
}

/**
 * The API reports each environment's half of the plan quota; production and staging split it evenly.
 */
export function getSharedStorageTotal( {
	max_storage_bytes,
}: Pick< SiteMediaStorage, 'max_storage_bytes' > ): number {
	return max_storage_bytes * 2;
}
