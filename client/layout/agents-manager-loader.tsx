import {
	isAutomatticianQuery,
	omnibarAgentsManagerEnabledQuery,
	queryClient,
} from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import AsyncLoad from 'calypso/components/async-load';
import { useCanShowAiChatNode } from 'calypso/dashboard/app/omnibar/ai-chat-node/can-show';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import { isSiteSection } from 'calypso/state/ui/selectors';
import { useHelpCenterSite } from './use-help-center-site';
import useSectionAgentProvider, { getSectionAgentProviderKey } from './use-section-agent-provider';

const importAgentsManager = () =>
	import(
		/* webpackChunkName: "async-load-automattic-agents-manager" */ '@automattic/agents-manager'
	);

export default function AgentsManagerLoader( {
	sectionName,
	isInternalOnly = false,
	isMasterbarVisible,
}: {
	sectionName: string;
	isInternalOnly?: boolean;
	isMasterbarVisible: boolean;
} ) {
	const user = useSelector( getCurrentUser );
	const isSiteSpecific = useSelector( isSiteSection );
	const { selectedSite, site } = useHelpCenterSite();
	const isPlugins = sectionName === 'plugins';
	const isReady = useSectionAgentProvider( sectionName, !! user );
	const canShowAiChatNode = useCanShowAiChatNode();
	const { data: isAutomattician } = useQuery(
		{ ...isAutomatticianQuery(), enabled: !! user },
		queryClient
	);

	useEffect( () => {
		const { queryKey } = omnibarAgentsManagerEnabledQuery();
		queryClient.cancelQueries( { queryKey } );
		queryClient.setQueryData( queryKey, isReady );

		return () => {
			queryClient.setQueryData( queryKey, false );
		};
	}, [ isReady ] );

	if ( ! isReady ) {
		return null;
	}

	return (
		<AsyncLoad
			key={ getSectionAgentProviderKey( sectionName ) }
			require={ importAgentsManager }
			placeholder={ null }
			loadFailureFallback={ null }
			currentUser={ user }
			isA11n={ isAutomattician }
			sectionName={ sectionName }
			site={ isPlugins ? ( selectedSite ?? null ) : site }
			currentSiteId={ isPlugins || isSiteSpecific ? selectedSite?.ID : undefined }
			isInternalOnly={ isInternalOnly }
			hasMasterbarAiChatButton={ isMasterbarVisible && canShowAiChatNode }
		/>
	);
}
