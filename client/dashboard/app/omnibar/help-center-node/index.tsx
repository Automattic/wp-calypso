import { omnibarSiteIdQuery } from '@automattic/api-queries';
import { withSiteContext } from '@automattic/calypso-analytics';
import { parseAdminBarNodeTitle } from '@automattic/omnibar';
import { useQuery } from '@tanstack/react-query';
import { Icon, help } from '@wordpress/icons';
import clsx from 'clsx';
import { useCallback, useEffect } from 'react';
import { useAnalytics } from '../../analytics';
import { useHelpCenter } from '../../help-center';
import type { AdminBarNode, OmnibarNode } from '@automattic/omnibar';

import './style.scss';

function HelpCenterIcon( {
	sectionName,
	hasUnread,
}: {
	sectionName?: string;
	hasUnread: boolean;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { data: omnibarSiteId } = useQuery( omnibarSiteIdQuery() );

	// One impression per section view, so it divides cleanly into the click events
	// this node records; site context is whatever has resolved by then.
	useEffect( () => {
		recordTracksEvent(
			'calypso_inlinehelp_impression',
			withSiteContext(
				{
					location: 'help-center',
					entry_point: 'omnibar',
					section: sectionName,
				},
				'omnibar',
				omnibarSiteId
			)
		);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ sectionName ] );

	return (
		<span className={ clsx( 'omnibar__help-icon', hasUnread && 'omnibar__help-icon--unread' ) }>
			<Icon icon={ help } />
		</span>
	);
}

export function useHelpCenterNodeBuilder( { sectionName }: { sectionName?: string } ) {
	const { isShown: isHelpCenterShown, unreadCount, setShowHelpCenter } = useHelpCenter();
	const hasUnread = unreadCount > 0;

	const nodeBuilder = useCallback(
		( adminBarNode: AdminBarNode ): Partial< OmnibarNode > => {
			const { text, tooltip } = parseAdminBarNodeTitle( adminBarNode );

			return {
				label: tooltip ?? text,
				// Leaving `title` unset would show raw icon markup as text beside the Help
				// Center icon: `buildOmnibarNodesFromAdminBarNodes()` in `@automattic/omnibar`
				// fills `title` from `adminBarNode.title`, which for this node is the
				// icon's HTML rather than readable text. Clearing it keeps the button
				// icon-only, with `label` and `tooltip` still naming it "Help".
				title: undefined,
				tooltip,
				href: undefined,
				icon: <HelpCenterIcon sectionName={ sectionName } hasUnread={ hasUnread } />,
				onClick: () => setShowHelpCenter( ! isHelpCenterShown ),
			};
		},
		[ sectionName, hasUnread, isHelpCenterShown, setShowHelpCenter ]
	);

	return { nodeBuilder };
}
