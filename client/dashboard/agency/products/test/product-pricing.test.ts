import {
	applyPromotionToTotal,
	getProductBillingTerm,
	getProductPriceInfo,
	getTermAvailabilityNote,
	getWpcomPlanPrice,
	getWpcomTieredPrice,
	getWpcomTierPrices,
	getWpcomTierRanges,
	hasWpcomVolumeTiers,
	isFreeProduct,
} from '../utils/product-pricing';
import type { AgencyProduct } from '@automattic/api-core';

const product = ( overrides: Partial< AgencyProduct > ): AgencyProduct => ( {
	name: 'Product',
	slug: 'product',
	product_id: 1,
	currency: 'USD',
	family_slug: 'jetpack-products',
	...overrides,
} );

const bothTerms = product( {
	monthly_product_id: 2015,
	yearly_product_id: 2014,
	monthly_price: 24.95,
	yearly_price: 299.4,
} );

const monthlyOnly = product( {
	slug: 'jetpack-backup-addon-storage-10gb-monthly',
	monthly_product_id: 2040,
	monthly_price: 2.95,
} );

const introductory = product( {
	slug: 'pressable-signature-1',
	family_slug: 'pressable-hosting',
	monthly_product_id: 2,
	yearly_product_id: 3,
	monthly_price: 25,
	monthly_introductory_price: 18.75,
	yearly_price: 250,
	yearly_introductory_price: 125,
} );

describe( 'isFreeProduct', () => {
	test( 'is free when neither term has a price', () => {
		expect( isFreeProduct( product( { yearly_product_id: 5, yearly_price: 0 } ) ) ).toBe( true );
		expect( isFreeProduct( bothTerms ) ).toBe( false );
	} );
} );

describe( 'getProductBillingTerm', () => {
	test( 'keeps the selected term when the product is sold on it', () => {
		expect( getProductBillingTerm( bothTerms, 'monthly' ) ).toBe( 'monthly' );
		expect( getProductBillingTerm( bothTerms, 'yearly' ) ).toBe( 'yearly' );
	} );

	test( 'falls back to the other term when the product lacks an id for it', () => {
		expect( getProductBillingTerm( monthlyOnly, 'yearly' ) ).toBe( 'monthly' );
	} );
} );

describe( 'getProductPriceInfo', () => {
	test( 'returns the selected term price', () => {
		expect( getProductPriceInfo( bothTerms, 'yearly' ) ).toEqual( {
			price: 299.4,
			discountPercentage: 0,
			intervalLabel: 'per year',
			billingTerm: 'yearly',
			isFree: false,
		} );
		expect( getProductPriceInfo( bothTerms, 'monthly' ).price ).toBe( 24.95 );
	} );

	test( 'converts the other term price when the product is not sold on the selected term', () => {
		const info = getProductPriceInfo( monthlyOnly, 'yearly' );
		expect( info.price ).toBeCloseTo( 35.4 );
		expect( info ).toMatchObject( {
			discountPercentage: 0,
			intervalLabel: 'per year, billed monthly',
			billingTerm: 'monthly',
			isFree: false,
		} );
	} );

	test( 'applies the introductory price of the selected term', () => {
		expect( getProductPriceInfo( introductory, 'monthly' ) ).toEqual( {
			price: 18.75,
			regularPrice: 25,
			discountPercentage: 25,
			intervalLabel: 'per month',
			billingTerm: 'monthly',
			isFree: false,
		} );
		expect( getProductPriceInfo( introductory, 'yearly' ) ).toMatchObject( {
			price: 125,
			regularPrice: 250,
			discountPercentage: 50,
		} );
	} );

	test( 'can ignore the introductory price', () => {
		expect(
			getProductPriceInfo( introductory, 'monthly', { applyIntroductoryPrice: false } )
		).toEqual( {
			price: 25,
			discountPercentage: 0,
			intervalLabel: 'per month',
			billingTerm: 'monthly',
			isFree: false,
		} );
	} );
} );

