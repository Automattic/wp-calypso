import { useEffect } from 'react';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';

type SiteStartersPageViewTrackerProps = {
	path: string;
	title: string;
};

export function SiteStartersPageViewTracker( { path, title }: SiteStartersPageViewTrackerProps ) {
	const { category, slug } = useSiteStartersContext();
	const recordSiteStartersEvent = useRecordSiteStartersEvent();

	useEffect( () => {
		recordSiteStartersEvent( 'calypso_site_starters_page_view' );
		// Once per page: the category and slug identify it.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ category, slug ] );

	return <PageViewTracker path={ path } title={ title } />;
}
