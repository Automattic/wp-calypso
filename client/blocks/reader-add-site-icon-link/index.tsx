import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import { useSelector } from 'calypso/state';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';
import { canCurrentUser } from 'calypso/state/selectors/can-current-user';
import getSiteIconId from 'calypso/state/selectors/get-site-icon-id';
import getSiteIconUrl from 'calypso/state/selectors/get-site-icon-url';
import getSiteAdminUrl from 'calypso/state/sites/selectors/get-site-admin-url';
import isRequestingSites from 'calypso/state/sites/selectors/is-requesting-sites';

interface ReaderAddSiteIconLinkProps {
	siteId?: number;
	className?: string;
}

/**
 * Links a site manager whose site has no icon to the Site Icon field in wp-admin's General settings.
 */
export function ReaderAddSiteIconLink( { siteId, className }: ReaderAddSiteIconLinkProps ) {
	const translate = useTranslate();
	const recordTracksEvent = useRecordReaderTracksEvent();
	const href = useSelector( ( state ) => {
		if ( ! siteId || canCurrentUser( state, siteId, 'manage_options' ) !== true ) {
			return null;
		}
		// Sites come from a persisted cache, so wait for the fresh list: an icon added in
		// wp-admin since the last visit would otherwise flash the link and record a stale view.
		if ( isRequestingSites( state ) ) {
			return null;
		}
		// Some icons, such as older blavatars, have an image but no media id.
		if ( getSiteIconId( state, siteId ) || getSiteIconUrl( state, siteId ) ) {
			return null;
		}
		return getSiteAdminUrl( state, siteId, 'options-general.php' );
	} );

	useEffect( () => {
		if ( href ) {
			recordTracksEvent( 'calypso_reader_site_icon_link_shown', { blog_id: siteId } );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ siteId, !! href ] );

	if ( ! href ) {
		return null;
	}

	return (
		<a
			className={ clsx( 'reader-add-site-icon-link', className ) }
			href={ href }
			onClick={ () =>
				recordTracksEvent( 'calypso_reader_site_icon_link_clicked', { blog_id: siteId } )
			}
		>
			{ translate( 'Add a site icon' ) }
		</a>
	);
}
