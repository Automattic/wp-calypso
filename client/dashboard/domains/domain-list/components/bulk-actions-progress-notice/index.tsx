import { useBulkActionsProgressNotice } from '../../hooks/use-bulk-actions-progress-notice';

export const BulkActionsProgressNotice = () => {
	return <>{ useBulkActionsProgressNotice() }</>;
};
