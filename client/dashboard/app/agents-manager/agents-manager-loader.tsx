import {
	isAutomatticianQuery,
	omnibarAgentsManagerEnabledQuery,
	omnibarSiteIdQuery,
	siteByIdQuery,
} from '@automattic/api-queries';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect } from 'react';
import { SilentErrorBoundary } from '../../components/silent-error-boundary';
import { useAuth } from '../auth';
import { maybeReloadForChunkError } from '../chunk-load-recovery';
import { useAppContext } from '../context';
import { useCanShowAiChatNode } from '../omnibar/ai-chat-node/can-show';
import useShouldLoadAgentsManager from './use-should-load-agents-manager';

// The error boundary keeps the error from the router, which would reload once to
// recover from a stale deploy, so do that here.
const AgentsManager = lazy( () =>
	import(
		/* webpackChunkName: "async-load-automattic-agents-manager" */ '@automattic/agents-manager'
	).catch( ( error ) => {
		maybeReloadForChunkError( error );

		throw error;
	} )
);

export default function AgentsManagerLoader( { pathname }: { pathname: string } ) {
	const { user } = useAuth();
	const { components } = useAppContext();
	const canShowAiChatNode = useCanShowAiChatNode();
	const queryClient = useQueryClient();
	const { data: siteId } = useQuery( omnibarSiteIdQuery() );
	const { data: site } = useQuery( {
		...siteByIdQuery( siteId ?? 0 ),
		enabled: !! siteId,
	} );
	const { routeIsEnabled, isInternalOnly } = useShouldLoadAgentsManager( pathname, siteId );
	const { data: isAutomattician } = useQuery( {
		...isAutomatticianQuery(),
		enabled: routeIsEnabled,
	} );

	useEffect( () => {
		queryClient.cancelQueries( { queryKey: omnibarAgentsManagerEnabledQuery().queryKey } );
		queryClient.setQueryData( omnibarAgentsManagerEnabledQuery().queryKey, routeIsEnabled );
	}, [ queryClient, routeIsEnabled ] );

	if ( ! routeIsEnabled || ! siteId || ! site ) {
		return null;
	}

	return (
		<SilentErrorBoundary sentryTags={ { feature: 'agents-manager' } }>
			<Suspense fallback={ null }>
				<AgentsManager
					currentUser={ user }
					isA11n={ isAutomattician }
					sectionName="dashboard"
					site={ { ID: site.ID, domain: site.slug, URL: site.URL } }
					currentSiteId={ siteId }
					currentRoute={ pathname }
					isInternalOnly={ isInternalOnly }
					// A variant's own omnibar has no AI chat button.
					hasMasterbarAiChatButton={ ! components.omnibar && canShowAiChatNode }
				/>
			</Suspense>
		</SilentErrorBoundary>
	);
}
