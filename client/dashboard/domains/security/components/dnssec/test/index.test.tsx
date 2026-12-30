/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import DnsSec from '..';
import { render } from '../../../../../test-utils';
import type { Domain } from '@automattic/api-core';

const domainName = 'example.com';

const getMockedDomainData = ( customProps: Partial< Domain > = {} ): Domain => {
	return {
		domain: domainName,
		is_dnssec_supported: true,
		is_dnssec_enabled: false,
		has_wpcom_nameservers: true,
		...customProps,
	} as Domain;
};

describe( '<DnsSec>', () => {
	test( 'shows the custom DNSKEY form when the domain uses external name servers', () => {
		const domain = getMockedDomainData( { has_wpcom_nameservers: false } );

		render( <DnsSec domainName={ domainName } domain={ domain } /> );

		expect( screen.getByRole( 'textbox', { name: /public key/i } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add DNSKEY' } ) ).toBeVisible();
	} );

	test( 'enables the toggle when the domain uses WordPress.com name servers', () => {
		const domain = getMockedDomainData( {
			has_wpcom_nameservers: true,
			is_dnssec_enabled: false,
		} );

		render( <DnsSec domainName={ domainName } domain={ domain } /> );

		expect( screen.getByRole( 'checkbox', { name: /enable dnssec/i } ) ).toBeEnabled();
	} );
} );
