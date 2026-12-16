import { TLDMaintenanceNoticeLayout } from '../../../../../domains/components/maintenance-notice';
import { toError } from '../../../../../utils/to-error';
import { NameServersLayout } from './layout';

export default function DomainNameServersError( { error }: { error: unknown } ) {
	return (
		<TLDMaintenanceNoticeLayout error={ toError( error ) }>
			{ ( { maintenanceNotice } ) => <NameServersLayout notices={ maintenanceNotice } /> }
		</TLDMaintenanceNoticeLayout>
	);
}
