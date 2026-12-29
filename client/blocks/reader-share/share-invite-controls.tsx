import { updateReadShareInviteSettingsMutation } from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useId, useRef } from 'react';
import PopoverMenuItem from 'calypso/components/popover-menu/item';
import PopoverMenuSeparator from 'calypso/components/popover-menu/separator';
import { useShareInviteSettings } from 'calypso/reader/data/share-codes';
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
	const { isActive, isLoaded, isSharingEnabled, isNoticeSeen } = useShareInviteSettings();
	const settingsMutation = updateReadShareInviteSettingsMutation( queryClient );
	const { mutate } = useMutation( settingsMutation );
	// Choosing the switch closes and unmounts the menu before the save finishes, and callbacks
	// passed to `mutate()` don't run after unmount, so the notices live on the mutation itself.
	const { mutate: saveSharing } = useMutation( {
		...settingsMutation,
		onSuccess: ( ...args ) => {
			settingsMutation.onSuccess?.( ...args );
			dispatch(
				successNotice(
					args[ 1 ].share_invite_enabled
						? translate( 'Links you share will show your name again.' )
						: translate(
								'Your links won’t show your name. Links you shared before won’t identify you either.'
							),
					{ duration: 5000 }
				)
			);
		},
		onError: () => {
			dispatch(
				errorNotice( translate( 'Couldn’t change your sharing setting. Please try again.' ) )
			);
		},
	} );

	// People without a blog have nothing to invite readers to.
	const isVisible = isActive && isLoaded && !! primarySiteId;

	// Captured when the controls first show, so the notice stays up for this opening after
	// it's marked seen.
	const showNotice = useRef< boolean | null >( null );
	if ( showNotice.current === null && isVisible ) {
		showNotice.current = ! isNoticeSeen;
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
			{ showNotice.current && (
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
				className="reader-share__popover-item reader-share__invite-toggle"
				aria-describedby={ descriptionId }
				focusOnHover={ false }
				onClick={ toggle }
			>
				<span>
					{ isSharingEnabled
						? translate( 'Stop showing me as the sharer' )
						: translate( 'Show me as the sharer' ) }
				</span>
			</PopoverMenuItem>
			<p id={ descriptionId } className="reader-share__invite-description">
				{ description }
			</p>
		</>
	);
}
