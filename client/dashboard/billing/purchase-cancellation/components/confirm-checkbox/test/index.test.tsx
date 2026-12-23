/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import ConfirmCheckbox from '..';
import { render } from '../../../../../test-utils';
import type { Purchase } from '@automattic/api-core';

function makePurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 123,
		product_name: 'WordPress.com Business',
		product_slug: 'business-bundle',
		is_plan: true,
		is_domain_registration: false,
		is_jetpack_plan_or_product: false,
		blog_id: 1,
		site_slug: 'example.wordpress.com',
		...overrides,
	} as Purchase;
}

const noop = () => {};
const defaultProps = {
	displayVariant: 'cancel' as const,
	state: {
		cancelBundledDomain: false,
		confirmCancelBundledDomain: false,
		surveyShown: false,
		customerConfirmedUnderstanding: false,
		isLoading: false,
		domainConfirmationConfirmed: false,
		showDomainOptionsStep: false,
		questionOneOrder: [],
	},
	onDomainConfirmationChange: noop,
	onCustomerConfirmedUnderstandingChange: noop,
};

describe( '<ConfirmCheckbox />', () => {
	test( '"Contact us" renders as a button', () => {
		render( <ConfirmCheckbox { ...defaultProps } purchase={ makePurchase() } /> );

		expect( screen.getByRole( 'button', { name: /contact us/i } ) ).toBeVisible();
	} );
} );
