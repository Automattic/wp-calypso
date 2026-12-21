import { TLDMaintenanceNoticeLayout } from '../../../../../domains/components/maintenance-notice';
import { toError } from '../../../../../utils/to-error';
import { DomainGlueRecordsLayout } from './layout';

export default function DomainGlueRecordsError( { error }: { error: unknown } ) {
	return (
		<TLDMaintenanceNoticeLayout error={ toError( error ) }>
			{ ( { maintenanceNotice } ) => (
				<DomainGlueRecordsLayout isCtaDisabled notices={ maintenanceNotice } />
			) }
		</TLDMaintenanceNoticeLayout>
	);
}
