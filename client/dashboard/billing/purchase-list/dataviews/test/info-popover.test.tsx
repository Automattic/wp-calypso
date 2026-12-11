/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BillingPurchaseInfoPopover } from '..';
import { render } from '../../../../test-utils';

describe( 'BillingPurchaseInfoPopover', () => {
	test( 'names its button and shows the information when clicked', async () => {
		render( <BillingPurchaseInfoPopover>Backup details</BillingPurchaseInfoPopover> );

		expect( screen.queryByText( 'Backup details' ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'More information' } ) );
		expect( screen.getByText( 'Backup details' ) ).toBeVisible();
	} );
} );
