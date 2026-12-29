import { updateAgencyDashboardOptIn } from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import { mergeIntoActiveAgency } from './agency-utils';
import type { AgencyDashboardOptInChoice } from '@automattic/api-core';

export const agencyDashboardOptInMutation = ( agencyId: number | undefined ) =>
	mutationOptions( {
		meta: { statId: 'agcy-dashboard-opt-in-update' },
		mutationFn: ( value: AgencyDashboardOptInChoice ) => {
			if ( ! agencyId ) {
				throw new Error( 'No active agency found for the current user.' );
			}
			return updateAgencyDashboardOptIn( agencyId, value );
		},
		onSuccess: mergeIntoActiveAgency,
	} );