describe( 'getTermAvailabilityNote', () => {
	test( 'only notes a term switch for paid products', () => {
		expect( getTermAvailabilityNote( bothTerms, 'yearly' ) ).toBeUndefined();
		expect( getTermAvailabilityNote( monthlyOnly, 'yearly' ) ).toBe(
			'This product is not available for yearly billing. We will bill you monthly instead.'
		);
		expect(
			getTermAvailabilityNote( product( { yearly_product_id: 5, yearly_price: 0 } ), 'monthly' )
		).toBeUndefined();
	} );
} );

describe( 'WordPress.com promotions', () => {
	const wpcom = ( overrides: Partial< AgencyProduct > = {} ) =>
		product( {
			slug: 'wpcom-hosting-business',
			family_slug: 'wpcom-hosting',
			yearly_product_id: 3,
			yearly_price: 300,
			tier_yearly_prices: [
				{ units: 2, price: 300, promotional_price: 225 },
				{ units: 5, price: 150, promotional_price: 112.5 },
			],
			...overrides,
		} );
	const promotion = { price: 225, discount: 25, ends_at: '2999-12-04T00:00:00+00:00' };

	test( 'prices every tier, including a single site, at its promotional price', () => {
		expect( getWpcomTierPrices( wpcom( { yearly_promotion: promotion } ), 'yearly' ) ).toEqual( [
			{ units: 1, pricePerUnit: 225, regularPricePerUnit: 300, discountPercentage: 25 },
			{ units: 2, pricePerUnit: 225, regularPricePerUnit: 300, discountPercentage: 25 },
			{ units: 5, pricePerUnit: 112.5, regularPricePerUnit: 150, discountPercentage: 63 },
		] );
	} );

	test( 'strikes through the regular price and returns the promotion', () => {
		expect(
			getWpcomTieredPrice( wpcom( { yearly_promotion: promotion } ), 3, 'yearly', 3 )
		).toEqual( {
			basePricePerUnit: 300,
			pricePerUnit: 112.5,
			actualCost: 900,
			discountedCost: 337.5,
			discountPercentage: 63,
			promotion,
		} );
	} );

	test( 'prices the promotion like checkout, off the line total', () => {
		const plan = wpcom( {
			yearly_price: 264,
			yearly_promotion: { ...promotion, price: 198 },
			tier_yearly_prices: [ { units: 4, price: 158.5, promotional_price: 118.87 } ],
		} );
		// 4 × 118.87 would be 475.48; checkout charges 25% off 634.
		expect( getWpcomTieredPrice( plan, 4, 'yearly' ).discountedCost ).toBe( 475.5 );
	} );

	test( 'rounds the promotional total down to whole yen for JPY', () => {
		const plan = wpcom( {
			currency: 'JPY',
			yearly_price: 43854,
			yearly_promotion: { ...promotion, price: 32890 },
			tier_yearly_prices: [ { units: 2, price: 43854, promotional_price: 32890 } ],
		} );
		expect( getWpcomTieredPrice( plan, 1, 'yearly' ).discountedCost ).toBe( 32890 );
		// 2 × 32890 would be 65780; checkout charges 25% off 87708.
		expect( getWpcomTieredPrice( plan, 2, 'yearly' ).discountedCost ).toBe( 65781 );
	} );

	test( 'ignores promotional tier prices without an active promotion', () => {
		const ended = { ...promotion, ends_at: '2000-01-01T00:00:00+00:00' };
		for ( const plan of [ wpcom(), wpcom( { yearly_promotion: ended } ) ] ) {
			const pricing = getWpcomTieredPrice( plan, 5, 'yearly' );
			expect( pricing.pricePerUnit ).toBe( 150 );
			expect( pricing.promotion ).toBeUndefined();
		}
	} );
} );

describe( 'applyPromotionToTotal', () => {
	test.each( [
		[ 'JPY', 43854, 32890 ],
		[ 'JPY', 87708, 65781 ],
		[ 'EUR', 634, 475.5 ],
		[ 'GBP', 562.5, 421.87 ],
	] )( 'takes 25%% off %s %s and rounds down to %s', ( currency, amount, expected ) => {
		expect( applyPromotionToTotal( amount, 25, currency ) ).toBe( expected );
	} );
} );

