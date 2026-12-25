import {
	activeAgencyQuery,
	agencySiteRemoveMutation,
	agencySitesQueryKey,
} from '@automattic/api-queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import Notice from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { getDisplayUrl } from '../../dataviews/site-data';
import type { AgencySite } from '@automattic/api-core';

// How long the backend takes to drop a removed site from the agency's list.
const SITE_INDEXING_DELAY_MS = 1000;

export default function RemoveSiteModal( {
	site,
	closeModal,
	onRemoved,
	onRemovingChange,
}: {
	site: AgencySite;
	closeModal?: () => void;
	onRemoved?: () => void;
	onRemovingChange?: ( isRemoving: boolean ) => void;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { createSuccessNotice } = useDispatch( noticesStore );
	const queryClient = useQueryClient();
	const { data: agency } = useQuery( activeAgencyQuery() );
	const removeSite = useMutation(
		withSnackbar( agencySiteRemoveMutation( agency?.id ), {
			// The endpoint can answer 200 while declining the removal. Success waits
			// for the list refresh, so the modal shows it.
			success: ( success ) =>
				success ? undefined : { status: 'error', message: __( 'Failed to remove site.' ) },
			error: ( error ) => error.message || __( 'Failed to remove site.' ),
		} )
	);
	// The mutation settles before the list has caught up, and the modal stays
	// open until it has, so the buttons follow this rather than `isPending`.
	const [ isRemoving, setIsRemovingState ] = useState( false );
	const setIsRemoving = ( value: boolean ) => {
		setIsRemovingState( value );
		onRemovingChange?.( value );
	};

	useEffect( () => {
		recordTracksEvent( 'calypso_a4a_sites_remove_site_dialog_open' );
	}, [ recordTracksEvent ] );

	// The endpoint keys off the agency's own site id, which the profile only
	// carries once the site is fully managed.
	const agencySiteId = site.a4a_site_id;
	// The agency is loaded by the screen behind this modal, but the request needs
	// its id, so hold the button back until it lands rather than failing the call.
	const canRemove = !! agencySiteId && !! agency?.id;

	const handleRemove = () => {
		if ( ! agencySiteId || ! agency?.id ) {
			return;
		}

		recordTracksEvent( 'calypso_a4a_sites_remove_site_confirm' );
		setIsRemoving( true );

		removeSite.mutate( agencySiteId, {
			onSuccess: async ( success ) => {
				// Leave the modal open rather than reporting a removal that didn't happen.
				if ( ! success ) {
					setIsRemoving( false );
					return;
				}

				const finish = () => {
					// eslint-disable-next-line no-restricted-syntax -- It waits for the list refresh after removal.
					createSuccessNotice( __( 'Site removed.' ), {
						type: 'snackbar',
					} );
					closeModal?.();
					onRemoved?.();
				};

				// A caller that leaves the removed site's page goes before the refresh,
				// which would otherwise empty that page while it is still showing.
				if ( onRemoved ) {
					finish();
				}

				// Invalidating here rather than in the mutation factory keeps the delay
				// below out of the shared data layer, and lets the modal stay open
				// until the list it is sitting on top of has caught up.
				const refreshSites = () =>
					queryClient.invalidateQueries( { queryKey: agencySitesQueryKey } );

				// The removed site can still come back in the first refresh, so settle
				// on the real list with a second one.
				await refreshSites();
				await new Promise( ( resolve ) => setTimeout( resolve, SITE_INDEXING_DELAY_MS ) );
				await refreshSites();

				if ( ! onRemoved ) {
					finish();
				}
			},
			onError: () => setIsRemoving( false ),
		} );
	};

	return (
		<Stack direction="column" gap="xl">
			<Text>
				{ createInterpolateElement(
					__(
						'<siteUrl /> will no longer appear in your agency dashboard. The site and its licenses are left untouched, and you can add it back later.'
					),
					{ siteUrl: <strong>{ getDisplayUrl( site ) }</strong> }
				) }
			</Text>
			{ ! agencySiteId && (
				<Notice variant="error">
					{ sprintf(
						/* translators: %s is a site address, e.g. example.com */
						__( '%s can’t be removed yet because it is still being set up.' ),
						getDisplayUrl( site )
					) }
				</Notice>
			) }
			<ButtonStack justify="flex-end">
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					onClick={ closeModal }
					disabled={ isRemoving }
				>
					{ __( 'Cancel' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					isDestructive
					isBusy={ isRemoving }
					disabled={ isRemoving || ! canRemove }
					onClick={ handleRemove }
				>
					{ __( 'Remove site' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}
