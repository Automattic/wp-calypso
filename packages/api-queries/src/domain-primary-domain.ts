import {
	isAtomicPrimaryDomainChangeFailed,
	setPrimaryDomain,
	setWwwPrimaryDomain,
} from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import { siteQueryFilter } from './site';
import { siteDomainsQuery } from './site-domains';
import { sitesQueryKey } from './site-list';

export const setWwwPrimaryDomainMutation = () =>
	mutationOptions( {
		meta: { statId: 'domain-www-primary-toggle' },
		mutationFn: ( { domain, enabled }: { siteId: number; domain: string; enabled: boolean } ) =>
			setWwwPrimaryDomain( domain, enabled ),
		onSuccess: ( data, { siteId } ) =>
			Promise.all( [
				queryClient.invalidateQueries( siteQueryFilter( siteId ) ),
				queryClient.invalidateQueries( { queryKey: sitesQueryKey } ),
				queryClient.invalidateQueries( siteDomainsQuery( siteId ) ),
				queryClient.invalidateQueries( { queryKey: [ 'domains' ] } ),
			] ),
	} );

const refetchSitePrimaryDomain = ( siteId: number ) => {
	queryClient.invalidateQueries( siteQueryFilter( siteId ) );
	queryClient.invalidateQueries( { queryKey: [ 'site', siteId, 'domains' ] } );
	queryClient.invalidateQueries( { queryKey: [ 'domains' ] } );
};

export const siteSetPrimaryDomainMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-primary-domain-set' },
		mutationFn: ( { siteId, domain }: { siteId: number; domain: string } ) =>
			setPrimaryDomain( siteId, domain ),
		onSuccess: ( data, { siteId } ) => refetchSitePrimaryDomain( siteId ),
		onError: ( error, { siteId } ) => {
			if ( isAtomicPrimaryDomainChangeFailed( error ) ) {
				refetchSitePrimaryDomain( siteId );
			}
		},
	} );
