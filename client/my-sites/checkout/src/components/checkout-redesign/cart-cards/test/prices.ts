import {
	getDomainLengthDueToday,
	getMonthlyPrice,
	getRenewalPrice,
	getSavingPercent,
} from '../prices';
import type { WPCOMProductVariant } from '../../../item-variation-picker';

const variant = ( overrides: Partial< WPCOMProductVariant > ): WPCOMProductVariant => ( {
	priceInteger: 900,
	termIntervalInMonths: 1,
	termIntervalInDays: 31,
	currency: 'EUR',
	productId: 1,
	productSlug: 'personal-bundle-monthly',
	variantLabel: { noun: 'Month', adjective: 'Monthly' },
	introductoryTerm: '',
	introductoryInterval: 0,
	priceBeforeDiscounts: 900,
	productBillingTermInMonths: 1,
	...overrides,
} );

const monthly = variant( {} );
const yearly = variant( {
	productId: 2,
	productSlug: 'personal-bundle',
	termIntervalInMonths: 12,
	termIntervalInDays: 365,
	priceInteger: 4800,
	priceBeforeDiscounts: 4800,
	productBillingTermInMonths: 12,
	variantLabel: { noun: 'One year', adjective: 'Annual' },
} );

describe( 'getMonthlyPrice', () => {
	it( 'spreads a term over its months', () => {
		expect( getMonthlyPrice( monthly ) ).toBe( 900 );
		expect( getMonthlyPrice( yearly ) ).toBe( 400 );
	} );

	it( 'prices a one-month introductory offer over that month', () => {
		expect(
			getMonthlyPrice( { ...yearly, introductoryTerm: 'month', introductoryInterval: 1 } )
		).toBe( 4800 );
	} );
} );

describe( 'getSavingPercent', () => {
	it( 'is the saving against the compared term, rounded down as today', () => {
		expect( getSavingPercent( yearly, monthly ) ).toBe( 55 );
	} );

	it( 'is nothing against itself or with nothing to compare', () => {
		expect( getSavingPercent( monthly, monthly ) ).toBe( 0 );
		expect( getSavingPercent( yearly ) ).toBe( 0 );
	} );
} );

describe( 'getRenewalPrice', () => {
	it( 'is the price before first-term discounts', () => {
		expect( getRenewalPrice( { ...yearly, priceInteger: 2400 } ) ).toBe( 4800 );
	} );
} );

describe( 'getDomainLengthDueToday', () => {
	// A .com's lengths as the cart lists them: €13 a year, and 100 years for €2,000.
	const domainLength = ( years: number, priceInteger: number ) =>
		variant( {
			productId: 6,
			productSlug: 'domain_reg',
			volume: years,
			termIntervalInMonths: years * 12,
			productBillingTermInMonths: years * 12,
			priceInteger,
			priceBeforeDiscounts: priceInteger,
		} );
	const lengths = [ 1, 2, 10 ].map( ( years ) => domainLength( years, years * 1300 ) );
	const hundredYears = domainLength( 100, 200000 );
	const all = [ ...lengths, hundredYears ];

	it( 'takes the plan’s free first year off every length of its domain', () => {
		expect( lengths.map( ( length ) => getDomainLengthDueToday( length, all, true ) ) ).toEqual( [
			0, 1300, 11700,
		] );
	} );

	it( 'gives no free year on a 100-year registration', () => {
		expect( getDomainLengthDueToday( hundredYears, all, true ) ).toBe( 200000 );
	} );

	it( 'charges every length in full for a domain that isn’t the plan’s', () => {
		expect( lengths.map( ( length ) => getDomainLengthDueToday( length, all, false ) ) ).toEqual( [
			1300, 2600, 13000,
		] );
	} );
} );
