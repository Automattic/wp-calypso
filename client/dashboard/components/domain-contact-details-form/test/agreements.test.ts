import { getContactFormAgreements } from '../agreements';
import type { Domain } from '@automattic/api-core';

const AUTOMATTIC_AGREEMENT_URL =
	'https://wordpress.com/automattic-domain-name-registration-agreement/';
const CENTRALNIC_AGREEMENT_URL = 'https://www.centralnicreseller.com/en/registration-agreement';

const deLegalAgreements = [
	{
		url: 'https://www.denic.de/fileadmin/public/documents/DENIC-Domainbedingungen_EN.pdf',
		title: '.de Terms and Conditions',
	},
	{
		url: 'https://www.centralnicreseller.com/en/terms-conditions',
		title: 'CentralNic Reseller Terms and Conditions',
	},
	{
		url: CENTRALNIC_AGREEMENT_URL,
		title: 'CentralNic Reseller Registration Agreement',
	},
];

const createDomain = ( overrides: Partial< Domain > = {} ): Domain =>
	( {
		domain: 'example.com',
		domain_registration_agreement_url: AUTOMATTIC_AGREEMENT_URL,
		legal_agreements: [],
		...overrides,
	} ) as Domain;

const deDomain = createDomain( {
	domain: 'example.de',
	domain_registration_agreement_url: CENTRALNIC_AGREEMENT_URL,
	legal_agreements: deLegalAgreements,
} );

describe( 'getContactFormAgreements', () => {
	test( 'lists the TLD agreements in order and drops the standard one they repeat', () => {
		expect( getContactFormAgreements( [ deDomain ] ) ).toEqual( deLegalAgreements );
	} );

	test( 'lists a standard agreement that several domains share one time', () => {
		expect(
			getContactFormAgreements( [
				createDomain( { domain: 'example.com' } ),
				createDomain( { domain: 'example.blog' } ),
			] )
		).toEqual( [ { url: AUTOMATTIC_AGREEMENT_URL, title: 'Domain Registration Agreement' } ] );
	} );

	test( 'lists the standard agreements before the TLD agreements', () => {
		expect(
			getContactFormAgreements( [ createDomain( { domain: 'example.com' } ), deDomain ] )
		).toEqual( [
			{ url: AUTOMATTIC_AGREEMENT_URL, title: 'Domain Registration Agreement' },
			...deLegalAgreements,
		] );
	} );

	test( 'adds the TLDs to the title when the standard agreements differ', () => {
		expect(
			getContactFormAgreements( [
				createDomain( { domain: 'example.com' } ),
				createDomain( {
					domain: 'example.co.uk',
					domain_registration_agreement_url: CENTRALNIC_AGREEMENT_URL,
				} ),
				createDomain( { domain: 'example.blog' } ),
			] )
		).toEqual( [
			{ url: AUTOMATTIC_AGREEMENT_URL, title: 'Domain Registration Agreement (.com, .blog)' },
			{ url: CENTRALNIC_AGREEMENT_URL, title: 'Domain Registration Agreement (.co.uk)' },
		] );
	} );

	test( 'adds the domain names to the title when two standard agreements share a TLD', () => {
		expect(
			getContactFormAgreements( [
				createDomain( { domain: 'first.com' } ),
				createDomain( {
					domain: 'second.com',
					domain_registration_agreement_url: CENTRALNIC_AGREEMENT_URL,
				} ),
			] )
		).toEqual( [
			{ url: AUTOMATTIC_AGREEMENT_URL, title: 'Domain Registration Agreement (first.com)' },
			{ url: CENTRALNIC_AGREEMENT_URL, title: 'Domain Registration Agreement (second.com)' },
		] );
	} );

	test( 'gives the Automattic agreement to a domain without agreements in a bulk edit', () => {
		expect(
			getContactFormAgreements( [
				createDomain( { domain: 'example.com', domain_registration_agreement_url: undefined } ),
				createDomain( {
					domain: 'example.uk',
					domain_registration_agreement_url: CENTRALNIC_AGREEMENT_URL,
				} ),
			] )
		).toEqual( [
			{ url: AUTOMATTIC_AGREEMENT_URL, title: 'Domain Registration Agreement (.com)' },
			{ url: CENTRALNIC_AGREEMENT_URL, title: 'Domain Registration Agreement (.uk)' },
		] );
	} );

	test.each( [
		[ 'missing', { domain_registration_agreement_url: undefined, legal_agreements: undefined } ],
		[ 'empty', { domain_registration_agreement_url: '', legal_agreements: [] } ],
	] )( 'falls back to the Automattic agreement when the fields are %s', ( _, fields ) => {
		expect( getContactFormAgreements( [ createDomain( fields ) ] ) ).toEqual( [
			{ url: AUTOMATTIC_AGREEMENT_URL, title: 'Domain Registration Agreement' },
		] );
	} );
} );
