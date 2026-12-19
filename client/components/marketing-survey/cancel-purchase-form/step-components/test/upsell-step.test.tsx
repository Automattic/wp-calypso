/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import UpsellStep from '../upsell-step';
import type { Purchase } from '@automattic/api-core';
import type { SiteDetails } from '@automattic/data-stores';

const purchase = { ID: 123, product_slug: 'business-bundle' } as Purchase;
const site = { ID: 456, slug: 'example.wordpress.com' } as SiteDetails;

describe( 'UpsellStep', () => {
	it( 'introduces the offer with "Here is an idea"', () => {
		renderWithProvider( <UpsellStep upsell="built-by" purchase={ purchase } site={ site } /> );

		expect(
			screen.getByRole( 'heading', { name: /Let us build your site for you/ } )
		).toBeVisible();
		expect( screen.getByText( 'Here is an idea' ) ).toBeVisible();
	} );
} );