describe( 'WordPress.com plan prices', () => {
	const personal = product( {
		slug: 'wpcom-hosting-personal',
		family_slug: 'wpcom-hosting',
		monthly_product_id: 3352,
		yearly_product_id: 3350,
		monthly_price: 6,
		yearly_price: 48,
	} );
	const business = product( {
		slug: 'wpcom-hosting-business',
		family_slug: 'wpcom-hosting',
		monthly_product_id: 3301,
		yearly_product_id: 3300,
		monthly_price: 40,
		yearly_price: 400,
		tier_yearly_prices: [
			{ units: 5, price: 360 },
			{ units: 8, price: 340 },
			{ units: 10, price: 320 },
		],
	} );

	test( 'only Business is priced by volume', () => {
		expect( hasWpcomVolumeTiers( business ) ).toBe( true );
		expect( hasWpcomVolumeTiers( personal ) ).toBe( false );
	} );

	test( 'groups the Business ladder into ranges of sites at the same price', () => {
		expect(
			getWpcomTierRanges( getWpcomTierPrices( business, 'yearly' ) ).map(
				( { units, lastUnits, pricePerUnit } ) => ( { units, lastUnits, pricePerUnit } )
			)
		).toEqual( [
			{ units: 1, lastUnits: 4, pricePerUnit: 400 },
			{ units: 5, lastUnits: 7, pricePerUnit: 360 },
			{ units: 8, lastUnits: 9, pricePerUnit: 340 },
			{ units: 10, lastUnits: undefined, pricePerUnit: 320 },
		] );
	} );

	test( 'prices Business by its volume tier, owned sites included', () => {
		expect( getWpcomPlanPrice( business, 2, 'yearly', 8 ) ).toEqual( {
			...getWpcomTieredPrice( business, 2, 'yearly', 8 ),
			billingTerm: 'yearly',
		} );
		expect( getWpcomPlanPrice( business, 2, 'yearly', 8 ).discountedCost ).toBe( 640 );
	} );

	test( 'prices Personal at one price per site, whatever the agency owns', () => {
		expect( getWpcomPlanPrice( personal, 3, 'yearly', 40 ) ).toEqual( {
			basePricePerUnit: 48,
			pricePerUnit: 48,
			actualCost: 144,
			discountedCost: 144,
			discountPercentage: 0,
			promotion: undefined,
			billingTerm: 'yearly',
		} );
		expect( getWpcomPlanPrice( personal, 3, 'monthly' ).discountedCost ).toBe( 18 );
	} );

	test( 'applies an introductory price to a flat plan', () => {
		const pricing = getWpcomPlanPrice(
			product( { ...personal, yearly_introductory_price: 36 } ),
			2,
			'yearly'
		);
		expect( pricing ).toMatchObject( {
			basePricePerUnit: 48,
			pricePerUnit: 36,
			actualCost: 96,
			discountedCost: 72,
			discountPercentage: 25,
		} );
	} );

	test( 'applies a promotion to a flat plan off the line total, like checkout', () => {
		const promotion = { price: 36, discount: 25, ends_at: '2999-12-04T00:00:00+00:00' };
		const pricing = getWpcomPlanPrice(
			product( { ...personal, yearly_promotion: promotion } ),
			3,
			'yearly'
		);
		expect( pricing ).toMatchObject( {
			pricePerUnit: 36,
			discountedCost: 108,
			promotion,
		} );
	} );

	test( 'bills a flat plan on the term it is sold on', () => {
		const yearlyOnly = product( {
			...personal,
			monthly_product_id: undefined,
			monthly_price: undefined,
			monthly_promotion: { price: 1, discount: 50, ends_at: '2999-12-04T00:00:00+00:00' },
		} );
		const pricing = getWpcomPlanPrice( yearlyOnly, 1, 'monthly' );
		expect( pricing.billingTerm ).toBe( 'yearly' );
		expect( pricing.promotion ).toBeUndefined();
	} );
} );
