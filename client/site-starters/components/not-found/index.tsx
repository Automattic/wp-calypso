import { __ } from '@wordpress/i18n';
import { useEffect } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getStartersPath } from 'calypso/site-starters/paths';

import './style.scss';

/**
 * An unknown starter or category, or a page the visitor can't open.
 */
export function SiteStartersNotFound( {
	recordPageView = false,
}: {
	/** For an unknown address: its page view carries the requested slug or category. */
	recordPageView?: boolean;
} ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();

	useEffect( () => {
		if ( recordPageView ) {
			recordSiteStartersEvent( 'calypso_site_starters_page_view', { not_found: true } );
		}
	}, [ recordPageView, recordSiteStartersEvent ] );

	return (
		<div className="site-starters-not-found">
			<DocumentHead title={ __( 'Starter not found' ) } />

			<h1>{ __( 'Starter not found' ) }</h1>
			<p>{ __( 'This starter may have moved, or it no longer exists.' ) }</p>
			<LocalizedLink href={ getStartersPath( false ) }>
				{ __( 'Browse all starters' ) }
			</LocalizedLink>
		</div>
	);
}
