import {
	autoProvisionSslCertificate,
	fetchSslDetails,
	isWpError,
	provisionSslCertificate,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { domainQuery } from './domain';
import { queryClient } from './query-client';

export const sslDetailsQuery = ( domainName: string ) =>
	queryOptions( {
		queryKey: [ 'domains', domainName, 'ssl' ],
		queryFn: () => fetchSslDetails( domainName ),
	} );

/**
 * Like `sslDetailsQuery`, but a 404 resolves to `null`. The endpoint returns a 404 when a domain has
 * no certificate data, while the domain's `ssl_status` can still be `pending` from a live
 * certificate check. A distinct key, so the domain list keeps the erroring `sslDetailsQuery`.
 */
export const sslDetailsOrNullQuery = ( domainName: string ) =>
	queryOptions( {
		queryKey: [ 'domains', domainName, 'ssl', 'or-null' ],
		queryFn: async () => {
			try {
				return await fetchSslDetails( domainName );
			} catch ( error ) {
				if ( isWpError( error ) && error.statusCode === 404 ) {
					return null;
				}
				throw error;
			}
		},
	} );

export const provisionSslCertificateMutation = ( domainName: string ) =>
	mutationOptions( {
		meta: { statId: 'domain-ssl-provision' },
		mutationFn: () => provisionSslCertificate( domainName ),
		onSettled: () => {
			queryClient.invalidateQueries( sslDetailsQuery( domainName ) );
			queryClient.invalidateQueries( { ...domainQuery( domainName ), exact: true } );
		},
	} );

export const autoProvisionSslCertificateMutation = ( domainName: string ) =>
	mutationOptions( {
		meta: { statId: 'domain-ssl-auto-provision' },
		mutationFn: () => autoProvisionSslCertificate( domainName ),
		onSettled: ( result ) => {
			// The other statuses leave the certificate as it was. A failed order can still move it
			// between pending and failed, and a request error doesn't say whether an order ran.
			// `not_needed` means a certificate exists, so the pending or failed state is stale.
			if (
				result &&
				result.status !== 'not_needed' &&
				result.status !== 'certificate_provisioned' &&
				result.status !== 'provision_failed'
			) {
				return;
			}
			queryClient.invalidateQueries( sslDetailsQuery( domainName ) );
			queryClient.invalidateQueries( { ...domainQuery( domainName ), exact: true } );
		},
	} );
