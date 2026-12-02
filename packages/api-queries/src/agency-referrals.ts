import {
	fetchReferrals,
	fetchReferralCommissionPayout,
	fetchReferralEmailPreview,
	archiveReferral,
	createReferral,
	resendReferralEmail,
} from '@automattic/api-core';
import { queryOptions, mutationOptions } from '@tanstack/react-query';
import { earningsOverride } from './prototype-overrides';
import { queryClient } from './query-client';
import type {
	CreateReferralParams,
	Referral,
	ReferralApiResponse,
	ReferralEmailPreviewParams,
} from '@automattic/api-core';

/**
 * Groups the raw referrals list (one entry per referral order) by client, so
 * the dashboard can show a single row per client with their combined
 * purchases and statuses. Fully-archived clients are sorted to the end.
 */
function getClientReferrals( referrals: ReferralApiResponse[] ): Referral[] {
	const sortedReferrals = referrals.slice().reverse();
	const clientReferrals = sortedReferrals.map( ( referral ) => {
		const purchases = referral.products.map( ( product ) => ( {
			...product,
			referral_id: referral.id,
		} ) );

		return {
			id: referral.client.id,
			client: referral.client,
			purchases,
			purchaseStatuses: purchases.map( ( purchase ) => purchase.status ),
			referralStatuses: [ referral.status ],
			referrals: [ referral ],
		};
	} );

	const reducedReferrals = clientReferrals.reduce( ( acc: Referral[], current ) => {
		const existing = acc.find( ( item ) => item.id === current.id );
		if ( existing ) {
			existing.purchases.push( ...current.purchases );
			existing.purchaseStatuses.push( ...current.purchaseStatuses );
			existing.referralStatuses.push( ...current.referralStatuses );
			existing.referrals.push( ...current.referrals );
		} else {
			acc.push( current );
		}
		return acc;
	}, [] );

	return reducedReferrals.sort( ( a, b ) => {
		const aAllArchived = a.referralStatuses.every( ( status ) => status === 'archived' );
		const bAllArchived = b.referralStatuses.every( ( status ) => status === 'archived' );

		if ( aAllArchived && ! bAllArchived ) {
			return 1;
		}
		if ( ! aAllArchived && bAllArchived ) {
			return -1;
		}
		return 0;
	} );
}

export const referralsQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'referrals' ] as const,
		queryFn: async () =>
			getClientReferrals(
				( earningsOverride( 'referrals' ) as Awaited< ReturnType< typeof fetchReferrals > > ) ??
					( await fetchReferrals( agencyId ) )
			),
		enabled: !! agencyId,
	} );

export const referralCommissionPayoutQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'referral-commission-payout' ] as const,
		queryFn: async () =>
			( earningsOverride( 'payout' ) as Awaited<
				ReturnType< typeof fetchReferralCommissionPayout >
			> ) ?? fetchReferralCommissionPayout( agencyId ),
		enabled: !! agencyId,
	} );

/**
 * Returns the referrals list with the given referral order marked archived,
 * preserving the grouped-by-client shape produced by `referralsQuery`. Exported
 * for hosts that run their own QueryClient and apply the optimistic update at
 * the call site.
 */
export function archiveReferralInList( referrals: Referral[], referralId: number ): Referral[] {
	return referrals.map( ( client ) => {
		if ( ! client.referrals.some( ( order ) => order.id === referralId ) ) {
			return client;
		}
		const orders = client.referrals.map( ( order ) =>
			order.id === referralId ? { ...order, status: 'archived' } : order
		);
		return {
			...client,
			referrals: orders,
			referralStatuses: orders.map( ( order ) => order.status ),
		};
	} );
}

export const archiveReferralMutation = ( agencyId: number ) => {
	const queryKey = referralsQuery( agencyId ).queryKey;
	return mutationOptions( {
		meta: { statId: 'agcy-referral-archive' },
		mutationFn: ( referralId: number ) => archiveReferral( agencyId, referralId ),
		onMutate: async ( referralId: number ) => {
			await queryClient.cancelQueries( { queryKey } );
			const previous = queryClient.getQueryData< Referral[] >( queryKey );
			if ( previous ) {
				queryClient.setQueryData( queryKey, archiveReferralInList( previous, referralId ) );
			}
			return { previous };
		},
		onError: ( _error: unknown, _referralId: number, context?: { previous?: Referral[] } ) => {
			if ( context?.previous ) {
				queryClient.setQueryData( queryKey, context.previous );
			}
		},
		onSettled: () => {
			queryClient.invalidateQueries( { queryKey } );
		},
	} );
};

export const resendReferralEmailMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-referral-email-resend' },
		mutationFn: ( referralId: number ) => resendReferralEmail( agencyId, referralId ),
	} );

export const createReferralMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-referral-create' },
		mutationFn: ( params: CreateReferralParams ) => createReferral( agencyId, params ),
	} );

let lastDataUrl: { url: string; key: string } | null = null;

/**
 * A short stand-in for a logo URL in the query key. A picked file arrives as a
 * data URL of up to several megabytes, too large to keep in a key.
 */
function getLogoKey( url?: string ): string | undefined {
	if ( ! url?.startsWith( 'data:' ) ) {
		return url;
	}
	if ( lastDataUrl?.url !== url ) {
		let hash = 0;
		for ( let i = 0; i < url.length; i++ ) {
			hash = ( Math.imul( 31, hash ) + url.charCodeAt( i ) ) | 0;
		}
		lastDataUrl = { url, key: `data:${ url.length }:${ hash >>> 0 }` };
	}
	return lastDataUrl.key;
}

export const referralEmailPreviewQuery = ( agencyId: number, params: ReferralEmailPreviewParams ) =>
	queryOptions( {
		queryKey: [
			'agency',
			agencyId,
			'referral-email-preview',
			{ ...params, logo_url: getLogoKey( params.logo_url ) },
		] as const,
		queryFn: () => fetchReferralEmailPreview( agencyId, params ),
		enabled: agencyId > 0 && params.product_ids.length > 0,
		staleTime: 5 * 60 * 1000,
		meta: { persist: false },
	} );
