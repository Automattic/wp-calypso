import { TLDMaintenanceNoticeLayout } from '../../../../../domains/components/maintenance-notice';
import { toError } from '../../../../../utils/to-error';
import { DomainContactDetailsLayout } from './layout';

export default function DomainContactDetailsError( { error }: { error: unknown } ) {
	return (
		<TLDMaintenanceNoticeLayout error={ toError( error ) }>
			{ ( { maintenanceNotice } ) => <DomainContactDetailsLayout notices={ maintenanceNotice } /> }
		</TLDMaintenanceNoticeLayout>
	);
}
