import { Stack } from '@wordpress/ui';
import type { ReactNode } from 'react';

/**
 * Renders a WordPress Agent channel card's title with the channel's icon before it.
 */
export default function ChannelTitle( {
	icon,
	children,
}: {
	icon: ReactNode;
	children: ReactNode;
} ) {
	return (
		<Stack direction="row" align="center" gap="sm">
			<span className="wordpress-agent-channel-title__icon" aria-hidden="true">
				{ icon }
			</span>
			<span>{ children }</span>
		</Stack>
	);
}
