import { DomainAvailabilityStatus } from '@automattic/api-core';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { DomainSearchInline } from '..';
import { buildAvailability } from '../../test-helpers/factories/availability';
import { buildCart } from '../../test-helpers/factories/cart';
import { buildSuggestion } from '../../test-helpers/factories/suggestions';
import { mockGetAvailabilityQuery } from '../../test-helpers/queries/availability';
import { mockGetSuggestionsQuery } from '../../test-helpers/queries/suggestions';
import { queryClient } from '../../test-helpers/renderer';
import type { DomainSearchInlineProps } from '..';

const renderInline = ( props: Partial< DomainSearchInlineProps > = {} ) =>
	render(
		<QueryClientProvider client={ queryClient }>
			<DomainSearchInline
				label="Add another domain"
				placeholder="Search for another domain"
				cart={ buildCart() }
				{ ...props }
			/>
		</QueryClientProvider>
	);

describe( 'DomainSearchInline', () => {
	it( 'shows no list until something is searched', () => {
		renderInline();

		expect( screen.getByRole( 'combobox', { name: 'Add another domain' } ) ).toBeVisible();
		expect( screen.queryByRole( 'listbox' ) ).not.toBeInTheDocument();
	} );

	it( 'lists the suggestions for what was typed, with their prices', async () => {
		const user = userEvent.setup();
		mockGetSuggestionsQuery( {
			params: { query: 'bakery' },
			suggestions: [
				buildSuggestion( { domain_name: 'bakery.blog', cost: '$20' } ),
				buildSuggestion( { domain_name: 'bakery.shop', cost: '$30' } ),
			],
		} );
		const onQueryChange = vi.fn();

		const { rerender } = renderInline( { events: { onQueryChange } } );
		await user.type( screen.getByRole( 'combobox' ), 'bakery' );
		await waitFor( () => expect( onQueryChange ).toHaveBeenCalledWith( 'bakery' ) );

		rerender(
			<QueryClientProvider client={ queryClient }>
				<DomainSearchInline label="Add another domain" cart={ buildCart() } query="bakery" />
			</QueryClientProvider>
		);

		const options = await screen.findAllByRole( 'option' );
		expect( options[ 0 ] ).toHaveTextContent( 'bakery.blog' );
		expect( options[ 1 ] ).toHaveTextContent( 'bakery.shop' );
		expect( options[ 1 ] ).toHaveTextContent( '$30' );
	} );

	it( 'adds a picked suggestion to the cart after checking it is available', async () => {
		const user = userEvent.setup();
		mockGetSuggestionsQuery( {
			params: { query: 'bakery' },
			suggestions: [ buildSuggestion( { domain_name: 'bakery.blog', cost: '$20' } ) ],
		} );
		mockGetAvailabilityQuery( {
			params: { domainName: 'bakery.blog' },
			availability: buildAvailability( {
				domain_name: 'bakery.blog',
				status: DomainAvailabilityStatus.AVAILABLE,
			} ),
		} );
		const onAddItem = vi.fn().mockResolvedValue( undefined );
		const onAddDomainToCart = vi.fn();

		render(
			<QueryClientProvider client={ queryClient }>
				<DomainSearchInline
					label="Add another domain"
					cart={ buildCart( { onAddItem } ) }
					query="bakery"
					events={ { onAddDomainToCart } }
				/>
			</QueryClientProvider>
		);
		await user.click( screen.getByRole( 'combobox' ) );
		const [ option ] = await screen.findAllByRole( 'option' );
		expect( option ).toHaveTextContent( 'bakery.blog' );
		await user.click( option );

		await waitFor( () =>
			expect( onAddItem ).toHaveBeenCalledWith(
				expect.objectContaining( { domain_name: 'bakery.blog' } )
			)
		);
		expect( onAddDomainToCart ).toHaveBeenCalledWith( 'bakery.blog', 0, false, 'donuts' );
	} );

	it( 'says when a suggestion is already in the cart', async () => {
		const user = userEvent.setup();
		mockGetSuggestionsQuery( {
			params: { query: 'bakery' },
			suggestions: [ buildSuggestion( { domain_name: 'bakery.blog' } ) ],
		} );

		renderInline( {
			query: 'bakery',
			cart: buildCart( { hasItem: ( domainName ) => domainName === 'bakery.blog' } ),
		} );
		await user.click( screen.getByRole( 'combobox' ) );

		const [ option ] = await screen.findAllByRole( 'option' );
		expect( option ).toHaveTextContent( 'bakery.blog' );
		expect( option ).toHaveTextContent( 'In cart' );
	} );

	it( 'says when the .com of a name typed without an ending is taken', async () => {
		const user = userEvent.setup();
		mockGetSuggestionsQuery( {
			params: { query: 'bakery' },
			suggestions: [ buildSuggestion( { domain_name: 'bakery.blog' } ) ],
		} );
		mockGetAvailabilityQuery( {
			params: { domainName: 'bakery.com' },
			availability: buildAvailability( {
				domain_name: 'bakery.com',
				status: DomainAvailabilityStatus.REGISTERED,
			} ),
		} );

		renderInline( { query: 'bakery' } );
		await user.click( screen.getByRole( 'combobox' ) );

		await waitFor( () => expect( screen.getAllByRole( 'option' ) ).toHaveLength( 2 ) );
		const [ taken, suggestion ] = screen.getAllByRole( 'option' );
		expect( taken ).toHaveTextContent( 'bakery.com' );
		expect( taken ).toHaveTextContent( 'Not available' );
		expect( suggestion ).toHaveTextContent( 'bakery.blog' );
	} );
} );
