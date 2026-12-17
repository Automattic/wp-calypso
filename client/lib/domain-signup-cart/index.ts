import { createRequestCartProduct } from '@automattic/shopping-cart';
import type { MinimalRequestCartProduct, RequestCartProduct } from '@automattic/shopping-cart';

const STORAGE_KEY = 'checkout-domain-signup-cart';

type DomainSignupProduct = MinimalRequestCartProduct & {
	is_domain_registration?: boolean;
	is_renewal?: boolean;
	is_gift_purchase?: boolean;
};

export function hasDomainSignupProducts( products: DomainSignupProduct[] ): boolean {
	return (
		products.length > 0 &&
		products.every(
			( product ) =>
				( product.is_domain_registration ?? product.product_slug === 'domain_reg' ) &&
				!! product.meta &&
				! product.is_renewal &&
				! product.is_gift_purchase &&
				product.volume !== 100 &&
				! product.extra?.isGiftPurchase &&
				! product.extra?.purchaseType &&
				! product.extra?.domain_bundle_group_id &&
				! product.extra?.mergeIdenticalItems
		)
	);
}

export interface DomainSignupCart {
	products: RequestCartProduct[];
	coupon: string;
}

export function forgetDomainSignupCart() {
	try {
		window.sessionStorage.removeItem( STORAGE_KEY );
	} catch {}
}

export function saveDomainSignupCart( products: DomainSignupProduct[], coupon = '' ) {
	if ( ! hasDomainSignupProducts( products ) ) {
		forgetDomainSignupCart();
		return;
	}
	try {
		window.sessionStorage.setItem(
			STORAGE_KEY,
			JSON.stringify( {
				products: products.map( ( product ) => ( {
					...createRequestCartProduct( product ),
					is_domain_registration: true,
				} ) ),
				coupon,
			} )
		);
	} catch {}
}

export function readDomainSignupCart(): DomainSignupCart | undefined {
	try {
		const saved = JSON.parse( window.sessionStorage.getItem( STORAGE_KEY ) ?? 'null' );
		if ( ! Array.isArray( saved?.products ) || ! hasDomainSignupProducts( saved.products ) ) {
			return undefined;
		}
		return {
			products: saved.products.map( createRequestCartProduct ),
			coupon: typeof saved.coupon === 'string' ? saved.coupon : '',
		};
	} catch {
		return undefined;
	}
}
