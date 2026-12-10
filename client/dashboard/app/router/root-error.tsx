import AgencyAccountMismatch from '../../agency/account-mismatch';
import { AgencyAccountMismatchError } from '../../agency/lib/signup-redirect-loop';
import UnknownError from '../500';
import type { ErrorComponentProps } from '@tanstack/react-router';

export default function RootError( { error }: ErrorComponentProps ) {
	if ( error instanceof AgencyAccountMismatchError ) {
		return <AgencyAccountMismatch />;
	}

	return <UnknownError error={ error } />;
}
