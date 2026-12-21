import { Icon } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useAppContext } from '../../../../app/context';
import { gridiconToWordPressIcon } from '../../../../utils/gridicons';
import {
	BackupDetailsLinksContext,
	renderFormattedContent,
} from '../logs-activity-formatted-block';
import type { Activity } from '../../types';
import type { ReactNode } from 'react';
import './style.scss';
export function ActivityEvent( {
	activity,
	adminUrl,
	badge,
	action,
}: {
	activity: Activity;
	adminUrl?: string;
	/** Shown after the event text, on the same line. */
	badge?: ReactNode;
	action?: ReactNode;
} ) {
	const { supports } = useAppContext();
	const { activityDescription, activityIcon, activityTitle } = activity;
	const formattedContent = activityDescription.items.length ? (
		<BackupDetailsLinksContext.Provider value={ supports.backupDetailsLinks }>
			{ renderFormattedContent( { items: activityDescription.items, meta: { adminUrl } } ) }
		</BackupDetailsLinksContext.Provider>
	) : null;

	return (
		<Stack gap="sm" align="flex-start" justify="flex-start" className="site-activity-logs__event">
			{ activityIcon && (
				<Icon
					className="site-activity-logs__event-icon"
					icon={ gridiconToWordPressIcon( activityIcon ) }
					size={ 24 }
				/>
			) }
			<Stack
				gap="xs"
				align="start"
				justify="flex-start"
				className="site-activity-logs__event-content"
			>
				<strong className="site-activity-logs__event-title">{ activityTitle }</strong>
				{ action }
				{ ( formattedContent || badge ) && (
					<span>
						{ formattedContent }
						{ badge && <span className="site-activity-logs__event-badge">{ badge }</span> }
					</span>
				) }
			</Stack>
		</Stack>
	);
}
