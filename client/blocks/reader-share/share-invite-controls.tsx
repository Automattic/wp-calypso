import { userSettingsMutation } from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useId, useRef } from 'react';
import PopoverMenuItem from 'calypso/components/popover-menu/item';
import PopoverMenuSeparator from 'calypso/components/popover-menu/separator';
import { shareInviteWriteOptions, useShareInviteSettings } from 'calypso/reader/data/share-codes';
import { useDispatch, useSelector } from 'calypso/state';
import { errorNotice, successNotice } from 'calypso/state/notices/actions';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import getPrimarySiteId from 'calypso/state/selectors/get-primary-site-id';
import getSiteTitle from 'calypso/state/sites/selectors/get-site-title';

/**
 * The one-time notice and the switch for showing your name on links you share. Rendered inside
 * the share menu: PopoverMenu passes `onClick`, which closes the menu after an item is chosen.
 */
export function ShareInviteControls( { onClick }: { onClick?: () => void } ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const queryClient = useQueryClient();
	const descriptionId = useId();
	const primarySiteId = useSelector( getPrimarySiteId );
	const blogName = useSelector( ( state ) => getSiteTitle( state, primarySiteId ) );
	const { isLoaded: isVisible, isSharingEnabled, isNoticeSeen } = useShareInviteSettings();
	const { mutate } = useMutation( userSettingsMutation( queryClient ) );
	const { mutate: saveSharing } = useMutation( {
		...userSettingsMutation( queryClient ),
		...shareInviteWriteOptions,
		// onSettled, so the factory keeps its onSuccess. Notices live here rather than in mutate(),
		// which drops its callbacks on unmount: choosing the switch closes the menu before the save
		// finishes.
		onSettled: ( _data, error, { share_invite_enabled } ) => {
			if ( error ) {
				dispatch(
					errorNotice( translate( 'Couldn’t change your sharing setting. Please try again.' ) )
				);
				return;
			}
			dispatch(
				successNotice(
					share_invite_enabled
						? translate( 'Links you share will show your name again.' )
						: translate(
								'Your links won’t show your name. Links you shared before won’t identify you either.'
							),
					{ duration: 5000 }
				)
			);
		},
	} );

	// Captured when the controls first show, so the notice stays up for this opening after
	// it's marked seen. With sharing off there is nothing to tell, so it waits until it's on.
	const showNotice = useRef< boolean | null >( null );
	if ( showNotice.current === null && isVisible ) {
		showNotice.current = isSharingEnabled && ! isNoticeSeen;
	}

	useEffect( () => {
		if ( isVisible && showNotice.current && ! isNoticeSeen ) {
			mutate( { share_invite_notice_seen: true } );
		}
	}, [ isVisible, isNoticeSeen, mutate ] );

	if ( ! isVisible ) {
		return null;
	}

	const toggle = () => {
		const enabled = ! isSharingEnabled;
		onClick?.();
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_share_invite_setting_changed', {
				enabled,
				source: 'share_menu',
			} )
		);
		saveSharing( { share_invite_enabled: enabled } );
	};

	const description = isSharingEnabled
		? translate( 'Your links show your public name and %(blogName)s.', {
				args: { blogName: blogName ?? translate( 'your blog' ) },
			} )
		: translate( 'Your links don’t show your name.' );

	return (
		<>
			<PopoverMenuSeparator />
			{ showNotice.current && isSharingEnabled && (
				<div className="reader-share__invite-notice">
					<strong>{ translate( 'Your shares can help people find you' ) }</strong>
					<p>
						{ translate(
							'People opening your links can see your public name and subscribe to your blog. You can turn this off below.'
						) }
					</p>
				</div>
			) }
			<PopoverMenuItem
				className="reader-share__invite-toggle"
				aria-describedby={ descriptionId }
				focusOnHover={ false }
				onClick={ toggle }
			>
				{ isSharingEnabled
					? translate( 'Stop showing me as the sharer' )
					: translate( 'Show me as the sharer' ) }
			</PopoverMenuItem>
			<p id={ descriptionId } className="reader-share__invite-description">
				{ description }
			</p>
		</>
	);
}
