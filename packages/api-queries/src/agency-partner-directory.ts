import {
	updateAgencyPartnerDirectoryApplication,
	uploadAgencyPartnerDirectoryLogo,
} from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import { mergeIntoActiveAgency } from './agency-utils';
import type { AgencyPartnerDirectoryApplicationUpdate } from '@automattic/api-core';

export const agencyPartnerDirectoryApplicationMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-pd-application-update' },
		mutationFn: async ( update: AgencyPartnerDirectoryApplicationUpdate ) => {
			const agency = await updateAgencyPartnerDirectoryApplication( agencyId, update );
			// A 2xx without the saved application means the write didn't take;
			// surface it as an error instead of reporting success.
			if ( ! agency?.profile?.partner_directory_application?.status ) {
				throw new Error( 'The response did not include the saved application.' );
			}
			return agency;
		},
		onSuccess: mergeIntoActiveAgency,
	} );

export const agencyPartnerDirectoryLogoMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-pd-logo-upload' },
		mutationFn: ( file: File ) => uploadAgencyPartnerDirectoryLogo( agencyId, file ),
	} );
