import {
	useMutation,
	useMutationState,
	UseMutationOptions,
	UseMutationResult,
} from '@tanstack/react-query';
import { wpcomJetpackLicensing as wpcomJpl } from 'calypso/lib/wp';
import { APIError, APILicense } from 'calypso/state/partner-portal/types';

const mutationKey = [ 'partner-portal', 'issue-license' ];

export interface MutationIssueLicenseVariables {
	product: string;
	quantity: number;
}

function mutationIssueLicense( {
	product,
	quantity,
}: MutationIssueLicenseVariables ): Promise< APILicense > {
	return wpcomJpl.req.post( {
		apiNamespace: 'wpcom/v2',
		path: '/jetpack-licensing/license',
		body: { product, quantity },
	} );
}

export default function useIssueLicenseMutation< TContext = unknown >(
	options?: UseMutationOptions< APILicense, APIError, MutationIssueLicenseVariables, TContext >
): UseMutationResult< APILicense, APIError, MutationIssueLicenseVariables, TContext > {
	return useMutation< APILicense, APIError, MutationIssueLicenseVariables, TContext >( {
		...options,
		mutationKey,
		mutationFn: mutationIssueLicense,
	} );
}

/**
 * Returns the products with a license request in progress, including requests started on another page.
 */
export function usePendingLicenseProducts(): string[] {
	return useMutationState( {
		filters: {
			mutationKey,
			status: 'pending',
			// A paused request restored from storage after a reload has no function, so it never finishes.
			predicate: ( { options } ) => !! options.mutationFn,
		},
		select: ( { state } ) => ( state.variables as MutationIssueLicenseVariables ).product,
	} );
}
