/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import useSubmitForm from '../use-submit-form';

const mocks = vi.hoisted( () => ( {
	issueAndAssignLicenses: vi.fn(),
	paymentMethodRequired: true,
} ) );

vi.mock( '@automattic/calypso-router', () => ( {
	__esModule: true,
	default: Object.assign( vi.fn(), { redirect: vi.fn() } ),
} ) );

vi.mock( '../use-issue-and-assign-licenses', () => ( {
	__esModule: true,
	default: () => ( { issueAndAssignLicenses: mocks.issueAndAssignLicenses, isReady: true } ),
} ) );

vi.mock(
	'calypso/a8c-for-agencies/sections/purchases/payment-methods/hooks/use-payment-method',
	() => ( {
		__esModule: true,
		default: () => ( { paymentMethodRequired: mocks.paymentMethodRequired } ),
	} )
);

function Purchase() {
	const { submitForm } = useSubmitForm( {} );

	return (
		<button onClick={ () => submitForm( [ { slug: 'jetpack-complete', quantity: 3 } ] ) }>
			Purchase
		</button>
	);
}

describe( 'useSubmitForm', () => {
	beforeEach( () => {
		vi.mocked( page ).mockClear();
		mocks.issueAndAssignLicenses.mockClear();
		window.history.replaceState(
			{},
			'',
			'/marketplace/checkout?product_slug=jetpack-complete&site_id=123'
		);
	} );

	it( 'sends the user to add a card and back to this checkout when no card is stored', async () => {
		mocks.paymentMethodRequired = true;

		renderWithProvider( <Purchase /> );
		await userEvent.click( screen.getByRole( 'button', { name: 'Purchase' } ) );

		expect( page ).toHaveBeenCalledWith(
			'/purchases/payment-methods/add?return=%2Fmarketplace%2Fcheckout%3Fproduct_slug%3Djetpack-complete%26site_id%3D123'
		);
		expect( mocks.issueAndAssignLicenses ).not.toHaveBeenCalled();
	} );

	it( 'issues the licenses when a card is stored', async () => {
		mocks.paymentMethodRequired = false;

		renderWithProvider( <Purchase /> );
		await userEvent.click( screen.getByRole( 'button', { name: 'Purchase' } ) );

		expect( mocks.issueAndAssignLicenses ).toHaveBeenCalledWith( [
			{ slug: 'jetpack-complete', quantity: 3 },
		] );
		expect( page ).not.toHaveBeenCalled();
	} );
} );
