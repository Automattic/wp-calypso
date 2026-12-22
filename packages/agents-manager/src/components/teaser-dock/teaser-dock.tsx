import { useEffect } from '@wordpress/element';
import { useAgentsManagerContext } from '../../contexts';
import useAdminBarIntegration from '../../hooks/use-admin-bar-integration';
import useAgentLayoutManager from '../../hooks/use-agent-layout-manager';
import { ADMIN_BAR_AI_CHAT_BUTTON_ID } from '../../hooks/use-has-ai-chat-entry-button';
import { useTeaserOpenState } from '../../hooks/use-teaser-open-state';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import EditorAiChatButton from '../editor-ai-chat-button';
import { TeaserPanel } from './teaser-panel';
import type { AgentTeaserData } from './types';
// The portal node stays hidden until these styles load, and they make room for the docked panel.
import '../agent-dock/style.scss';

// The host sends the top-bar button with this class, hidden until this bundle loads. Keep in sync
// with `jetpack/projects/packages/jetpack-mu-wpcom/src/features/wpcom-agent-teaser/class-wpcom-agent-teaser.php`.
export const TEASER_PENDING_CLASS = 'agents-manager-teaser-pending';

interface Props {
	teaser: AgentTeaserData;
}

/**
 * The teaser's dock: the same entry buttons, docked sidebar and floating panel
 * as the agent's, around the teaser panel.
 */
export function TeaserDock( { teaser }: Props ) {
	const { sectionName } = useAgentsManagerContext();
	const { isOpen, isPanelOpen, setIsOpen, expand } = useTeaserOpenState();

	const { isDocked, openSidebar, closeSidebar, createAgentPortal } = useAgentLayoutManager( {
		defaultDocked: true,
		defaultOpen: isOpen,
		onOpenSidebar: () => setIsOpen( true ),
		onCloseSidebar: () => setIsOpen( false ),
	} );

	const handleClose = () => {
		if ( isDocked ) {
			closeSidebar();
		} else {
			setIsOpen( false );
		}
	};

	const handleOpen = () => {
		expand();
		if ( isOpen ) {
			return;
		}
		if ( isDocked ) {
			openSidebar();
		} else {
			setIsOpen( true );
		}
	};

	useAdminBarIntegration( { closeChat: handleClose, openChat: handleOpen } );

	useEffect( () => {
		document
			.getElementById( ADMIN_BAR_AI_CHAT_BUTTON_ID )
			?.classList.remove( TEASER_PENDING_CLASS );
	}, [] );

	useEffect( () => {
		if ( isPanelOpen ) {
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_teaser_view', {
				section: sectionName,
				variation: teaser.variation,
			} );
		}
	}, [ isPanelOpen, sectionName, teaser.variation ] );

	return (
		<>
			<EditorAiChatButton onClose={ handleClose } onOpenChat={ handleOpen } />
			{ /* Unlike the chat, the teaser has no floating bubble: it opens only from an entry button.
			Once open, it stays when that button goes, as the chat does in the Site Editor's navigation view. */ }
			{ isOpen &&
				createAgentPortal(
					<TeaserPanel
						teaser={ teaser }
						isDocked={ isDocked }
						isOpen={ isPanelOpen }
						onClose={ handleClose }
						onExpand={ handleOpen }
					/>
				) }
		</>
	);
}
