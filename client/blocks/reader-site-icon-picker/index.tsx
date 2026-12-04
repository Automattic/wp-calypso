import { siteIconMutation } from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useState, type ReactNode } from 'react';
import { SiteIconWithPicker } from 'calypso/components/site-icon-with-picker';
import { useDispatch, useSelector } from 'calypso/state';
import { errorNotice, successNotice } from 'calypso/state/notices/actions';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';
import { canCurrentUser } from 'calypso/state/selectors/can-current-user';
import getSiteIconId from 'calypso/state/selectors/get-site-icon-id';
import getSiteIconUrl from 'calypso/state/selectors/get-site-icon-url';
import { requestSite } from 'calypso/state/sites/actions';
import './style.scss';

function useCanAddSiteIcon( siteId?: number | null ): boolean {
	return useSelector( ( state ) => {
		if ( ! siteId ) {
			return false;
		}
		// Some icons, such as older blavatars, have an image but no media id.
		return (
			canCurrentUser( state, siteId, 'manage_options' ) === true &&
			! getSiteIconId( state, siteId ) &&
			! getSiteIconUrl( state, siteId )
		);
	} );
}

interface ReaderSiteIconPickerProps {
	siteId: number;
	size: number;
	onPick: () => void;
}

interface ReaderSiteIconOrPickerProps {
	siteId?: number | null;
	size: number;
	children: ReactNode;
}

/**
 * Shows the picker in place of the icon for a site manager whose site has no icon of its own.
 * Everyone else gets the children, which is the icon the header already renders.
 */
export function ReaderSiteIconOrPicker( { siteId, size, children }: ReaderSiteIconOrPickerProps ) {
	const canAddSiteIcon = useCanAddSiteIcon( siteId );
	// Once a file is picked, keep the picker and its preview of the new icon in place, even after
	// the refreshed site reports an icon. The header's own icon may still be the cached one.
	const [ pickedSiteId, setPickedSiteId ] = useState< number | null >( null );

	if ( siteId && ( canAddSiteIcon || pickedSiteId === siteId ) ) {
		return (
			<ReaderSiteIconPicker
				// A new site gets a fresh picker, so one site's chosen image never shows on another.
				key={ siteId }
				siteId={ siteId }
				size={ size }
				onPick={ () => setPickedSiteId( siteId ) }
			/>
		);
	}

	return <>{ children }</>;
}

function ReaderSiteIconPicker( { siteId, size, onPick }: ReaderSiteIconPickerProps ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const recordTracksEvent = useRecordReaderTracksEvent();
	const [ selectedFile, setSelectedFile ] = useState< File | undefined >();
	const [ attempt, setAttempt ] = useState( 0 );
	const queryClient = useQueryClient();
	const { mutate, isPending } = useMutation( siteIconMutation( siteId, queryClient ) );

	useEffect( () => {
		recordTracksEvent( 'calypso_reader_site_icon_picker_shown', { blog_id: siteId } );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ siteId ] );

	const onSelect = ( file: File ) => {
		setSelectedFile( file );
		onPick();
		recordTracksEvent( 'calypso_reader_site_icon_picker_save', { blog_id: siteId } );
		mutate( file, {
			onSuccess: () => {
				// Refresh the site in Redux, so the picker is gone the next time the site is opened.
				dispatch( requestSite( siteId ) );
				recordTracksEvent( 'calypso_reader_site_icon_picker_saved', { blog_id: siteId } );
				dispatch( successNotice( translate( 'Site icon updated.' ), { duration: 5000 } ) );
			},
			onError: () => {
				setSelectedFile( undefined );
				setAttempt( ( current ) => current + 1 );
				recordTracksEvent( 'calypso_reader_site_icon_picker_error', { blog_id: siteId } );
				dispatch(
					errorNotice( translate( 'We could not update the site icon. Please try again.' ), {
						duration: 5000,
					} )
				);
			},
		} );
	};

	return (
		<div className={ clsx( 'reader-site-icon-picker', { 'is-compact': size < 100 } ) }>
			<SiteIconWithPicker
				key={ attempt }
				site={ null }
				selectedFile={ selectedFile }
				onSelect={ onSelect }
				disabled={ isPending }
				uploadFieldClassName="reader-site-icon-picker__field"
			/>
		</div>
	);
}
