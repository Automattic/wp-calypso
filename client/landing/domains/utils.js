import { getTimeFromNow } from '@automattic/domain-search';

export function getMaintenanceMessageFromError( error, translate ) {
	const maintenanceEndTime = error?.data?.maintenance_end_time ?? null;

	if ( maintenanceEndTime ) {
		return translate(
			"Our domain management system is currently undergoing maintenance and we can't process your request right now. Please try again %(when)s.",
			{
				args: {
					when: getTimeFromNow( maintenanceEndTime ),
				},
				comment:
					'Where `when` is a human readable time interval, something like "in 1 hour" or "in 30 minutes".',
			}
		);
	}

	return translate(
		"Our domain management system is currently undergoing maintenance and we can't process your request right now. Please try again later."
	);
}
