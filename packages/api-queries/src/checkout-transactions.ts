import { fetchTransactionOrder, fetchTransactionSupportedCountries } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const transactionOrderQuery = ( orderId: number ) =>
	queryOptions( {
		queryKey: [ 'me', 'transactions', 'order', orderId ],
		queryFn: () => fetchTransactionOrder( orderId ),
		// An order's status only means anything while its payment is in flight.
		meta: { persist: false },
	} );

export const transactionSupportedCountriesQuery = ( locale?: string ) =>
	queryOptions( {
		queryKey: [ 'me', 'transactions', 'supported-countries', locale ?? '' ],
		queryFn: () => fetchTransactionSupportedCountries( locale ),
	} );
