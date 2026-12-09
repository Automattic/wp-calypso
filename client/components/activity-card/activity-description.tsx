import { FunctionComponent } from 'react';
import FormattedBlock from 'calypso/components/notes-formatted-block';
import { useSelector } from 'calypso/state';
import { Activity } from 'calypso/state/activity-log/types';
import { getSiteAdminUrl } from 'calypso/state/sites/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';

interface Props {
	activity: Activity;
}

const ActivityDescription: FunctionComponent< Props > = ( {
	activity: { activityName, activityDescription },
} ) => {
	const adminUrl = useSelector(
		( state ) => getSiteAdminUrl( state, getSelectedSiteId( state ) ) ?? undefined
	);

	return (
		<>
			{ activityDescription.map( ( description, index ) => {
				const { intent, section, published } = description;

				return (
					<FormattedBlock
						content={ description }
						key={ index }
						meta={ { activity: activityName, intent, section, published, adminUrl } }
					/>
				);
			} ) }
		</>
	);
};

export default ActivityDescription;
