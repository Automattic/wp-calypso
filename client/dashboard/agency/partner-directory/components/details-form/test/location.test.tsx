/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../../test-utils';
import PartnerDirectoryDetailsContent from '../index';

vi.mock( '../../../../../app/navigation-blocker', () => ( { NavigationBlocker: () => null } ) );
Element.prototype.scrollIntoView = vi.fn();

test( 'filters, selects and resets the company location', async () => {
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/woocommerce/countries/regions/' )
		.reply( 200, { 'US:TX': 'United States (US) — Texas', DE: 'Germany (DE)' } );
	const user = userEvent.setup();
	render( <PartnerDirectoryDetailsContent agency={ { id: 1 } } recordTracksEvent={ vi.fn() } /> );
	const location = await screen.findByRole( 'combobox', { name: /Company location/ } );
	await user.type( location, 'Germ' );
	await user.click( await screen.findByRole( 'option', { name: 'Germany (DE)' } ) );
	expect( location ).toHaveValue( 'Germany (DE)' );
	await user.click( screen.getByRole( 'button', { name: 'Reset' } ) );
	expect( location ).toHaveValue( '' );
} );
