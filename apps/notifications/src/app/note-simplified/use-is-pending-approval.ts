import getIsNotePendingApproval from '../../panel/state/selectors/get-is-note-pending-approval';
import { useInboxQuery } from '../use-inbox-query';
import type { Note } from '../types';

export const useIsPendingApproval = ( note: Note ): boolean =>
	useInboxQuery( ( state ) => getIsNotePendingApproval( state, note ) );
