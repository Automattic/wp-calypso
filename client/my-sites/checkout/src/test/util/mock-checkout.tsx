// @ts-nocheck - TODO: Fix TypeScript issues
import {
	countryListQuery,
	siteByIdQuery,
	statesListQuery,
	transactionSupportedCountriesQuery,
} from '@automattic/api-queries';
import { StripeHookProvider } from '@automattic/calypso-stripe';
import { ShoppingCartProvider, createShoppingCartManagerClient } from '@automattic/shopping-cart';
import { PropsOf } from '@emotion/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { configure } from '@testing-library/react';
import { useState } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import CheckoutMain from 'calypso/my-sites/checkout/src/components/checkout-main';
import {
	mockGetCartEndpointWith,
	fetchStripeConfiguration,
	siteId,
	mockSetCartEndpointWith,
	createTestReduxStore,
	createTestSite,
	countryList,
	stateList,
} from './index';
import type { Site, User } from '@automattic/api-core';
import type {
	CartKey,
	SetCart,
	ResponseCart,
	ShoppingCartManagerClient,
} from '@automattic/shopping-cart';
import type { CheckoutNotices } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';

// Waiting for checkout content to appear covers loading and rendering the whole checkout, which
// takes 100-200ms on an idle machine but more than RTL's default 1000ms when the CPU is shared with
// other test workers.
configure( { asyncUtilTimeout: 3000 } );

function seedTestSite( client: QueryClient, site?: Partial< Site > ) {
	const { queryKey } = siteByIdQuery( siteId );
	client.setQueryDefaults( queryKey, { staleTime: Infinity } );
	client.setQueryData( queryKey, createTestSite( site ) );
	// Each test mocks the countries endpoint once. Without this, a component mounting after the
	// list loads refetches it, and that request can take the next test's mocked reply.
	client.setQueryDefaults( transactionSupportedCountriesQuery().queryKey.slice( 0, 3 ), {
		staleTime: Infinity,
	} );
	seedDomainCountries( client );
	return client;
}

/**
 * Seeds the countries and states that the domain contact form and the state
 * fields read, so tests don't need to mock their endpoints.
 */
export function seedDomainCountries( client: QueryClient ) {
	client.setQueryDefaults( countryListQuery().queryKey, { staleTime: Infinity } );
	client.setQueryData( countryListQuery().queryKey, countryList );
	client.setQueryDefaults( statesListQuery( '' ).queryKey.slice( 0, 1 ), { staleTime: Infinity } );
	for ( const [ countryCode, states ] of Object.entries( stateList ) ) {
		client.setQueryData( statesListQuery( countryCode ).queryKey, states );
	}
}

export function MockCheckout( {
	initialCart,
	cartChanges,
	additionalProps,
	setCart,
	managerClient: existingManagerClient,
	useUndefinedSiteId,
	site,
	cartKey = siteId,
	user = null,
	notices = { showNotice: () => {}, removeNotice: () => {} },
}: {
	initialCart: ResponseCart;
	cartChanges?: Partial< ResponseCart >;
	additionalProps?: Partial< PropsOf< typeof CheckoutMain > >;
	setCart?: SetCart;
	/** Carts from before checkout opened, in place of `initialCart` and `setCart`. */
	managerClient?: ShoppingCartManagerClient;
	useUndefinedSiteId?: boolean;
	site?: Partial< Site >;
	cartKey?: CartKey;
	user?: User | null;
	notices?: CheckoutNotices;
} ) {
	const reduxStore = createTestReduxStore();
	const [ queryClient ] = useState( () =>
		seedTestSite( new QueryClient( { defaultOptions: { queries: { retry: false } } } ), site )
	);

	const mockSetCartEndpoint = mockSetCartEndpointWith( {
		currency: initialCart.currency,
		locale: initialCart.locale,
	} );
	const managerClient =
		existingManagerClient ??
		createShoppingCartManagerClient( {
			getCart: mockGetCartEndpointWith( { ...initialCart, ...( cartChanges ?? {} ) } ),
			setCart: setCart || mockSetCartEndpoint,
		} );

	return (
		<ReduxProvider store={ reduxStore }>
			<QueryClientProvider client={ queryClient }>
				<ShoppingCartProvider managerClient={ managerClient }>
					<StripeHookProvider fetchStripeConfiguration={ fetchStripeConfiguration }>
						<CheckoutMain
							cartKey={ cartKey }
							user={ user }
							siteId={ useUndefinedSiteId ? undefined : siteId }
							siteSlug="foo.com"
							getCheckoutUrl={ () => window.location.href }
							pendingPageOrigin={ null }
							signupFlow={ null }
							isGravatarDomain={ false }
							onLeave={ () => {} }
							logOut={ () => {} }
							onQuantityChange={ () => {} }
							notices={ notices }
							{ ...additionalProps }
						/>
					</StripeHookProvider>
				</ShoppingCartProvider>
			</QueryClientProvider>
		</ReduxProvider>
	);
}
