/** @vitest-environment jsdom */
import { render, screen, within } from '@testing-library/react';
import { FeaturesSection } from '../index';

describe( 'FeaturesSection', () => {
	const cards = [
		{
			id: 'a4a',
			logo: '/a4a-mark.svg',
			title: 'Automattic for Agencies',
			description: 'Every client site in one dashboard.',
		},
		{
			id: 'woo',
			logo: '/woo-mark.svg',
			title: 'WooCommerce',
			description: 'Orders, payments and analytics.',
		},
	];

	test( 'renders nothing when no cards are provided', () => {
		const { container } = render( <FeaturesSection cards={ [] } /> );
		expect( container.firstChild ).toBeNull();
	} );

	test( 'lists one row per card, in order, with its title and description', () => {
		render( <FeaturesSection cards={ cards } /> );

		const rows = within( screen.getByRole( 'list' ) ).getAllByRole( 'listitem' );
		expect( rows ).toHaveLength( 2 );
		expect( rows[ 0 ] ).toHaveTextContent(
			'Automattic for AgenciesEvery client site in one dashboard.'
		);
		expect( rows[ 1 ] ).toHaveTextContent( 'WooCommerceOrders, payments and analytics.' );
	} );

	test( 'renders a string logo as a decorative image, since the title names the plugin', () => {
		const { container } = render( <FeaturesSection cards={ cards } /> );

		expect( screen.queryByRole( 'img' ) ).not.toBeInTheDocument();
		const images = container.querySelectorAll( 'img' );
		expect( images ).toHaveLength( 2 );
		expect( images[ 0 ] ).toHaveAttribute( 'src', '/a4a-mark.svg' );
		expect( images[ 0 ] ).toHaveAttribute( 'alt', '' );
	} );

	test( 'renders a ReactNode logo inline', () => {
		render(
			<FeaturesSection
				cards={ [
					{
						id: 'jetpack',
						logo: <span data-testid="custom-logo">JP</span>,
						title: 'Jetpack',
						description: 'Backups',
					},
				] }
			/>
		);
		expect( screen.getByTestId( 'custom-logo' ) ).toBeInTheDocument();
	} );

	test( 'renders a card without a logo', () => {
		const { container } = render(
			<FeaturesSection
				cards={ [ { id: 'other', title: 'Your active plugins', description: 'Kept in sync.' } ] }
			/>
		);
		expect( screen.getByText( 'Your active plugins' ) ).toBeVisible();
		expect(
			container.querySelector( '.connect-screen-features-section__card-logo' )
		).not.toBeInTheDocument();
	} );
} );
