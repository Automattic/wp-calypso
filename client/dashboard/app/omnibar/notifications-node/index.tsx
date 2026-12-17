import { parseAdminBarNodeTitle } from '@automattic/omnibar';
import { Icon, bell } from '@wordpress/icons';
import clsx from 'clsx';
import { useCallback, useState } from 'react';
import { omnibarEvents, useOmnibarEvent } from '../events';
import { NOTIFICATIONS_ICON_CLASS } from './icon-class';
import type { User } from '@automattic/api-core';
import type { AdminBarNode, OmnibarNode } from '@automattic/omnibar';

import './style.scss';

export function useNotificationsNodeBuilder( { user }: { user?: User } ) {
	const [ hasUnseenNotifications, setHasUnseenNotifications ] = useState(
		!! user?.has_unseen_notes
	);
	const [ subscriberAlertPulse, setSubscriberAlertPulse ] = useState( 0 );

	useOmnibarEvent( 'notificationsUnseenCount', ( count ) =>
		setHasUnseenNotifications( count > 0 )
	);

	useOmnibarEvent( 'notificationsOpen', ( isOpen ) => {
		if ( isOpen ) {
			setHasUnseenNotifications( false );
		}
	} );

	useOmnibarEvent( 'notificationsSubscriberReceived', () =>
		setSubscriberAlertPulse( ( pulse ) => pulse + 1 )
	);

	const nodeBuilder = useCallback(
		( adminBarNode: AdminBarNode ): Partial< OmnibarNode > => {
			const { text, tooltip } = parseAdminBarNodeTitle( adminBarNode );

			return {
				title: undefined,
				className: 'omnibar__notifications',
				label: tooltip ?? text,
				tooltip,
				icon: (
					<span
						key={ subscriberAlertPulse }
						className={ clsx(
							NOTIFICATIONS_ICON_CLASS,
							hasUnseenNotifications && 'omnibar__notifications-icon--unread',
							subscriberAlertPulse > 0 && 'omnibar__notifications-icon--subscriber-pulse'
						) }
					>
						<Icon icon={ bell } />
					</span>
				),
				onClick: ( event ) => {
					event.preventDefault();
					event.stopPropagation();
					omnibarEvents.notifications.emit();
				},
			};
		},
		[ hasUnseenNotifications, subscriberAlertPulse ]
	);

	return { nodeBuilder };
}
