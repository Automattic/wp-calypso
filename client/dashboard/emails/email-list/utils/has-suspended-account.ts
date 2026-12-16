import type { EmailAccount } from '@automattic/api-core';

export const hasSuspendedAccount = ( accounts: EmailAccount[] | undefined ) =>
	( accounts ?? [] ).some( ( account ) => account.status === 'suspended' );
