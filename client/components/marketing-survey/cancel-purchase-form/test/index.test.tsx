/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import productsList from 'calypso/state/products-list/reducer';
import { reducer as purchases } from 'calypso/state/purchases/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import CancelPurchaseForm from '..';
import { CANCEL_FLOW_TYPE } from '../constants';
import type { Purchase } from '@automattic/api-core';

const purchase = {
	ID: 123,
	blog_id: 456,
	product_name: 'WordPress.com Business',
	product_slug: 'business-bundle',
	subscription_status: 'active',
	expiry_date: '2030-01-01T00:00:00+00:00',
} as Purchase;

function renderForm( { isAtomic }: { isAtomic: boolean } ) {
	renderWithProvider(
		<CancelPurchaseForm
			flowType={ CANCEL_FLOW_TYPE.REMOVE }
			isVisible
			onClose={ () => {} }
			purchase={ purchase }
			skipRemovePlanSurvey
		/>,
		{
			initialState: {
				sites: {
					items: {
						456: {
							ID: 456,
							URL: 'https://example.wordpress.com',
							options: { is_automated_transfer: isAtomic },
						},
					},
				},
				purchases: { data: [ purchase ] },
			},
			reducers: { productsList, purchases },
		}
	);
}

describe( 'CancelPurchaseForm', () => {
	it( 'warns about the Atomic revert when removing a plan from an Atomic site', () => {
		renderForm( { isAtomic: true } );

		expect( screen.getByRole( 'heading', { name: /Proceed With Caution/ } ) ).toBeVisible();
	} );

	it( 'shows "Sorry to see you go" when removing a plan from a Simple site', () => {
		renderForm( { isAtomic: false } );

		expect( screen.getByRole( 'heading', { name: /Sorry to see you go/ } ) ).toBeVisible();
	} );
} );
