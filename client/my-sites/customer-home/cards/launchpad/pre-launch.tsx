import { addQueryArgs } from '@wordpress/url';
import { useLaunchSiteInPlace } from 'calypso/components/launch-site-in-place';
import { useCelebrateLaunchModalSideEffects } from 'calypso/my-sites/customer-home/celebrate-site-launch-modal/use-side-effects';
import { useSelector } from 'calypso/state';
import { getSite } from 'calypso/state/sites/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import CustomerHomeLaunchpad from '.';
import type { Task } from '@automattic/launchpad';
import type { AppState } from 'calypso/types';
import type { JSX } from 'react';

type LaunchpadPreLaunchProps = {
	checklistSlug?: string;
};

const LaunchpadPreLaunch = ( props: LaunchpadPreLaunchProps ): JSX.Element => {
	const siteId = useSelector( getSelectedSiteId ) || 0;
	const site = useSelector( ( state: AppState ) => getSite( state, siteId ) );
	const checklistSlug = site?.options?.site_intent ?? '';

	const { onSiteLaunched, refreshAfterLaunch } = useCelebrateLaunchModalSideEffects( siteId );

	const launchUrl = addQueryArgs( '/setup/launch-site', { siteSlug: site?.slug } );

	// A free site can never launch in place (needs a paid plan), so redirect instantly.
	const isFreePlan = site?.plan?.is_free ?? false;

	const { launch, isLaunching } = useLaunchSiteInPlace( {
		siteId: isFreePlan ? 0 : siteId,
		launchUrl,
		onLaunched: () => refreshAfterLaunch( !! site?.is_wpcom_atomic ),
	} );

	const handleTaskClick = ( task: Task ) => {
		if ( task.id !== 'site_launched' ) {
			return;
		}

		if ( isFreePlan ) {
			window.location.assign( launchUrl );
			return false;
		}

		launch();
		return false;
	};

	return (
		<CustomerHomeLaunchpad
			checklistSlug={ props.checklistSlug ?? checklistSlug }
			onTaskClick={ handleTaskClick }
			onSiteLaunched={ () => onSiteLaunched( !! site?.is_wpcom_atomic ) }
			busyTaskId={ isLaunching ? 'site_launched' : undefined }
		/>
	);
};

export default LaunchpadPreLaunch;
