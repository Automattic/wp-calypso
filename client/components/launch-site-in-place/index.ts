import { DomainSubtype } from '@automattic/api-core';
import {
	queryClient,
	siteByIdQuery,
	domainsQuery,
	siteLaunchMutation,
} from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import { useMutation, useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { useEffect, useState } from 'react';
import { requestLaunchCelebration } from 'calypso/dashboard/sites/site-launch/celebration-request';
import { isSitePlanPaid } from 'calypso/dashboard/utils/site-plan';
import { useDispatch } from 'calypso/state';
import { errorNotice } from 'calypso/state/notices/actions';
import { requestSite } from 'calypso/state/sites/actions';

interface Options {
	siteId: number;
	// Where launch is handed off to when the site still has something to pick.
	launchUrl: string;
	onLaunched?: () => void;
}

/**
 * Launches the classic "launch site" surfaces the way the Dashboard does.
 *
 * A paid plan + custom domain leaves the launch flow nothing to pick, so those
 * sites launch on the spot and celebrate on the same page. Every other site goes
 * to `launchUrl`.
 */
export function useLaunchSiteInPlace( { siteId, launchUrl, onLaunched }: Options ) {
	const dispatch = useDispatch();
	const [ isRequested, setIsRequested ] = useState( false );

	// Fetched before the click so the decision is usually settled by the time it comes.
	const siteResult = useQuery( { ...siteByIdQuery( siteId ), enabled: !! siteId }, queryClient );
	const domainsResult = useQuery(
		{
			...domainsQuery(),
			enabled: !! siteId,
			select: ( data ) => data.filter( ( domain ) => domain.blog_id === siteId ),
		},
		queryClient
	);
	const { mutate: launchSite, isPending: isLaunchPending } = useMutation(
		siteLaunchMutation( siteId ),
		queryClient
	);

	// On either error we fall back to the flow rather than leaving the user stuck.
	const isSettled =
		( siteResult.isSuccess || siteResult.isError ) &&
		( domainsResult.isSuccess || domainsResult.isError );
	// A "custom domain" is any non-default address, mirroring the launch flow's
	// domain-skip rule, so launching here never skips a domain step the flow would show.
	const hasCustomDomain = ( domainsResult.data ?? [] ).some(
		( domain ) => domain.subtype.id !== DomainSubtype.DEFAULT_ADDRESS
	);
	const launchesInPlace =
		!! siteResult.data &&
		domainsResult.isSuccess &&
		! siteResult.data.is_a4a_dev_site &&
		isSitePlanPaid( siteResult.data ) &&
		hasCustomDomain;

	useEffect( () => {
		if ( ! isRequested || ! isSettled || isLaunchPending ) {
			return;
		}
		setIsRequested( false );

		if ( ! launchesInPlace ) {
			browserLocation.assign( launchUrl );
			return;
		}

		launchSite( undefined, {
			onSuccess: () => {
				dispatch( requestSite( siteId ) );
				requestLaunchCelebration( siteId );
				onLaunched?.();
			},
			onError: () => {
				dispatch( errorNotice( __( 'Failed to launch site.' ) ) );
			},
		} );
	}, [
		isRequested,
		isSettled,
		launchesInPlace,
		isLaunchPending,
		launchSite,
		launchUrl,
		siteId,
		dispatch,
		onLaunched,
	] );

	return {
		launch: () => {
			if ( ! siteId || isRequested || isLaunchPending ) {
				return;
			}
			setIsRequested( true );
		},
		// Covers the wait for the decision as well as the launch request itself.
		isLaunching: isRequested || isLaunchPending,
	};
}
